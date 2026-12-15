using System.ComponentModel.DataAnnotations;

namespace ExamSphere.Api.Models;

public static class UserRoles
{
    public const string Admin = "Admin";
    public const string Examiner = "Examiner";
    public const string Student = "Student";
}

public static class AttemptStatus
{
    public const string InProgress = "InProgress";
    public const string Submitted = "Submitted";
    public const string AutoSubmitted = "AutoSubmitted";
}

public class User
{
    public int Id { get; set; }
    [MaxLength(120)]
    public string FullName { get; set; } = string.Empty;
    [MaxLength(180)]
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    [MaxLength(30)]
    public string Role { get; set; } = UserRoles.Student;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class Subject
{
    public int Id { get; set; }
    [MaxLength(120)]
    public string Name { get; set; } = string.Empty;
    [MaxLength(30)]
    public string Code { get; set; } = string.Empty;
    [MaxLength(500)]
    public string Description { get; set; } = string.Empty;
    public int CreatedById { get; set; }
    public User? CreatedBy { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class Question
{
    public int Id { get; set; }
    public int SubjectId { get; set; }
    public Subject? Subject { get; set; }
    public string Text { get; set; } = string.Empty;
    public string OptionA { get; set; } = string.Empty;
    public string OptionB { get; set; } = string.Empty;
    public string OptionC { get; set; } = string.Empty;
    public string OptionD { get; set; } = string.Empty;
    [MaxLength(1)]
    public string CorrectOption { get; set; } = "A";
    public int Marks { get; set; } = 1;
    [MaxLength(20)]
    public string Difficulty { get; set; } = "Medium";
    public int CreatedById { get; set; }
    public User? CreatedBy { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class Exam
{
    public int Id { get; set; }
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;
    [MaxLength(1000)]
    public string Description { get; set; } = string.Empty;
    public int SubjectId { get; set; }
    public Subject? Subject { get; set; }
    public int DurationMinutes { get; set; }
    public DateTime StartTimeUtc { get; set; }
    public DateTime EndTimeUtc { get; set; }
    public int TotalMarks { get; set; }
    public int PassingMarks { get; set; }
    public bool IsPublished { get; set; }
    public bool ResultsPublished { get; set; }
    public int CreatedById { get; set; }
    public User? CreatedBy { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<ExamQuestion> ExamQuestions { get; set; } = new List<ExamQuestion>();
    public ICollection<ExamAssignment> Assignments { get; set; } = new List<ExamAssignment>();
}

public class ExamQuestion
{
    public int Id { get; set; }
    public int ExamId { get; set; }
    public Exam? Exam { get; set; }
    public int QuestionId { get; set; }
    public Question? Question { get; set; }
    public int OrderIndex { get; set; }
}

public class ExamAssignment
{
    public int Id { get; set; }
    public int ExamId { get; set; }
    public Exam? Exam { get; set; }
    public int StudentId { get; set; }
    public User? Student { get; set; }
    public DateTime AssignedAtUtc { get; set; } = DateTime.UtcNow;
}

public class ExamAttempt
{
    public int Id { get; set; }
    public int ExamId { get; set; }
    public Exam? Exam { get; set; }
    public int StudentId { get; set; }
    public User? Student { get; set; }
    public DateTime StartedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime DeadlineUtc { get; set; }
    public DateTime? SubmittedAtUtc { get; set; }
    [MaxLength(30)]
    public string Status { get; set; } = AttemptStatus.InProgress;
    [MaxLength(60)]
    public string SubmissionReason { get; set; } = string.Empty;
    public int Score { get; set; }
    public int TotalMarks { get; set; }
    public double Percentage { get; set; }
    public bool IsPassed { get; set; }
    public int TabSwitchCount { get; set; }
    public bool CameraConsentGiven { get; set; }
    [MaxLength(30)]
    public string CameraStatus { get; set; } = "NotStarted";
    public int ProctoringWarningCount { get; set; }
    [MaxLength(30)]
    public string ProctoringReviewStatus { get; set; } = "Pending";
    [MaxLength(500)]
    public string ProctoringReviewNotes { get; set; } = string.Empty;

    public ICollection<AttemptAnswer> Answers { get; set; } = new List<AttemptAnswer>();
    public ICollection<ActivityLog> ActivityLogs { get; set; } = new List<ActivityLog>();
}

public class AttemptAnswer
{
    public int Id { get; set; }
    public int AttemptId { get; set; }
    public ExamAttempt? Attempt { get; set; }
    public int QuestionId { get; set; }
    public Question? Question { get; set; }
    [MaxLength(1)]
    public string? SelectedOption { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class ActivityLog
{
    public int Id { get; set; }
    public int AttemptId { get; set; }
    public ExamAttempt? Attempt { get; set; }
    [MaxLength(50)]
    public string EventType { get; set; } = string.Empty;
    [MaxLength(300)]
    public string Details { get; set; } = string.Empty;
    [MaxLength(20)]
    public string Severity { get; set; } = "Info";
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
}
