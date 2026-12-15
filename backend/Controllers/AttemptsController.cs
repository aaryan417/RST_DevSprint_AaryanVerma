using System.Security.Claims;
using ExamSphere.Api.Data;
using ExamSphere.Api.DTOs;
using ExamSphere.Api.Models;
using ExamSphere.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamSphere.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class AttemptsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly ExamEvaluationService _evaluator;

    public AttemptsController(AppDbContext db, ExamEvaluationService evaluator)
    {
        _db = db;
        _evaluator = evaluator;
    }

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    private string CurrentUserRole => User.FindFirstValue(ClaimTypes.Role) ?? "";

    [Authorize(Roles = UserRoles.Student)]
    [HttpGet("my-exams")]
    public async Task<ActionResult<List<StudentExamDto>>> GetMyExams()
    {
        var studentId = CurrentUserId;
        var now = DateTime.UtcNow;

        var assignments = await _db.ExamAssignments
            .Where(ea => ea.StudentId == studentId && ea.Exam!.IsPublished)
            .Include(ea => ea.Exam)
                .ThenInclude(e => e!.Subject)
            .Include(ea => ea.Exam)
                .ThenInclude(e => e!.ExamQuestions)
            .OrderBy(ea => ea.Exam!.StartTimeUtc)
            .ToListAsync();

        var attempts = await _db.ExamAttempts
            .Where(a => a.StudentId == studentId)
            .ToDictionaryAsync(a => a.ExamId);

        var result = new List<StudentExamDto>();
        foreach (var ea in assignments)
        {
            var exam = ea.Exam!;
            attempts.TryGetValue(exam.Id, out var attempt);

            if (attempt != null && attempt.Status == AttemptStatus.InProgress &&
                (attempt.DeadlineUtc <= now || exam.EndTimeUtc <= now))
            {
                attempt = await _evaluator.FinalizeAttemptAsync(attempt.Id, isAutoSubmitted: true);
            }

            result.Add(new StudentExamDto(
                exam.Id,
                exam.Title,
                exam.Description,
                exam.Subject?.Name ?? "",
                exam.DurationMinutes,
                exam.StartTimeUtc,
                exam.EndTimeUtc,
                exam.TotalMarks,
                exam.PassingMarks,
                exam.ResultsPublished,
                exam.ExamQuestions.Count,
                attempt?.Status,
                attempt?.Id,
                exam.ResultsPublished ? attempt?.Score : null,
                exam.ResultsPublished ? attempt?.Percentage : null,
                exam.ResultsPublished ? attempt?.IsPassed : null
            ));
        }

        return Ok(result);
    }

    [Authorize(Roles = UserRoles.Student)]
    [HttpPost("start/{examId:int}")]
    public async Task<ActionResult<StartAttemptResponse>> StartOrResume(int examId)
    {
        var studentId = CurrentUserId;
        var now = DateTime.UtcNow;

        var isAssigned = await _db.ExamAssignments.AnyAsync(ea => ea.ExamId == examId && ea.StudentId == studentId);
        if (!isAssigned)
            return Forbid();

        var exam = await _db.Exams
            .Include(e => e.ExamQuestions.OrderBy(eq => eq.OrderIndex))
                .ThenInclude(eq => eq.Question)
            .FirstOrDefaultAsync(e => e.Id == examId);

        if (exam == null || !exam.IsPublished)
            return NotFound(new { message = "Exam not found or not published." });

        var attempt = await _db.ExamAttempts
            .Include(a => a.Answers)
            .FirstOrDefaultAsync(a => a.ExamId == examId && a.StudentId == studentId);

        if (attempt != null)
        {
            if (attempt.Status != AttemptStatus.InProgress)
                return BadRequest(new { message = "You have already completed this exam." });

            if (attempt.DeadlineUtc <= now || exam.EndTimeUtc <= now)
            {
                await _evaluator.FinalizeAttemptAsync(attempt.Id, isAutoSubmitted: true);
                return BadRequest(new { message = "Exam time has expired. Your attempt has been auto-submitted." });
            }
        }
        else
        {
            if (now < exam.StartTimeUtc)
                return BadRequest(new { message = $"Exam has not started yet. Starts at {exam.StartTimeUtc:u}." });
            if (now >= exam.EndTimeUtc)
                return BadRequest(new { message = "Exam window has closed." });

            var personalDeadline = now.AddMinutes(exam.DurationMinutes);
            var effectiveDeadline = personalDeadline < exam.EndTimeUtc ? personalDeadline : exam.EndTimeUtc;

            attempt = new ExamAttempt
            {
                ExamId = exam.Id,
                StudentId = studentId,
                StartedAtUtc = now,
                DeadlineUtc = effectiveDeadline,
                Status = AttemptStatus.InProgress,
                TotalMarks = exam.TotalMarks
            };

            _db.ExamAttempts.Add(attempt);
            await _db.SaveChangesAsync();
        }

        var answerMap = attempt.Answers.ToDictionary(a => a.QuestionId, a => a.SelectedOption);
        var questions = exam.ExamQuestions
            .Where(eq => eq.Question != null)
            .OrderBy(eq => eq.OrderIndex)
            .Select(eq => new ExamQuestionForStudentDto(
                eq.QuestionId,
                eq.OrderIndex,
                eq.Question!.Text,
                eq.Question.OptionA,
                eq.Question.OptionB,
                eq.Question.OptionC,
                eq.Question.OptionD,
                eq.Question.Marks,
                answerMap.GetValueOrDefault(eq.QuestionId)
            ))
            .ToList();

        return Ok(new StartAttemptResponse(
            attempt.Id,
            exam.Id,
            exam.Title,
            attempt.StartedAtUtc,
            attempt.DeadlineUtc,
            DateTime.UtcNow,
            attempt.Status,
            attempt.TabSwitchCount,
            questions
        ));
    }

    [Authorize(Roles = UserRoles.Student)]
    [HttpPut("{attemptId:int}/answer")]
    public async Task<IActionResult> SaveAnswer(int attemptId, SaveAnswerRequest request)
    {
        var attempt = await _db.ExamAttempts
            .Include(a => a.Exam)
            .FirstOrDefaultAsync(a => a.Id == attemptId && a.StudentId == CurrentUserId);

        if (attempt == null) return NotFound();

        if (attempt.Status != AttemptStatus.InProgress)
            return Conflict(new { message = "Attempt is already finalized.", autoSubmitted = attempt.Status == AttemptStatus.AutoSubmitted });

        var now = DateTime.UtcNow;
        if (attempt.DeadlineUtc <= now || attempt.Exam!.EndTimeUtc <= now)
        {
            await _evaluator.FinalizeAttemptAsync(attempt.Id, isAutoSubmitted: true);
            return Conflict(new { message = "Time expired. Attempt has been auto-submitted.", autoSubmitted = true });
        }

        var validQuestion = await _db.ExamQuestions.AnyAsync(eq => eq.ExamId == attempt.ExamId && eq.QuestionId == request.QuestionId);
        if (!validQuestion)
            return BadRequest(new { message = "Question does not belong to this exam." });

        var existing = await _db.AttemptAnswers
            .FirstOrDefaultAsync(aa => aa.AttemptId == attemptId && aa.QuestionId == request.QuestionId);

        if (existing == null)
        {
            _db.AttemptAnswers.Add(new AttemptAnswer
            {
                AttemptId = attemptId,
                QuestionId = request.QuestionId,
                SelectedOption = request.SelectedOption?.ToUpperInvariant(),
                UpdatedAtUtc = now
            });
        }
        else
        {
            existing.SelectedOption = request.SelectedOption?.ToUpperInvariant();
            existing.UpdatedAtUtc = now;
        }

        await _db.SaveChangesAsync();
        return Ok(new { savedAtUtc = now });
    }

    [Authorize(Roles = UserRoles.Student)]
    [HttpPost("{attemptId:int}/activity")]
    public async Task<IActionResult> LogActivity(int attemptId, LogActivityRequest request)
    {
        var attempt = await _db.ExamAttempts
            .Include(a => a.Exam)
            .FirstOrDefaultAsync(a => a.Id == attemptId && a.StudentId == CurrentUserId);

        if (attempt == null) return NotFound();
        if (attempt.Status != AttemptStatus.InProgress) return Ok();

        var now = DateTime.UtcNow;
        if (attempt.DeadlineUtc <= now || attempt.Exam!.EndTimeUtc <= now)
        {
            await _evaluator.FinalizeAttemptAsync(attempt.Id, isAutoSubmitted: true);
            return Conflict(new { message = "Time expired. Attempt has been auto-submitted.", autoSubmitted = true });
        }

        var eventType = request.EventType.Trim();
        var isTabSwitch = eventType == "TabSwitch";
        var isWarningEvent = eventType is
            "TabSwitch" or "WindowBlur" or "FullscreenExit" or
            "NoFaceDetected" or "MultipleFacesDetected" or "CameraDisconnected" or "LookingAway" or
            "PhoneDetected" or "BookDetected" or "LaptopDetected";
        var isCameraOrObjectWarning = eventType is
            "NoFaceDetected" or "MultipleFacesDetected" or "CameraDisconnected" or "LookingAway" or
            "PhoneDetected" or "BookDetected" or "LaptopDetected";

        if (isTabSwitch)
        {
            attempt.TabSwitchCount++;
        }

        if (isCameraOrObjectWarning)
        {
            attempt.ProctoringWarningCount++;
            if (eventType == "CameraDisconnected")
            {
                attempt.CameraStatus = "Disconnected";
            }
        }

        _db.ActivityLogs.Add(new ActivityLog
        {
            AttemptId = attemptId,
            EventType = eventType,
            Details = request.Details.Trim(),
            Severity = isWarningEvent ? "Warning" : "Info",
            TimestampUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        var autoSubmitted = false;
        if (isTabSwitch && attempt.TabSwitchCount > 5)
        {
            await _evaluator.FinalizeAttemptAsync(
                attemptId,
                isAutoSubmitted: true,
                submissionReason: "TabSwitchLimitExceeded");
            autoSubmitted = true;
        }

        return Ok(new
        {
            tabSwitchCount = attempt.TabSwitchCount,
            proctoringWarningCount = attempt.ProctoringWarningCount,
            autoSubmitted,
            submissionReason = attempt.SubmissionReason,
            status = attempt.Status
        });
    }

    [Authorize(Roles = UserRoles.Student)]
    [HttpPut("{attemptId:int}/camera-status")]
    public async Task<IActionResult> UpdateCameraStatus(int attemptId, CameraStatusRequest request)
    {
        var attempt = await _db.ExamAttempts
            .Include(a => a.Exam)
            .FirstOrDefaultAsync(a => a.Id == attemptId && a.StudentId == CurrentUserId);

        if (attempt == null) return NotFound();
        if (attempt.Status != AttemptStatus.InProgress)
            return Conflict(new { message = "Attempt is already finalized." });

        var now = DateTime.UtcNow;
        if (attempt.DeadlineUtc <= now || attempt.Exam!.EndTimeUtc <= now)
        {
            await _evaluator.FinalizeAttemptAsync(attempt.Id, isAutoSubmitted: true);
            return Conflict(new { message = "Time expired. Attempt has been auto-submitted.", autoSubmitted = true });
        }

        attempt.CameraStatus = request.CameraStatus.Trim();
        if (request.CameraConsentGiven)
        {
            attempt.CameraConsentGiven = true;
        }

        await _db.SaveChangesAsync();
        return Ok(new { attempt.CameraStatus, attempt.CameraConsentGiven });
    }

    [Authorize(Roles = UserRoles.Student)]
    [HttpPost("{attemptId:int}/submit")]
    public async Task<ActionResult<AttemptResultDto>> Submit(int attemptId)
    {
        var attempt = await _db.ExamAttempts
            .FirstOrDefaultAsync(a => a.Id == attemptId && a.StudentId == CurrentUserId);

        if (attempt == null) return NotFound();

        if (attempt.Status == AttemptStatus.InProgress)
        {
            var expired = DateTime.UtcNow > attempt.DeadlineUtc.AddSeconds(5);
            await _evaluator.FinalizeAttemptAsync(attemptId, isAutoSubmitted: expired);
        }

        return await GetResult(attemptId);
    }

    [HttpGet("{attemptId:int}/result")]
    public async Task<ActionResult<AttemptResultDto>> GetResult(int attemptId)
    {
        var attempt = await _db.ExamAttempts
            .Include(a => a.Student)
            .Include(a => a.Exam)
                .ThenInclude(e => e!.ExamQuestions.OrderBy(eq => eq.OrderIndex))
                    .ThenInclude(eq => eq.Question)
            .Include(a => a.Answers)
            .FirstOrDefaultAsync(a => a.Id == attemptId);

        if (attempt == null) return NotFound();

        var isStaff = CurrentUserRole is UserRoles.Admin or UserRoles.Examiner;
        if (!isStaff && attempt.StudentId != CurrentUserId)
            return Forbid();
        if (CurrentUserRole == UserRoles.Examiner && attempt.Exam!.CreatedById != CurrentUserId)
            return Forbid();

        if (attempt.Status == AttemptStatus.InProgress)
        {
            var now = DateTime.UtcNow;
            if (attempt.DeadlineUtc <= now || attempt.Exam!.EndTimeUtc <= now)
            {
                attempt = await _evaluator.FinalizeAttemptAsync(attempt.Id, isAutoSubmitted: true);
            }
            else
            {
                return BadRequest(new { message = "Attempt is still in progress." });
            }
        }

        var exam = attempt.Exam!;
        var canViewDetails = isStaff || exam.ResultsPublished;
        var answerMap = attempt.Answers.ToDictionary(a => a.QuestionId, a => a.SelectedOption);

        List<AttemptResultQuestionDto>? questionResults = null;
        if (canViewDetails)
        {
            questionResults = exam.ExamQuestions
                .Where(eq => eq.Question != null)
                .OrderBy(eq => eq.OrderIndex)
                .Select(eq =>
                {
                    var q = eq.Question!;
                    answerMap.TryGetValue(q.Id, out var selected);
                    var isCorrect = string.Equals(selected, q.CorrectOption, StringComparison.OrdinalIgnoreCase);
                    return new AttemptResultQuestionDto(
                        q.Id, q.Text, q.OptionA, q.OptionB, q.OptionC, q.OptionD,
                        q.CorrectOption, selected, q.Marks, isCorrect);
                })
                .ToList();
        }

        return Ok(new AttemptResultDto(
            attempt.Id,
            exam.Id,
            exam.Title,
            attempt.Student?.FullName ?? "",
            attempt.Student?.Email ?? "",
            attempt.Status,
            attempt.SubmissionReason,
            attempt.StartedAtUtc,
            attempt.SubmittedAtUtc,
            canViewDetails ? attempt.Score : 0,
            attempt.TotalMarks,
            exam.PassingMarks,
            canViewDetails ? attempt.Percentage : 0,
            canViewDetails && attempt.IsPassed,
            exam.ResultsPublished,
            attempt.TabSwitchCount,
            questionResults
        ));
    }

    [Authorize(Roles = $"{UserRoles.Admin},{UserRoles.Examiner}")]
    [HttpGet("exam/{examId:int}/monitor")]
    public async Task<ActionResult<List<ExamAttemptMonitorDto>>> MonitorExam(int examId)
    {
        var exam = await _db.Exams.FindAsync(examId);
        if (exam == null) return NotFound();
        if (CurrentUserRole == UserRoles.Examiner && exam.CreatedById != CurrentUserId)
            return Forbid();

        await _evaluator.FinalizeExpiredAttemptsAsync();

        var attempts = await _db.ExamAttempts
            .Where(a => a.ExamId == examId)
            .Include(a => a.Student)
            .OrderByDescending(a => a.StartedAtUtc)
            .Select(a => new ExamAttemptMonitorDto(
                a.Id,
                a.StudentId,
                a.Student != null ? a.Student.FullName : "",
                a.Student != null ? a.Student.Email : "",
                a.Status,
                a.StartedAtUtc,
                a.DeadlineUtc,
                a.SubmittedAtUtc,
                a.Score,
                a.TotalMarks,
                a.Percentage,
                a.IsPassed,
                a.TabSwitchCount,
                a.ActivityLogs.Count,
                a.CameraConsentGiven,
                a.CameraStatus,
                a.ProctoringWarningCount,
                a.ProctoringReviewStatus,
                a.ProctoringReviewNotes,
                a.SubmissionReason
            ))
            .ToListAsync();

        return Ok(attempts);
    }

    [Authorize(Roles = $"{UserRoles.Admin},{UserRoles.Examiner}")]
    [HttpPut("{attemptId:int}/proctoring-review")]
    public async Task<IActionResult> ReviewProctoring(int attemptId, ProctoringReviewRequest request)
    {
        var validStatuses = new[] { "Pending", "Cleared", "Flagged" };
        if (!validStatuses.Contains(request.ReviewStatus))
            return BadRequest(new { message = "ReviewStatus must be Pending, Cleared, or Flagged." });

        var attempt = await _db.ExamAttempts
            .Include(a => a.Exam)
            .FirstOrDefaultAsync(a => a.Id == attemptId);
        if (attempt == null) return NotFound();
        if (CurrentUserRole == UserRoles.Examiner && attempt.Exam!.CreatedById != CurrentUserId)
            return Forbid();

        attempt.ProctoringReviewStatus = request.ReviewStatus;
        attempt.ProctoringReviewNotes = request.Notes.Trim();
        await _db.SaveChangesAsync();

        return Ok(new { attempt.ProctoringReviewStatus, attempt.ProctoringReviewNotes });
    }

    [Authorize(Roles = $"{UserRoles.Admin},{UserRoles.Examiner}")]
    [HttpGet("{attemptId:int}/activities")]
    public async Task<ActionResult<List<ActivityLogDto>>> GetActivityLogs(int attemptId)
    {
        var attempt = await _db.ExamAttempts
            .Include(a => a.Exam)
            .FirstOrDefaultAsync(a => a.Id == attemptId);
        if (attempt == null) return NotFound();
        if (CurrentUserRole == UserRoles.Examiner && attempt.Exam!.CreatedById != CurrentUserId)
            return Forbid();

        var logs = await _db.ActivityLogs
            .Where(l => l.AttemptId == attemptId)
            .OrderByDescending(l => l.TimestampUtc)
            .Select(l => new ActivityLogDto(l.Id, l.EventType, l.Details, l.Severity, l.TimestampUtc))
            .ToListAsync();

        return Ok(logs);
    }
}
