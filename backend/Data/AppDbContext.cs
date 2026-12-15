using ExamSphere.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ExamSphere.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<Subject> Subjects => Set<Subject>();
    public DbSet<Question> Questions => Set<Question>();
    public DbSet<Exam> Exams => Set<Exam>();
    public DbSet<ExamQuestion> ExamQuestions => Set<ExamQuestion>();
    public DbSet<ExamAssignment> ExamAssignments => Set<ExamAssignment>();
    public DbSet<ExamAttempt> ExamAttempts => Set<ExamAttempt>();
    public DbSet<AttemptAnswer> AttemptAnswers => Set<AttemptAnswer>();
    public DbSet<ActivityLog> ActivityLogs => Set<ActivityLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<User>()
            .HasIndex(u => u.Email)
            .IsUnique();

        modelBuilder.Entity<Subject>()
            .HasIndex(s => s.Code)
            .IsUnique();

        modelBuilder.Entity<ExamQuestion>()
            .HasIndex(eq => new { eq.ExamId, eq.QuestionId })
            .IsUnique();

        modelBuilder.Entity<ExamAssignment>()
            .HasIndex(ea => new { ea.ExamId, ea.StudentId })
            .IsUnique();

        modelBuilder.Entity<ExamAttempt>()
            .HasIndex(a => new { a.ExamId, a.StudentId })
            .IsUnique();

        modelBuilder.Entity<AttemptAnswer>()
            .HasIndex(aa => new { aa.AttemptId, aa.QuestionId })
            .IsUnique();
    }
}
