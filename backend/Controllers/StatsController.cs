using System.Security.Claims;
using ExamSphere.Api.Data;
using ExamSphere.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamSphere.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = $"{UserRoles.Admin},{UserRoles.Examiner}")]
public class StatsController : ControllerBase
{
    private readonly AppDbContext _db;

    public StatsController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> GetStats()
    {
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

        var totalUsers = await _db.Users.CountAsync();
        var totalStudents = await _db.Users.CountAsync(u => u.Role == UserRoles.Student);
        var totalExaminers = await _db.Users.CountAsync(u => u.Role == UserRoles.Examiner);
        var totalSubjects = await _db.Subjects.CountAsync();
        var totalQuestions = await _db.Questions.CountAsync();
        var totalExams = await _db.Exams.CountAsync();
        var publishedExams = await _db.Exams.CountAsync(e => e.IsPublished);
        var totalAttempts = await _db.ExamAttempts.CountAsync();
        var completedAttempts = await _db.ExamAttempts.CountAsync(a => a.Status != AttemptStatus.InProgress);
        var passedAttempts = await _db.ExamAttempts.CountAsync(a => a.Status != AttemptStatus.InProgress && a.IsPassed);
        var avgPercentage = completedAttempts > 0
            ? Math.Round(await _db.ExamAttempts
                .Where(a => a.Status != AttemptStatus.InProgress)
                .AverageAsync(a => a.Percentage), 2)
            : 0;
        var flaggedAttempts = await _db.ExamAttempts.CountAsync(a => a.TabSwitchCount > 0);

        var myCreatedExams = await _db.Exams.CountAsync(e => e.CreatedById == currentUserId);
        var myAssignedStudents = await _db.ExamAssignments
            .Where(ea => ea.Exam!.CreatedById == currentUserId)
            .Select(ea => ea.StudentId)
            .Distinct()
            .CountAsync();
        var myExamAttempts = await _db.ExamAttempts.CountAsync(a => a.Exam!.CreatedById == currentUserId);
        var myCompletedAttempts = await _db.ExamAttempts.CountAsync(a =>
            a.Exam!.CreatedById == currentUserId && a.Status != AttemptStatus.InProgress);

        return Ok(new
        {
            totalUsers,
            totalStudents,
            totalExaminers,
            totalSubjects,
            totalQuestions,
            totalExams,
            publishedExams,
            totalAttempts,
            completedAttempts,
            passedAttempts,
            avgPercentage,
            flaggedAttempts,
            myCreatedExams,
            myAssignedStudents,
            myExamAttempts,
            myCompletedAttempts
        });
    }
}
