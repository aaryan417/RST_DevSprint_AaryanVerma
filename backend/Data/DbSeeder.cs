using ExamSphere.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ExamSphere.Api.Data;

public static class DbSeeder
{
    public static async Task SeedAsync(AppDbContext db, IConfiguration config)
    {
        if (await db.Users.AnyAsync(u => u.Role == UserRoles.Admin))
            return;

        var adminEmail = Environment.GetEnvironmentVariable("ADMIN_EMAIL")
            ?? config["SeedAdmin:Email"];
        var adminPassword = Environment.GetEnvironmentVariable("ADMIN_PASSWORD")
            ?? config["SeedAdmin:Password"];
        var adminName = Environment.GetEnvironmentVariable("ADMIN_NAME")
            ?? config["SeedAdmin:FullName"]
            ?? "System Administrator";

        if (string.IsNullOrWhiteSpace(adminEmail) || string.IsNullOrWhiteSpace(adminPassword))
            return;

        var normalizedEmail = adminEmail.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.Email.ToLower() == normalizedEmail))
            return;

        var admin = new User
        {
            FullName = adminName.Trim(),
            Email = normalizedEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(adminPassword),
            Role = UserRoles.Admin
        };

        db.Users.Add(admin);
        await db.SaveChangesAsync();
    }
}
