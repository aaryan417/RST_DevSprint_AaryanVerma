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
public class AuthController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly JwtService _jwt;

    public AuthController(AppDbContext db, JwtService jwt)
    {
        _db = db;
        _jwt = jwt;
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email);
        if (user == null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
            return Unauthorized(new { message = "Invalid email or password." });

        var token = _jwt.GenerateToken(user);
        return Ok(new AuthResponse(token, ToDto(user)));
    }

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        if (await _db.Users.AnyAsync(u => u.Email.ToLower() == email))
            return Conflict(new { message = "Email is already registered." });

        // Public registration always creates Student accounts for security; Admin creates Examiner/Admin accounts.
        var user = new User
        {
            FullName = request.FullName.Trim(),
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
            Role = UserRoles.Student
        };

        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        var token = _jwt.GenerateToken(user);
        return CreatedAtAction(nameof(Me), new AuthResponse(token, ToDto(user)));
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me()
    {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(idStr, out var userId))
            return Unauthorized();

        var user = await _db.Users.FindAsync(userId);
        return user == null ? NotFound() : Ok(ToDto(user));
    }

    [Authorize(Roles = $"{UserRoles.Admin},{UserRoles.Examiner}")]
    [HttpGet("students")]
    public async Task<ActionResult<List<UserDto>>> GetStudents()
    {
        var students = await _db.Users
            .Where(u => u.Role == UserRoles.Student)
            .OrderBy(u => u.FullName)
            .Select(u => ToDto(u))
            .ToListAsync();
        return Ok(students);
    }

    [Authorize(Roles = UserRoles.Admin)]
    [HttpGet("users")]
    public async Task<ActionResult<List<UserDto>>> GetAllUsers()
    {
        var users = await _db.Users
            .OrderByDescending(u => u.CreatedAtUtc)
            .Select(u => ToDto(u))
            .ToListAsync();
        return Ok(users);
    }

    [Authorize(Roles = UserRoles.Admin)]
    [HttpPost("users")]
    public async Task<ActionResult<UserDto>> CreateUser(CreateUserRequest request)
    {
        var validRoles = new[] { UserRoles.Admin, UserRoles.Examiner, UserRoles.Student };
        if (!validRoles.Contains(request.Role))
            return BadRequest(new { message = "Role must be Admin, Examiner, or Student." });

        var email = request.Email.Trim().ToLowerInvariant();
        if (await _db.Users.AnyAsync(u => u.Email.ToLower() == email))
            return Conflict(new { message = "Email already exists." });

        var user = new User
        {
            FullName = request.FullName.Trim(),
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
            Role = request.Role
        };
        _db.Users.Add(user);
        await _db.SaveChangesAsync();
        return CreatedAtAction(nameof(GetAllUsers), ToDto(user));
    }

    [Authorize(Roles = UserRoles.Admin)]
    [HttpPut("users/{id:int}")]
    public async Task<ActionResult<UserDto>> UpdateUser(int id, UpdateUserRequest request)
    {
        var validRoles = new[] { UserRoles.Admin, UserRoles.Examiner, UserRoles.Student };
        if (!validRoles.Contains(request.Role))
            return BadRequest(new { message = "Role must be Admin, Examiner, or Student." });

        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (id == currentUserId && request.Role != UserRoles.Admin)
            return BadRequest(new { message = "Cannot remove your own Admin role." });

        var user = await _db.Users.FindAsync(id);
        if (user == null) return NotFound();

        user.FullName = request.FullName.Trim();
        user.Role = request.Role;
        await _db.SaveChangesAsync();

        return Ok(ToDto(user));
    }

    [Authorize(Roles = UserRoles.Admin)]
    [HttpDelete("users/{id:int}")]
    public async Task<IActionResult> DeleteUser(int id)
    {
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (id == currentUserId)
            return BadRequest(new { message = "Cannot delete your own account." });

        var user = await _db.Users.FindAsync(id);
        if (user == null) return NotFound();

        _db.Users.Remove(user);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private static UserDto ToDto(User u) => new(u.Id, u.FullName, u.Email, u.Role, u.CreatedAtUtc);
}
