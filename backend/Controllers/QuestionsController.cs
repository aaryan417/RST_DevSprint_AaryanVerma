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
public class QuestionsController : ControllerBase
{
    private readonly AppDbContext _db;

    public QuestionsController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<ActionResult<List<QuestionDto>>> GetAll([FromQuery] int? subjectId)
    {
        var query = _db.Questions.Include(q => q.Subject).AsQueryable();
        if (subjectId.HasValue)
            query = query.Where(q => q.SubjectId == subjectId.Value);

        var list = await query
            .OrderByDescending(q => q.CreatedAtUtc)
            .Select(q => new QuestionDto(
                q.Id, q.SubjectId, q.Subject != null ? q.Subject.Name : "",
                q.Text, q.OptionA, q.OptionB, q.OptionC, q.OptionD,
                q.CorrectOption, q.Marks, q.Difficulty, q.CreatedAtUtc))
            .ToListAsync();

        return Ok(list);
    }

    [HttpPost]
    public async Task<ActionResult<QuestionDto>> Create(QuestionRequest request)
    {
        var subject = await _db.Subjects.FindAsync(request.SubjectId);
        if (subject == null)
            return BadRequest(new { message = "Subject not found." });

        var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var q = new Question
        {
            SubjectId = request.SubjectId,
            Text = request.Text.Trim(),
            OptionA = request.OptionA.Trim(),
            OptionB = request.OptionB.Trim(),
            OptionC = request.OptionC.Trim(),
            OptionD = request.OptionD.Trim(),
            CorrectOption = request.CorrectOption.Trim().ToUpperInvariant(),
            Marks = request.Marks,
            Difficulty = string.IsNullOrWhiteSpace(request.Difficulty) ? "Medium" : request.Difficulty.Trim(),
            CreatedById = userId
        };

        _db.Questions.Add(q);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetAll), new { id = q.Id }, new QuestionDto(
            q.Id, q.SubjectId, subject.Name,
            q.Text, q.OptionA, q.OptionB, q.OptionC, q.OptionD,
            q.CorrectOption, q.Marks, q.Difficulty, q.CreatedAtUtc));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<QuestionDto>> Update(int id, QuestionRequest request)
    {
        var q = await _db.Questions.Include(x => x.Subject).FirstOrDefaultAsync(x => x.Id == id);
        if (q == null) return NotFound();

        var subject = await _db.Subjects.FindAsync(request.SubjectId);
        if (subject == null)
            return BadRequest(new { message = "Subject not found." });

        q.SubjectId = request.SubjectId;
        q.Text = request.Text.Trim();
        q.OptionA = request.OptionA.Trim();
        q.OptionB = request.OptionB.Trim();
        q.OptionC = request.OptionC.Trim();
        q.OptionD = request.OptionD.Trim();
        q.CorrectOption = request.CorrectOption.Trim().ToUpperInvariant();
        q.Marks = request.Marks;
        q.Difficulty = string.IsNullOrWhiteSpace(request.Difficulty) ? "Medium" : request.Difficulty.Trim();

        await _db.SaveChangesAsync();

        return Ok(new QuestionDto(
            q.Id, q.SubjectId, subject.Name,
            q.Text, q.OptionA, q.OptionB, q.OptionC, q.OptionD,
            q.CorrectOption, q.Marks, q.Difficulty, q.CreatedAtUtc));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var q = await _db.Questions.FindAsync(id);
        if (q == null) return NotFound();

        var inExam = await _db.ExamQuestions.AnyAsync(eq => eq.QuestionId == id);
        if (inExam)
            return BadRequest(new { message = "Cannot delete question currently assigned to an exam." });

        _db.Questions.Remove(q);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}
