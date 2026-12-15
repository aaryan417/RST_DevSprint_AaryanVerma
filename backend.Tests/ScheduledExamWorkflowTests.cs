using System.Security.Claims;
using ExamSphere.Api.Controllers;
using ExamSphere.Api.Data;
using ExamSphere.Api.DTOs;
using ExamSphere.Api.Models;
using ExamSphere.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamSphere.Tests;

public class ScheduledExamWorkflowTests
{
    private static AppDbContext CreateDb(string dbName)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new AppDbContext(options);
    }

    private static AttemptsController CreateStudentController(AppDbContext db, int studentId)
    {
        var evaluator = new ExamEvaluationService(db);
        var controller = new AttemptsController(db, evaluator);
        var user = new ClaimsPrincipal(new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, studentId.ToString()),
            new Claim(ClaimTypes.Role, UserRoles.Student)
        }, "TestAuth"));

        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = user }
        };
        return controller;
    }

    private static async Task<(User student, Exam exam, Question q1)> SeedExamAsync(
        AppDbContext db,
        DateTime startUtc,
        DateTime endUtc,
        int durationMinutes = 30,
        bool isPublished = true,
        bool assignStudent = true)
    {
        var examiner = new User { FullName = "Examiner", Email = "ex@test.local", PasswordHash = "x", Role = UserRoles.Examiner };
        var student = new User { FullName = "Student", Email = "st@test.local", PasswordHash = "x", Role = UserRoles.Student };
        db.Users.AddRange(examiner, student);
        await db.SaveChangesAsync();

        var subject = new Subject { Name = "CS", Code = "CS101", CreatedById = examiner.Id };
        db.Subjects.Add(subject);
        await db.SaveChangesAsync();

        var q1 = new Question
        {
            SubjectId = subject.Id,
            Text = "2+2=?",
            OptionA = "3",
            OptionB = "4",
            OptionC = "5",
            OptionD = "6",
            CorrectOption = "B",
            Marks = 5,
            CreatedById = examiner.Id
        };
        db.Questions.Add(q1);
        await db.SaveChangesAsync();

        var exam = new Exam
        {
            Title = "Scheduled Test",
            SubjectId = subject.Id,
            DurationMinutes = durationMinutes,
            StartTimeUtc = startUtc,
            EndTimeUtc = endUtc,
            TotalMarks = 5,
            PassingMarks = 3,
            IsPublished = isPublished,
            ResultsPublished = false,
            CreatedById = examiner.Id
        };
        db.Exams.Add(exam);
        await db.SaveChangesAsync();

        db.ExamQuestions.Add(new ExamQuestion { ExamId = exam.Id, QuestionId = q1.Id, OrderIndex = 1 });
        if (assignStudent)
        {
            db.ExamAssignments.Add(new ExamAssignment { ExamId = exam.Id, StudentId = student.Id });
        }
        await db.SaveChangesAsync();

        return (student, exam, q1);
    }

    [Fact]
    public async Task StartExam_BeforeScheduledStartTime_ReturnsBadRequest()
    {
        using var db = CreateDb(nameof(StartExam_BeforeScheduledStartTime_ReturnsBadRequest));
        var now = DateTime.UtcNow;
        var (student, exam, _) = await SeedExamAsync(db, now.AddMinutes(10), now.AddHours(1));
        var controller = CreateStudentController(db, student.Id);

        var result = await controller.StartOrResume(exam.Id);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        Assert.Empty(db.ExamAttempts);
    }

    [Fact]
    public async Task StartExam_AtScheduledStartTime_StartsAttemptAndHidesCorrectAnswers()
    {
        using var db = CreateDb(nameof(StartExam_AtScheduledStartTime_StartsAttemptAndHidesCorrectAnswers));
        var now = DateTime.UtcNow;
        var (student, exam, _) = await SeedExamAsync(db, now.AddSeconds(-5), now.AddHours(2), durationMinutes: 30);
        var controller = CreateStudentController(db, student.Id);

        var result = await controller.StartOrResume(exam.Id);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<StartAttemptResponse>(ok.Value);
        Assert.Equal(AttemptStatus.InProgress, payload.Status);
        Assert.Single(payload.Questions);
        Assert.DoesNotContain(typeof(ExamQuestionForStudentDto).GetProperties(), p => p.Name == "CorrectOption");
        Assert.True(payload.DeadlineUtc <= payload.StartedAtUtc.AddMinutes(30).AddSeconds(2));
    }

    [Fact]
    public async Task StartExam_AfterExamEndTime_ReturnsBadRequest()
    {
        using var db = CreateDb(nameof(StartExam_AfterExamEndTime_ReturnsBadRequest));
        var now = DateTime.UtcNow;
        var (student, exam, _) = await SeedExamAsync(db, now.AddHours(-2), now.AddMinutes(-1));
        var controller = CreateStudentController(db, student.Id);

        var result = await controller.StartOrResume(exam.Id);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        Assert.Empty(db.ExamAttempts);
    }

    [Fact]
    public async Task SaveAnswer_AfterDurationExpires_AutoFinalizesAndRejectsChanges()
    {
        using var db = CreateDb(nameof(SaveAnswer_AfterDurationExpires_AutoFinalizesAndRejectsChanges));
        var now = DateTime.UtcNow;
        var (student, exam, q1) = await SeedExamAsync(db, now.AddHours(-1), now.AddHours(1), durationMinutes: 10);

        var attempt = new ExamAttempt
        {
            ExamId = exam.Id,
            StudentId = student.Id,
            StartedAtUtc = now.AddMinutes(-15),
            DeadlineUtc = now.AddMinutes(-5), // duration expired 5 mins ago
            Status = AttemptStatus.InProgress,
            TotalMarks = 5
        };
        db.ExamAttempts.Add(attempt);
        await db.SaveChangesAsync();
        db.AttemptAnswers.Add(new AttemptAnswer { AttemptId = attempt.Id, QuestionId = q1.Id, SelectedOption = "B" });
        await db.SaveChangesAsync();

        var controller = CreateStudentController(db, student.Id);
        var saveResult = await controller.SaveAnswer(attempt.Id, new SaveAnswerRequest(q1.Id, "A"));

        Assert.IsType<ConflictObjectResult>(saveResult);
        var updated = await db.ExamAttempts.FindAsync(attempt.Id);
        Assert.Equal(AttemptStatus.AutoSubmitted, updated!.Status);
        Assert.Equal(5, updated.Score); // Kept saved 'B', ignored 'A'
    }

    [Fact]
    public async Task StartExam_NearEndTime_CapsDeadlineAtExamEndTime_AndAutoFinalizesAtEndTime()
    {
        using var db = CreateDb(nameof(StartExam_NearEndTime_CapsDeadlineAtExamEndTime_AndAutoFinalizesAtEndTime));
        var now = DateTime.UtcNow;
        var examEnd = now.AddMinutes(5);
        var (student, exam, _) = await SeedExamAsync(db, now.AddMinutes(-30), examEnd, durationMinutes: 30);
        var controller = CreateStudentController(db, student.Id);

        var startRes = await controller.StartOrResume(exam.Id);
        var ok = Assert.IsType<OkObjectResult>(startRes.Result);
        var payload = Assert.IsType<StartAttemptResponse>(ok.Value);

        // Deadline must be min(start + 30m, examEnd) == examEnd
        Assert.True(payload.DeadlineUtc <= examEnd.AddSeconds(1));

        // Simulate exam end time arriving
        exam.EndTimeUtc = DateTime.UtcNow.AddSeconds(-2);
        await db.SaveChangesAsync();

        var evaluator = new ExamEvaluationService(db);
        var finalizedCount = await evaluator.FinalizeExpiredAttemptsAsync();
        Assert.Equal(1, finalizedCount);

        var attempt = await db.ExamAttempts.FindAsync(payload.AttemptId);
        Assert.Equal(AttemptStatus.AutoSubmitted, attempt!.Status);
    }

    [Fact]
    public async Task StudentClosesBrowser_BackgroundFinalizerAutoSubmitsIdempotently()
    {
        using var db = CreateDb(nameof(StudentClosesBrowser_BackgroundFinalizerAutoSubmitsIdempotently));
        var now = DateTime.UtcNow;
        var (student, exam, q1) = await SeedExamAsync(db, now.AddHours(-1), now.AddHours(1), durationMinutes: 10);

        var attempt = new ExamAttempt
        {
            ExamId = exam.Id,
            StudentId = student.Id,
            StartedAtUtc = now.AddMinutes(-20),
            DeadlineUtc = now.AddMinutes(-10),
            Status = AttemptStatus.InProgress,
            TotalMarks = 5
        };
        db.ExamAttempts.Add(attempt);
        await db.SaveChangesAsync();
        db.AttemptAnswers.Add(new AttemptAnswer { AttemptId = attempt.Id, QuestionId = q1.Id, SelectedOption = "B" });
        await db.SaveChangesAsync();

        var evaluator = new ExamEvaluationService(db);
        var firstRun = await evaluator.FinalizeExpiredAttemptsAsync();
        var secondRun = await evaluator.FinalizeExpiredAttemptsAsync();

        Assert.Equal(1, firstRun);
        Assert.Equal(0, secondRun); // Idempotent

        var finalized = await db.ExamAttempts.FindAsync(attempt.Id);
        Assert.Equal(AttemptStatus.AutoSubmitted, finalized!.Status);
        Assert.Equal(5, finalized.Score);
        Assert.True(finalized.IsPassed);
    }
}
