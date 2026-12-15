using System.Reflection;
using System.Security.Claims;
using ExamSphere.Api.Controllers;
using ExamSphere.Api.Data;
using ExamSphere.Api.DTOs;
using ExamSphere.Api.Models;
using ExamSphere.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamSphere.Tests;

public class CameraProctoringTests
{
    private static AppDbContext CreateDb(string name)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(name)
            .Options;
        return new AppDbContext(options);
    }

    private static AttemptsController CreateController(AppDbContext db, int userId, string role)
    {
        var controller = new AttemptsController(db, new ExamEvaluationService(db));
        var principal = new ClaimsPrincipal(new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
            new Claim(ClaimTypes.Role, role)
        }, "TestAuth"));
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = principal }
        };
        return controller;
    }

    private static async Task<(User student, User examiner, ExamAttempt attempt)> SeedAttemptAsync(AppDbContext db)
    {
        var examiner = new User { FullName = "Examiner", Email = "ex@test.local", PasswordHash = "x", Role = UserRoles.Examiner };
        var student = new User { FullName = "Student", Email = "st@test.local", PasswordHash = "x", Role = UserRoles.Student };
        db.Users.AddRange(examiner, student);
        await db.SaveChangesAsync();

        var subject = new Subject { Name = "CS", Code = "CS101", CreatedById = examiner.Id };
        db.Subjects.Add(subject);
        await db.SaveChangesAsync();

        var exam = new Exam
        {
            Title = "Proctored Exam",
            SubjectId = subject.Id,
            DurationMinutes = 30,
            StartTimeUtc = DateTime.UtcNow.AddMinutes(-5),
            EndTimeUtc = DateTime.UtcNow.AddHours(1),
            TotalMarks = 10,
            PassingMarks = 5,
            IsPublished = true,
            CreatedById = examiner.Id
        };
        db.Exams.Add(exam);
        await db.SaveChangesAsync();

        var attempt = new ExamAttempt
        {
            ExamId = exam.Id,
            StudentId = student.Id,
            StartedAtUtc = DateTime.UtcNow,
            DeadlineUtc = DateTime.UtcNow.AddMinutes(30),
            Status = AttemptStatus.InProgress,
            TotalMarks = 10
        };
        db.ExamAttempts.Add(attempt);
        await db.SaveChangesAsync();

        return (student, examiner, attempt);
    }

    [Fact]
    public async Task UpdateCameraStatus_And_LogCameraEvents_DoesNotDisqualifyStudent()
    {
        using var db = CreateDb(nameof(UpdateCameraStatus_And_LogCameraEvents_DoesNotDisqualifyStudent));
        var (student, _, attempt) = await SeedAttemptAsync(db);
        var studentCtrl = CreateController(db, student.Id, UserRoles.Student);

        var statusRes = await studentCtrl.UpdateCameraStatus(attempt.Id, new CameraStatusRequest("Ready", true));
        Assert.IsType<OkObjectResult>(statusRes);

        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("NoFaceDetected", "No face visible."));
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("MultipleFacesDetected", "2 faces detected."));
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("CameraDisconnected", "Track ended."));

        var updated = await db.ExamAttempts.FindAsync(attempt.Id);
        Assert.True(updated!.CameraConsentGiven);
        Assert.Equal("Disconnected", updated.CameraStatus);
        Assert.Equal(3, updated.ProctoringWarningCount);
        Assert.Equal(AttemptStatus.InProgress, updated.Status);
    }

    [Fact]
    public async Task Examiner_CanReviewProctoring_AndViewLogs()
    {
        using var db = CreateDb(nameof(Examiner_CanReviewProctoring_AndViewLogs));
        var (student, examiner, attempt) = await SeedAttemptAsync(db);

        var studentCtrl = CreateController(db, student.Id, UserRoles.Student);
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("LookingAway", "Off-center."));

        var examinerCtrl = CreateController(db, examiner.Id, UserRoles.Examiner);
        var reviewRes = await examinerCtrl.ReviewProctoring(
            attempt.Id,
            new ProctoringReviewRequest("Flagged", "Verified multiple look-aways."));
        Assert.IsType<OkObjectResult>(reviewRes);

        var logsRes = await examinerCtrl.GetActivityLogs(attempt.Id);
        var okLogs = Assert.IsType<OkObjectResult>(logsRes.Result);
        var logs = Assert.IsType<List<ActivityLogDto>>(okLogs.Value);
        Assert.Single(logs);
        Assert.Equal("Warning", logs[0].Severity);

        var updated = await db.ExamAttempts.FindAsync(attempt.Id);
        Assert.Equal("Flagged", updated!.ProctoringReviewStatus);
        Assert.Equal("Verified multiple look-aways.", updated.ProctoringReviewNotes);
    }

    [Fact]
    public async Task AllCameraAndTabEvents_AppearInMonitoring_AndUpdateCounts()
    {
        using var db = CreateDb(nameof(AllCameraAndTabEvents_AppearInMonitoring_AndUpdateCounts));
        var (student, examiner, attempt) = await SeedAttemptAsync(db);

        var studentCtrl = CreateController(db, student.Id, UserRoles.Student);
        await studentCtrl.UpdateCameraStatus(attempt.Id, new CameraStatusRequest("Ready", true));

        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("TabSwitch", "Switched tab."));
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("NoFaceDetected", "No face."));
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("MultipleFacesDetected", "2 faces."));
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("LookingAway", "Off-center."));
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("CameraDisconnected", "Track ended."));

        var examinerCtrl = CreateController(db, examiner.Id, UserRoles.Examiner);
        var monitorRes = await examinerCtrl.MonitorExam(attempt.ExamId);
        var okMonitor = Assert.IsType<OkObjectResult>(monitorRes.Result);
        var sessions = Assert.IsType<List<ExamAttemptMonitorDto>>(okMonitor.Value);
        var s = Assert.Single(sessions);
        Assert.Equal(1, s.TabSwitchCount);
        Assert.Equal(4, s.ProctoringWarningCount);
        Assert.Equal("Disconnected", s.CameraStatus);
        Assert.Equal(5, s.ActivityCount);

        var logsRes = await examinerCtrl.GetActivityLogs(attempt.Id);
        var okLogs = Assert.IsType<OkObjectResult>(logsRes.Result);
        var logs = Assert.IsType<List<ActivityLogDto>>(okLogs.Value);
        Assert.Contains(logs, l => l.EventType == "NoFaceDetected");
        Assert.Contains(logs, l => l.EventType == "MultipleFacesDetected");
        Assert.Contains(logs, l => l.EventType == "LookingAway");
        Assert.Contains(logs, l => l.EventType == "CameraDisconnected");
        Assert.Contains(logs, l => l.EventType == "TabSwitch");
    }

    [Fact]
    public async Task ExaminerCannotReviewOtherExaminerExam_AndStudentCannotAccessOtherAttempt()
    {
        using var db = CreateDb(nameof(ExaminerCannotReviewOtherExaminerExam_AndStudentCannotAccessOtherAttempt));
        var (_, _, attempt) = await SeedAttemptAsync(db);

        var otherExaminer = new User { FullName = "Other Ex", Email = "ex2@test.local", PasswordHash = "x", Role = UserRoles.Examiner };
        var otherStudent = new User { FullName = "Other St", Email = "st2@test.local", PasswordHash = "x", Role = UserRoles.Student };
        var admin = new User { FullName = "Admin", Email = "ad@test.local", PasswordHash = "x", Role = UserRoles.Admin };
        db.Users.AddRange(otherExaminer, otherStudent, admin);
        await db.SaveChangesAsync();

        var otherExCtrl = CreateController(db, otherExaminer.Id, UserRoles.Examiner);
        Assert.IsType<ForbidResult>((await otherExCtrl.MonitorExam(attempt.ExamId)).Result);
        Assert.IsType<ForbidResult>((await otherExCtrl.GetActivityLogs(attempt.Id)).Result);
        Assert.IsType<ForbidResult>(await otherExCtrl.ReviewProctoring(attempt.Id, new ProctoringReviewRequest("Flagged", "No")));

        var adminCtrl = CreateController(db, admin.Id, UserRoles.Admin);
        Assert.IsType<OkObjectResult>((await adminCtrl.MonitorExam(attempt.ExamId)).Result);

        var otherStCtrl = CreateController(db, otherStudent.Id, UserRoles.Student);
        Assert.IsType<ForbidResult>((await otherStCtrl.GetResult(attempt.Id)).Result);
        Assert.IsType<NotFoundResult>(await otherStCtrl.LogActivity(attempt.Id, new LogActivityRequest("TabSwitch", "x")));
    }

    [Fact]
    public async Task SixthTabSwitch_AutoSubmitsExam_PreservesAnswers_AndSurvivesRefresh()
    {
        using var db = CreateDb(nameof(SixthTabSwitch_AutoSubmitsExam_PreservesAnswers_AndSurvivesRefresh));
        var (student, examiner, attempt) = await SeedAttemptAsync(db);

        var q1 = new Question
        {
            SubjectId = 1,
            Text = "Q1",
            OptionA = "A",
            OptionB = "B",
            OptionC = "C",
            OptionD = "D",
            CorrectOption = "B",
            Marks = 10,
            CreatedById = examiner.Id
        };
        db.Questions.Add(q1);
        await db.SaveChangesAsync();
        db.ExamQuestions.Add(new ExamQuestion { ExamId = attempt.ExamId, QuestionId = q1.Id, OrderIndex = 1 });
        db.ExamAssignments.Add(new ExamAssignment { ExamId = attempt.ExamId, StudentId = student.Id });
        await db.SaveChangesAsync();

        var studentCtrl = CreateController(db, student.Id, UserRoles.Student);
        await studentCtrl.SaveAnswer(attempt.Id, new SaveAnswerRequest(q1.Id, "B"));

        // First 5 tab switches: allowed with warnings
        for (int i = 1; i <= 5; i++)
        {
            await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("TabSwitch", $"Switch {i}"));
        }

        // Simulate page refresh via StartOrResume: TabSwitchCount persists
        var resumeRes = await studentCtrl.StartOrResume(attempt.ExamId);
        var resumeOk = Assert.IsType<OkObjectResult>(resumeRes.Result);
        var resumePayload = Assert.IsType<StartAttemptResponse>(resumeOk.Value);
        Assert.Equal(5, resumePayload.TabSwitchCount);
        Assert.Equal(AttemptStatus.InProgress, resumePayload.Status);

        // 6th tab switch triggers automatic submission
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("TabSwitch", "Switch 6"));

        var finalized = await db.ExamAttempts.FindAsync(attempt.Id);
        Assert.Equal(6, finalized!.TabSwitchCount);
        Assert.Equal(AttemptStatus.AutoSubmitted, finalized.Status);
        Assert.Equal("TabSwitchLimitExceeded", finalized.SubmissionReason);
        Assert.NotNull(finalized.SubmittedAtUtc);
        Assert.Equal(10, finalized.Score); // Saved answer preserved & evaluated

        // Duplicate submission & answer changes do not corrupt results
        Assert.IsType<ConflictObjectResult>(await studentCtrl.SaveAnswer(attempt.Id, new SaveAnswerRequest(q1.Id, "A")));
        await studentCtrl.Submit(attempt.Id);
        var afterDuplicate = await db.ExamAttempts.FindAsync(attempt.Id);
        Assert.Equal(10, afterDuplicate!.Score);
        Assert.Equal("TabSwitchLimitExceeded", afterDuplicate.SubmissionReason);
    }

    [Fact]
    public async Task ObjectDetectionEvents_AppearInMonitoring_WithoutAutoSubmitting_AndManualSubmitWorks()
    {
        using var db = CreateDb(nameof(ObjectDetectionEvents_AppearInMonitoring_WithoutAutoSubmitting_AndManualSubmitWorks));
        var (student, examiner, attempt) = await SeedAttemptAsync(db);
        var studentCtrl = CreateController(db, student.Id, UserRoles.Student);

        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("PhoneDetected", "Detected cell phone 82%"));
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("BookDetected", "Detected book 76%"));
        await studentCtrl.LogActivity(attempt.Id, new LogActivityRequest("LaptopDetected", "Detected laptop 88%"));

        var inProgress = await db.ExamAttempts.FindAsync(attempt.Id);
        Assert.Equal(AttemptStatus.InProgress, inProgress!.Status);
        Assert.Equal(3, inProgress.ProctoringWarningCount);

        var examinerCtrl = CreateController(db, examiner.Id, UserRoles.Examiner);
        var logsRes = await examinerCtrl.GetActivityLogs(attempt.Id);
        var okLogs = Assert.IsType<OkObjectResult>(logsRes.Result);
        var logs = Assert.IsType<List<ActivityLogDto>>(okLogs.Value);
        Assert.Contains(logs, l => l.EventType == "PhoneDetected");
        Assert.Contains(logs, l => l.EventType == "BookDetected");
        Assert.Contains(logs, l => l.EventType == "LaptopDetected");

        // Manual submission still works
        await studentCtrl.Submit(attempt.Id);
        var submitted = await db.ExamAttempts.FindAsync(attempt.Id);
        Assert.Equal(AttemptStatus.Submitted, submitted!.Status);
        Assert.Equal("Manual", submitted.SubmissionReason);
    }

    [Fact]
    public async Task ExamsController_GetAll_FiltersByOwnerForExaminer_AndShowsAllForAdmin()
    {
        using var db = CreateDb(nameof(ExamsController_GetAll_FiltersByOwnerForExaminer_AndShowsAllForAdmin));
        var (_, examiner1, attempt1) = await SeedAttemptAsync(db);

        var examiner2 = new User { FullName = "Examiner 2", Email = "ex2@test.local", PasswordHash = "x", Role = UserRoles.Examiner };
        var admin = new User { FullName = "Admin", Email = "ad@test.local", PasswordHash = "x", Role = UserRoles.Admin };
        db.Users.AddRange(examiner2, admin);
        await db.SaveChangesAsync();

        db.Exams.Add(new Exam
        {
            Title = "Examiner 2 Exam",
            SubjectId = 1,
            DurationMinutes = 20,
            StartTimeUtc = DateTime.UtcNow,
            EndTimeUtc = DateTime.UtcNow.AddHours(1),
            TotalMarks = 10,
            PassingMarks = 5,
            IsPublished = true,
            CreatedById = examiner2.Id
        });
        await db.SaveChangesAsync();

        var ex1Ctrl = new ExamsController(db)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(new[]
                    {
                        new Claim(ClaimTypes.NameIdentifier, examiner1.Id.ToString()),
                        new Claim(ClaimTypes.Role, UserRoles.Examiner)
                    }, "TestAuth"))
                }
            }
        };

        var adminCtrl = new ExamsController(db)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(new[]
                    {
                        new Claim(ClaimTypes.NameIdentifier, admin.Id.ToString()),
                        new Claim(ClaimTypes.Role, UserRoles.Admin)
                    }, "TestAuth"))
                }
            }
        };

        var ex1Exams = Assert.IsType<List<ExamSummaryDto>>(Assert.IsType<OkObjectResult>((await ex1Ctrl.GetAll()).Result).Value);
        Assert.Single(ex1Exams);
        Assert.Equal(attempt1.ExamId, ex1Exams[0].Id);

        var adminExams = Assert.IsType<List<ExamSummaryDto>>(Assert.IsType<OkObjectResult>((await adminCtrl.GetAll()).Result).Value);
        Assert.Equal(2, adminExams.Count);
    }

    [Fact]
    public void MonitoringEndpoints_RequireAdminOrExaminerRole()
    {
        var methods = new[]
        {
            nameof(AttemptsController.MonitorExam),
            nameof(AttemptsController.GetActivityLogs),
            nameof(AttemptsController.ReviewProctoring)
        };

        foreach (var name in methods)
        {
            var method = typeof(AttemptsController).GetMethod(name);
            Assert.NotNull(method);
            var auth = method!.GetCustomAttribute<AuthorizeAttribute>();
            Assert.NotNull(auth);
            Assert.Contains(UserRoles.Admin, auth!.Roles);
            Assert.Contains(UserRoles.Examiner, auth.Roles);
            Assert.DoesNotContain(UserRoles.Student, auth.Roles);
        }
    }
}
