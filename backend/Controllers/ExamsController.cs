using System.Security.Claims;
using ExamSphere.Api.Data;
using ExamSphere.Api.DTOs;
using ExamSphere.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamSphere.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = $"{UserRoles.Admin},{UserRoles.Examiner}")]
public class ExamsController : ControllerBase
{
    private readonly AppDbContext _db;

    public ExamsController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<ActionResult<List<ExamSummaryDto>>> GetAll()
    {
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var isExaminer = User.IsInRole(UserRoles.Examiner);

        var query = _db.Exams.Include(e => e.Subject).AsQueryable();
        if (isExaminer)
        {
            query = query.Where(e => e.CreatedById == currentUserId);
        }

        var exams = await query
            .OrderByDescending(e => e.CreatedAtUtc)
            .Select(e => new ExamSummaryDto(
                e.Id,
                e.Title,
                e.Description,
                e.SubjectId,
                e.Subject != null ? e.Subject.Name : "",
                e.DurationMinutes,
                e.StartTimeUtc,
                e.EndTimeUtc,
                e.TotalMarks,
                e.PassingMarks,
                e.IsPublished,
                e.ResultsPublished,
                e.ExamQuestions.Count,
                e.Assignments.Count,
                _db.ExamAttempts.Count(a => a.ExamId == e.Id),
                e.CreatedById
            ))
            .ToListAsync();

        return Ok(exams);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ExamDetailDto>> GetById(int id)
    {
        var exam = await _db.Exams
            .Include(e => e.Subject)
            .Include(e => e.ExamQuestions.OrderBy(eq => eq.OrderIndex))
                .ThenInclude(eq => eq.Question)
                    .ThenInclude(q => q!.Subject)
            .Include(e => e.Assignments)
                .ThenInclude(a => a.Student)
            .FirstOrDefaultAsync(e => e.Id == id);

        if (exam == null) return NotFound();
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (User.IsInRole(UserRoles.Examiner) && exam.CreatedById != currentUserId)
            return Forbid();

        var questions = exam.ExamQuestions
            .Where(eq => eq.Question != null)
            .Select(eq => new QuestionDto(
                eq.Question!.Id,
                eq.Question.SubjectId,
                eq.Question.Subject?.Name ?? "",
                eq.Question.Text,
                eq.Question.OptionA,
                eq.Question.OptionB,
                eq.Question.OptionC,
                eq.Question.OptionD,
                eq.Question.CorrectOption,
                eq.Question.Marks,
                eq.Question.Difficulty,
                eq.Question.CreatedAtUtc
            )).ToList();

        var students = exam.Assignments
            .Where(a => a.Student != null)
            .Select(a => new UserDto(
                a.Student!.Id,
                a.Student.FullName,
                a.Student.Email,
                a.Student.Role,
                a.Student.CreatedAtUtc
            )).ToList();

        return Ok(new ExamDetailDto(
            exam.Id,
            exam.Title,
            exam.Description,
            exam.SubjectId,
            exam.Subject?.Name ?? "",
            exam.DurationMinutes,
            exam.StartTimeUtc,
            exam.EndTimeUtc,
            exam.TotalMarks,
            exam.PassingMarks,
            exam.IsPublished,
            exam.ResultsPublished,
            questions,
            students
        ));
    }

    [HttpPost]
    public async Task<ActionResult<ExamSummaryDto>> Create(ExamRequest request)
    {
        if (request.EndTimeUtc <= request.StartTimeUtc)
            return BadRequest(new { message = "EndTimeUtc must be after StartTimeUtc." });

        var subject = await _db.Subjects.FindAsync(request.SubjectId);
        if (subject == null)
            return BadRequest(new { message = "Subject not found." });

        var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var exam = new Exam
        {
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            SubjectId = request.SubjectId,
            DurationMinutes = request.DurationMinutes,
            StartTimeUtc = DateTime.SpecifyKind(request.StartTimeUtc, DateTimeKind.Utc),
            EndTimeUtc = DateTime.SpecifyKind(request.EndTimeUtc, DateTimeKind.Utc),
            PassingMarks = request.PassingMarks,
            TotalMarks = 0,
            IsPublished = false,
            ResultsPublished = false,
            CreatedById = userId
        };

        _db.Exams.Add(exam);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = exam.Id }, new ExamSummaryDto(
            exam.Id, exam.Title, exam.Description, exam.SubjectId, subject.Name,
            exam.DurationMinutes, exam.StartTimeUtc, exam.EndTimeUtc,
            exam.TotalMarks, exam.PassingMarks, exam.IsPublished, exam.ResultsPublished,
            0, 0, 0, exam.CreatedById));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, ExamRequest request)
    {
        if (request.EndTimeUtc <= request.StartTimeUtc)
            return BadRequest(new { message = "EndTimeUtc must be after StartTimeUtc." });

        var exam = await _db.Exams.FindAsync(id);
        if (exam == null) return NotFound();
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (User.IsInRole(UserRoles.Examiner) && exam.CreatedById != currentUserId)
            return Forbid();

        exam.Title = request.Title.Trim();
        exam.Description = request.Description.Trim();
        exam.SubjectId = request.SubjectId;
        exam.DurationMinutes = request.DurationMinutes;
        exam.StartTimeUtc = DateTime.SpecifyKind(request.StartTimeUtc, DateTimeKind.Utc);
        exam.EndTimeUtc = DateTime.SpecifyKind(request.EndTimeUtc, DateTimeKind.Utc);
        exam.PassingMarks = request.PassingMarks;

        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPut("{id:int}/questions")]
    public async Task<IActionResult> AssignQuestions(int id, AssignQuestionsRequest request)
    {
        var exam = await _db.Exams.Include(e => e.ExamQuestions).FirstOrDefaultAsync(e => e.Id == id);
        if (exam == null) return NotFound();
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (User.IsInRole(UserRoles.Examiner) && exam.CreatedById != currentUserId)
            return Forbid();

        var distinctIds = request.QuestionIds.Distinct().ToList();
        var questions = await _db.Questions.Where(q => distinctIds.Contains(q.Id)).ToListAsync();
        if (questions.Count != distinctIds.Count)
            return BadRequest(new { message = "One or more question IDs were not found." });

        _db.ExamQuestions.RemoveRange(exam.ExamQuestions);
        for (int i = 0; i < distinctIds.Count; i++)
        {
            _db.ExamQuestions.Add(new ExamQuestion
            {
                ExamId = exam.Id,
                QuestionId = distinctIds[i],
                OrderIndex = i + 1
            });
        }

        exam.TotalMarks = questions.Sum(q => q.Marks);
        await _db.SaveChangesAsync();
        return Ok(new { totalMarks = exam.TotalMarks, questionCount = distinctIds.Count });
    }

    [HttpPut("{id:int}/students")]
    public async Task<IActionResult> AssignStudents(int id, AssignStudentsRequest request)
    {
        var exam = await _db.Exams.Include(e => e.Assignments).FirstOrDefaultAsync(e => e.Id == id);
        if (exam == null) return NotFound();
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (User.IsInRole(UserRoles.Examiner) && exam.CreatedById != currentUserId)
            return Forbid();

        var distinctIds = request.StudentIds.Distinct().ToList();
        var validStudentIds = await _db.Users
            .Where(u => distinctIds.Contains(u.Id) && u.Role == UserRoles.Student)
            .Select(u => u.Id)
            .ToListAsync();

        if (validStudentIds.Count != distinctIds.Count)
            return BadRequest(new { message = "One or more student IDs are invalid." });

        _db.ExamAssignments.RemoveRange(exam.Assignments);
        foreach (var studentId in validStudentIds)
        {
            _db.ExamAssignments.Add(new ExamAssignment
            {
                ExamId = exam.Id,
                StudentId = studentId
            });
        }

        await _db.SaveChangesAsync();
        return Ok(new { assignedCount = validStudentIds.Count });
    }

    [HttpPost("{id:int}/publish")]
    public async Task<IActionResult> Publish(int id, [FromQuery] bool publish = true)
    {
        var exam = await _db.Exams.Include(e => e.ExamQuestions).FirstOrDefaultAsync(e => e.Id == id);
        if (exam == null) return NotFound();
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (User.IsInRole(UserRoles.Examiner) && exam.CreatedById != currentUserId)
            return Forbid();

        if (publish && exam.ExamQuestions.Count == 0)
            return BadRequest(new { message = "Assign at least one question before publishing." });

        exam.IsPublished = publish;
        await _db.SaveChangesAsync();
        return Ok(new { isPublished = exam.IsPublished });
    }

    [HttpPost("{id:int}/publish-results")]
    public async Task<IActionResult> PublishResults(int id, [FromQuery] bool publish = true)
    {
        var exam = await _db.Exams.FindAsync(id);
        if (exam == null) return NotFound();
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (User.IsInRole(UserRoles.Examiner) && exam.CreatedById != currentUserId)
            return Forbid();

        exam.ResultsPublished = publish;
        await _db.SaveChangesAsync();
        return Ok(new { resultsPublished = exam.ResultsPublished });
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var exam = await _db.Exams.FindAsync(id);
        if (exam == null) return NotFound();
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (User.IsInRole(UserRoles.Examiner) && exam.CreatedById != currentUserId)
            return Forbid();

        if (await _db.ExamAttempts.AnyAsync(a => a.ExamId == id))
            return BadRequest(new { message = "Cannot delete an exam that already has student attempts." });

        _db.Exams.Remove(exam);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}
