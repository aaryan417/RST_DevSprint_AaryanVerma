using System.ComponentModel.DataAnnotations;

namespace ExamSphere.Api.DTOs;

public record LoginRequest([Required, EmailAddress] string Email, [Required] string Password);

public record RegisterRequest(
    [Required, MaxLength(120)] string FullName,
    [Required, EmailAddress, MaxLength(180)] string Email,
    [Required, MinLength(6)] string Password,
    string? Role
);

public record CreateUserRequest(
    [Required, MaxLength(120)] string FullName,
    [Required, EmailAddress, MaxLength(180)] string Email,
    [Required, MinLength(6)] string Password,
    [Required] string Role
);

public record UpdateUserRequest(
    [Required, MaxLength(120)] string FullName,
    [Required] string Role
);

public record UserDto(int Id, string FullName, string Email, string Role, DateTime CreatedAtUtc);

public record AuthResponse(string Token, UserDto User);

public record SubjectRequest(
    [Required, MaxLength(120)] string Name,
    [Required, MaxLength(30)] string Code,
    [MaxLength(500)] string Description
);

public record SubjectDto(int Id, string Name, string Code, string Description, int CreatedById, DateTime CreatedAtUtc);

public record QuestionRequest(
    [Required] int SubjectId,
    [Required] string Text,
    [Required] string OptionA,
    [Required] string OptionB,
    [Required] string OptionC,
    [Required] string OptionD,
    [Required, RegularExpression("^[ABCD]$")] string CorrectOption,
    [Range(1, 100)] int Marks,
    string Difficulty = "Medium"
);

public record QuestionDto(
    int Id,
    int SubjectId,
    string SubjectName,
    string Text,
    string OptionA,
    string OptionB,
    string OptionC,
    string OptionD,
    string CorrectOption,
    int Marks,
    string Difficulty,
    DateTime CreatedAtUtc
);

public record ExamRequest(
    [Required, MaxLength(200)] string Title,
    [MaxLength(1000)] string Description,
    [Required] int SubjectId,
    [Range(1, 600)] int DurationMinutes,
    [Required] DateTime StartTimeUtc,
    [Required] DateTime EndTimeUtc,
    [Range(0, 10000)] int PassingMarks
);

public record AssignQuestionsRequest([Required] List<int> QuestionIds);
public record AssignStudentsRequest([Required] List<int> StudentIds);

public record ExamSummaryDto(
    int Id,
    string Title,
    string Description,
    int SubjectId,
    string SubjectName,
    int DurationMinutes,
    DateTime StartTimeUtc,
    DateTime EndTimeUtc,
    int TotalMarks,
    int PassingMarks,
    bool IsPublished,
    bool ResultsPublished,
    int QuestionCount,
    int AssignedStudentCount,
    int AttemptCount,
    int CreatedById
);

public record ExamDetailDto(
    int Id,
    string Title,
    string Description,
    int SubjectId,
    string SubjectName,
    int DurationMinutes,
    DateTime StartTimeUtc,
    DateTime EndTimeUtc,
    int TotalMarks,
    int PassingMarks,
    bool IsPublished,
    bool ResultsPublished,
    List<QuestionDto> Questions,
    List<UserDto> AssignedStudents
);

public record StudentExamDto(
    int Id,
    string Title,
    string Description,
    string SubjectName,
    int DurationMinutes,
    DateTime StartTimeUtc,
    DateTime EndTimeUtc,
    int TotalMarks,
    int PassingMarks,
    bool ResultsPublished,
    int QuestionCount,
    string? AttemptStatus,
    int? AttemptId,
    int? Score,
    double? Percentage,
    bool? IsPassed
);

public record ExamQuestionForStudentDto(
    int QuestionId,
    int OrderIndex,
    string Text,
    string OptionA,
    string OptionB,
    string OptionC,
    string OptionD,
    int Marks,
    string? SelectedOption
);

public record StartAttemptResponse(
    int AttemptId,
    int ExamId,
    string ExamTitle,
    DateTime StartedAtUtc,
    DateTime DeadlineUtc,
    DateTime ServerNowUtc,
    string Status,
    int TabSwitchCount,
    List<ExamQuestionForStudentDto> Questions
);

public record SaveAnswerRequest(
    [Required] int QuestionId,
    [RegularExpression("^[ABCD]$")] string? SelectedOption
);

public record LogActivityRequest(
    [Required, MaxLength(50)] string EventType,
    [MaxLength(300)] string Details
);

public record CameraStatusRequest(
    [Required, MaxLength(30)] string CameraStatus,
    bool CameraConsentGiven
);

public record ProctoringReviewRequest(
    [Required, MaxLength(30)] string ReviewStatus,
    [MaxLength(500)] string Notes
);

public record AttemptResultQuestionDto(
    int QuestionId,
    string Text,
    string OptionA,
    string OptionB,
    string OptionC,
    string OptionD,
    string CorrectOption,
    string? SelectedOption,
    int Marks,
    bool IsCorrect
);

public record AttemptResultDto(
    int AttemptId,
    int ExamId,
    string ExamTitle,
    string StudentName,
    string StudentEmail,
    string Status,
    string SubmissionReason,
    DateTime StartedAtUtc,
    DateTime? SubmittedAtUtc,
    int Score,
    int TotalMarks,
    int PassingMarks,
    double Percentage,
    bool IsPassed,
    bool ResultsPublished,
    int TabSwitchCount,
    List<AttemptResultQuestionDto>? Questions
);

public record ActivityLogDto(int Id, string EventType, string Details, string Severity, DateTime TimestampUtc);

public record ExamAttemptMonitorDto(
    int AttemptId,
    int StudentId,
    string StudentName,
    string StudentEmail,
    string Status,
    DateTime StartedAtUtc,
    DateTime DeadlineUtc,
    DateTime? SubmittedAtUtc,
    int Score,
    int TotalMarks,
    double Percentage,
    bool IsPassed,
    int TabSwitchCount,
    int ActivityCount,
    bool CameraConsentGiven,
    string CameraStatus,
    int ProctoringWarningCount,
    string ProctoringReviewStatus,
    string ProctoringReviewNotes,
    string SubmissionReason
);
