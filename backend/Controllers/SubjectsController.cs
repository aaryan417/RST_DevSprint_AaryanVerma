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
[Authorize]
public class SubjectsController : ControllerBase
{
    private readonly AppDbContext _db;

    public SubjectsController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<ActionResult<List<SubjectDto>>> GetAll()
    {
        var list = await _db.Subjects
            .OrderBy(s => s.Name)
            .Select(s => new SubjectDto(s.Id, s.Name, s.Code, s.Description, s.CreatedById, s.CreatedAtUtc))
            .ToListAsync();
        return Ok(list);
    }

    [Authorize(Roles = $"{UserRoles.Admin},{UserRoles.Examiner}")]
    [HttpPost]
    public async Task<ActionResult<SubjectDto>> Create(SubjectRequest request)
    {
        var code = request.Code.Trim().ToUpperInvariant();
        if (await _db.Subjects.AnyAsync(s => s.Code.ToUpper() == code))
            return Conflict(new { message = $"Subject code '{code}' already exists." });

        var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var subject = new Subject
        {
            Name = request.Name.Trim(),
            Code = code,
            Description = request.Description.Trim(),
            CreatedById = userId
        };

        _db.Subjects.Add(subject);
        await _db.SaveChangesAsync();

        var dto = new SubjectDto(subject.Id, subject.Name, subject.Code, subject.Description, subject.CreatedById, subject.CreatedAtUtc);
        return CreatedAtAction(nameof(GetAll), new { id = subject.Id }, dto);
    }

    [Authorize(Roles = $"{UserRoles.Admin},{UserRoles.Examiner}")]
    [HttpPut("{id:int}")]
    public async Task<ActionResult<SubjectDto>> Update(int id, SubjectRequest request)
    {
        var subject = await _db.Subjects.FindAsync(id);
        if (subject == null) return NotFound();

        var code = request.Code.Trim().ToUpperInvariant();
        if (await _db.Subjects.AnyAsync(s => s.Id != id && s.Code.ToUpper() == code))
            return Conflict(new { message = $"Subject code '{code}' already exists." });

        subject.Name = request.Name.Trim();
        subject.Code = code;
        subject.Description = request.Description.Trim();
        await _db.SaveChangesAsync();

        return Ok(new SubjectDto(subject.Id, subject.Name, subject.Code, subject.Description, subject.CreatedById, subject.CreatedAtUtc));
    }

    [Authorize(Roles = $"{UserRoles.Admin},{UserRoles.Examiner}")]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var subject = await _db.Subjects.FindAsync(id);
        if (subject == null) return NotFound();

        var inUse = await _db.Questions.AnyAsync(q => q.SubjectId == id) || await _db.Exams.AnyAsync(e => e.SubjectId == id);
        if (inUse)
            return BadRequest(new { message = "Cannot delete subject that has questions or exams." });

        _db.Subjects.Remove(subject);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}
