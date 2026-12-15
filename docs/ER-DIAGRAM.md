# ExamSphere Database ER Diagram & Schema

> **Initialization Strategy Note:** ExamSphere does **not** use an EF Core `Migrations/` folder. Schema creation is handled by [`database/init/01-examsphere.sql`](../database/init/01-examsphere.sql) on first Docker PostgreSQL initialization, and by `EnsureCreatedAsync()` + `EnsureProctoringColumnsAsync()` in [`backend/Program.cs`](../backend/Program.cs).

## Entity Relationship Diagram

```mermaid
erDiagram
    Users ||--o{ Subjects : "CreatedById"
    Users ||--o{ Questions : "CreatedById"
    Users ||--o{ Exams : "CreatedById"
    Users ||--o{ ExamAssignments : "StudentId"
    Users ||--o{ ExamAttempts : "StudentId"
    Subjects ||--o{ Questions : "SubjectId"
    Subjects ||--o{ Exams : "SubjectId"
    Exams ||--o{ ExamQuestions : "ExamId"
    Questions ||--o{ ExamQuestions : "QuestionId"
    Exams ||--o{ ExamAssignments : "ExamId"
    Exams ||--o{ ExamAttempts : "ExamId"
    ExamAttempts ||--o{ AttemptAnswers : "AttemptId"
    Questions ||--o{ AttemptAnswers : "QuestionId"
    ExamAttempts ||--o{ ActivityLogs : "AttemptId"

    Users {
        int Id PK
        varchar(120) FullName
        varchar(180) Email UK
        text PasswordHash
        varchar(30) Role
        timestamptz CreatedAtUtc
    }

    Subjects {
        int Id PK
        varchar(120) Name
        varchar(30) Code UK
        varchar(500) Description
        int CreatedById FK
        timestamptz CreatedAtUtc
    }

    Questions {
        int Id PK
        int SubjectId FK
        text Text
        text OptionA
        text OptionB
        text OptionC
        text OptionD
        varchar(1) CorrectOption
        int Marks
        varchar(20) Difficulty
        int CreatedById FK
        timestamptz CreatedAtUtc
    }

    Exams {
        int Id PK
        varchar(200) Title
        varchar(1000) Description
        int SubjectId FK
        int DurationMinutes
        timestamptz StartTimeUtc
        timestamptz EndTimeUtc
        int TotalMarks
        int PassingMarks
        boolean IsPublished
        boolean ResultsPublished
        int CreatedById FK
        timestamptz CreatedAtUtc
    }

    ExamQuestions {
        int Id PK
        int ExamId FK
        int QuestionId FK
        int OrderIndex
    }

    ExamAssignments {
        int Id PK
        int ExamId FK
        int StudentId FK
        timestamptz AssignedAtUtc
    }

    ExamAttempts {
        int Id PK
        int ExamId FK
        int StudentId FK
        timestamptz StartedAtUtc
        timestamptz DeadlineUtc
        timestamptz SubmittedAtUtc
        varchar(30) Status
        varchar(60) SubmissionReason
        int Score
        int TotalMarks
        double Percentage
        boolean IsPassed
        int TabSwitchCount
        boolean CameraConsentGiven
        varchar(30) CameraStatus
        int ProctoringWarningCount
        varchar(30) ProctoringReviewStatus
        varchar(500) ProctoringReviewNotes
    }

    AttemptAnswers {
        int Id PK
        int AttemptId FK
        int QuestionId FK
        varchar(1) SelectedOption
        timestamptz UpdatedAtUtc
    }

    ActivityLogs {
        int Id PK
        int AttemptId FK
        varchar(50) EventType
        varchar(300) Details
        varchar(20) Severity
        timestamptz TimestampUtc
    }
```

---

## Tables, Constraints & Indexes

| Table | Primary Key | Foreign Keys | Unique Indexes | Nullable Columns |
| :--- | :--- | :--- | :--- | :--- |
| **`Users`** | `Id` (identity) | — | `IX_Users_Email` (`Email`) | None |
| **`Subjects`** | `Id` (identity) | `CreatedById -> Users.Id` | `IX_Subjects_Code` (`Code`) | `CreatedBy` nav only |
| **`Questions`** | `Id` (identity) | `SubjectId -> Subjects.Id`, `CreatedById -> Users.Id` | — | None |
| **`Exams`** | `Id` (identity) | `SubjectId -> Subjects.Id`, `CreatedById -> Users.Id` | — | None |
| **`ExamQuestions`** | `Id` (identity) | `ExamId -> Exams.Id`, `QuestionId -> Questions.Id` | `(ExamId, QuestionId)` | None |
| **`ExamAssignments`** | `Id` (identity) | `ExamId -> Exams.Id`, `StudentId -> Users.Id` | `(ExamId, StudentId)` | None |
| **`ExamAttempts`** | `Id` (identity) | `ExamId -> Exams.Id`, `StudentId -> Users.Id` | `(ExamId, StudentId)` | `SubmittedAtUtc` |
| **`AttemptAnswers`** | `Id` (identity) | `AttemptId -> ExamAttempts.Id`, `QuestionId -> Questions.Id` | `(AttemptId, QuestionId)` | `SelectedOption` |
| **`ActivityLogs`** | `Id` (identity) | `AttemptId -> ExamAttempts.Id` | — | None |
