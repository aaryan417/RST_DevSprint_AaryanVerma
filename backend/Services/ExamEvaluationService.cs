using ExamSphere.Api.Data;
using ExamSphere.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ExamSphere.Api.Services;

public class ExamEvaluationService
{
    private readonly AppDbContext _db;

    public ExamEvaluationService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<ExamAttempt> FinalizeAttemptAsync(
        int attemptId,
        bool isAutoSubmitted,
        string submissionReason = "",
        CancellationToken ct = default)
    {
        var attempt = await _db.ExamAttempts
            .Include(a => a.Exam)
                .ThenInclude(e => e!.ExamQuestions)
                    .ThenInclude(eq => eq.Question)
            .Include(a => a.Answers)
            .FirstOrDefaultAsync(a => a.Id == attemptId, ct)
            ?? throw new KeyNotFoundException("Attempt not found.");

        if (attempt.Status != AttemptStatus.InProgress)
            return attempt;

        var exam = attempt.Exam ?? throw new InvalidOperationException("Exam not loaded.");
        var examQuestions = exam.ExamQuestions.Select(eq => eq.Question!).Where(q => q != null).ToList();

        int totalMarks = examQuestions.Sum(q => q.Marks);
        int score = 0;

        var answerMap = attempt.Answers.ToDictionary(a => a.QuestionId, a => a.SelectedOption);
        foreach (var q in examQuestions)
        {
            if (answerMap.TryGetValue(q.Id, out var selected) &&
                !string.IsNullOrEmpty(selected) &&
                string.Equals(selected, q.CorrectOption, StringComparison.OrdinalIgnoreCase))
            {
                score += q.Marks;
            }
        }

        attempt.TotalMarks = totalMarks;
        attempt.Score = score;
        attempt.Percentage = totalMarks > 0 ? Math.Round((double)score / totalMarks * 100.0, 2) : 0;
        attempt.IsPassed = score >= exam.PassingMarks;
        attempt.SubmittedAtUtc = DateTime.UtcNow;
        attempt.Status = isAutoSubmitted ? AttemptStatus.AutoSubmitted : AttemptStatus.Submitted;
        attempt.SubmissionReason = !string.IsNullOrWhiteSpace(submissionReason)
            ? submissionReason
            : (isAutoSubmitted ? "TimeExpired" : "Manual");

        await _db.SaveChangesAsync(ct);
        return attempt;
    }

    public async Task<int> FinalizeExpiredAttemptsAsync(CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var expiredIds = await _db.ExamAttempts
            .Where(a => a.Status == AttemptStatus.InProgress &&
                        (a.DeadlineUtc <= now || a.Exam!.EndTimeUtc <= now))
            .Select(a => a.Id)
            .ToListAsync(ct);

        int count = 0;
        foreach (var id in expiredIds)
        {
            await FinalizeAttemptAsync(id, isAutoSubmitted: true, ct: ct);
            count++;
        }

        return count;
    }
}
