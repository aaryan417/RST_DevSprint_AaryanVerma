# ExamSphere API Documentation

Base URL (Local): `http://localhost:5000`  
Interactive Swagger UI: `http://localhost:5000/swagger`

## Authentication & Authorization

ExamSphere uses **JWT Bearer** tokens issued by `POST /api/auth/login` or `POST /api/auth/register`.

- **Header:** `Authorization: Bearer <token>`
- **Roles:** `Admin`, `Examiner`, `Student`
- **Common Error Codes:**
  - `400 Bad Request` — Validation or business rule failure (`{ "message": "..." }` or ASP.NET Core ProblemDetails)
  - `401 Unauthorized` — Missing, expired, or invalid JWT token
  - `403 Forbidden` — Authenticated user lacks the required role or exam ownership
  - `404 Not Found` — Resource does not exist
  - `409 Conflict` — Duplicate key (e.g., email/subject code) or attempt already finalized (`{ "message": "...", "autoSubmitted": true }`)
  - `500 Internal Server Error` — Handled by `ExceptionHandlingMiddleware` (`{ "message": "An unexpected server error occurred.", "detail": "..." }`)

### PowerShell Login & Token Usage Example

```powershell
$login = Invoke-RestMethod -Uri "http://localhost:5000/api/auth/login" `
  -Method Post -ContentType "application/json" `
  -Body '{"email":"reviewer-student@example.com","password":"ReviewerStudent@123"}'

$headers = @{ Authorization = "Bearer $($login.token)" }
Invoke-RestMethod -Uri "http://localhost:5000/api/attempts/my-exams" -Headers $headers
```

---

## 1. Health Endpoint

### `GET /health`
- **Auth:** Public (`AllowAnonymous`)
- **Purpose:** Service health check.
- **200 OK:**
```json
{ "status": "healthy" }
```

---

## 2. Authentication & Users (`/api/auth`)

### `POST /api/auth/login`
- **Auth:** Public
- **Request Body:**
```json
{ "email": "reviewer-admin@example.com", "password": "ReviewerAdmin@123" }
```
- **200 OK:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": 1,
    "fullName": "Reviewer Admin",
    "email": "reviewer-admin@example.com",
    "role": "Admin",
    "createdAtUtc": "2026-12-15T10:00:00Z"
  }
}
```
- **401 Unauthorized:** `{ "message": "Invalid email or password." }`

### `POST /api/auth/register`
- **Auth:** Public (always creates a `Student` account)
- **Request Body:**
```json
{ "fullName": "Jane Doe", "email": "jane@example.com", "password": "Password@123" }
```
- **201 Created:** `AuthResponse` (`token` + `user` with `role: "Student"`)
- **409 Conflict:** `{ "message": "Email is already registered." }`

### `GET /api/auth/me`
- **Auth:** Authenticated (any role)
- **200 OK:** `UserDto`

### `GET /api/auth/students`
- **Auth:** `Admin`, `Examiner`
- **200 OK:** Array of `UserDto` where `role == "Student"`.

### `GET /api/auth/users`
- **Auth:** `Admin`
- **200 OK:** Array of all `UserDto` records.

### `POST /api/auth/users`
- **Auth:** `Admin`
- **Request Body:**
```json
{ "fullName": "Dr. Rao", "email": "rao@example.com", "password": "Password@123", "role": "Examiner" }
```
- **201 Created:** `UserDto`
- **400 Bad Request:** `{ "message": "Role must be Admin, Examiner, or Student." }`
- **409 Conflict:** `{ "message": "Email already exists." }`

### `PUT /api/auth/users/{id}`
- **Auth:** `Admin`
- **Request Body:**
```json
{ "fullName": "Dr. Rao", "role": "Admin" }
```
- **200 OK:** Updated `UserDto`
- **400 Bad Request:** Prevents removing own `Admin` role.

### `DELETE /api/auth/users/{id}`
- **Auth:** `Admin`
- **204 No Content** (400 if attempting to delete own account).

---

## 3. Subjects (`/api/subjects`)

### `GET /api/subjects`
- **Auth:** Authenticated (any role)
- **200 OK:** Array of `SubjectDto`:
```json
[
  {
    "id": 1,
    "name": "Computer Science Fundamentals",
    "code": "CS101",
    "description": "Core data structures, algorithms, HTTP, and database fundamentals.",
    "createdById": 2,
    "createdAtUtc": "2026-12-15T10:00:00Z"
  }
]
```

### `POST /api/subjects`
- **Auth:** `Admin`, `Examiner`
- **Request Body:** `{ "name": "Operating Systems", "code": "CS201", "description": "..." }`
- **201 Created:** `SubjectDto` (`409 Conflict` if `code` exists).

### `PUT /api/subjects/{id}`
- **Auth:** `Admin`, `Examiner`
- **Request Body:** `{ "name": "Operating Systems", "code": "CS201", "description": "..." }`
- **200 OK:** `SubjectDto`

### `DELETE /api/subjects/{id}`
- **Auth:** `Admin`, `Examiner`
- **204 No Content** (`400 Bad Request` if subject has questions or exams).

---

## 4. Question Bank (`/api/questions`)

### `GET /api/questions?subjectId={optional}`
- **Auth:** `Admin`, `Examiner` (never accessible to `Student`)
- **200 OK:** Array of `QuestionDto` (includes `correctOption`).

### `POST /api/questions`
- **Auth:** `Admin`, `Examiner`
- **Request Body:**
```json
{
  "subjectId": 1,
  "text": "What is the time complexity of binary search?",
  "optionA": "O(n)",
  "optionB": "O(log n)",
  "optionC": "O(n log n)",
  "optionD": "O(1)",
  "correctOption": "B",
  "marks": 2,
  "difficulty": "Easy"
}
```
- **201 Created:** `QuestionDto`

### `PUT /api/questions/{id}`
- **Auth:** `Admin`, `Examiner`
- **200 OK:** Updated `QuestionDto`

### `DELETE /api/questions/{id}`
- **Auth:** `Admin`, `Examiner`
- **204 No Content** (`400 Bad Request` if assigned to an exam).

---

## 5. Exams (`/api/exams`)

All endpoints require `Admin` or `Examiner`. For `Examiner`, `GetAll` filters to `CreatedById == CurrentUserId`, and single-exam routes enforce `exam.CreatedById == CurrentUserId` (`403 Forbidden` otherwise).

### `GET /api/exams`
- **200 OK:** Array of `ExamSummaryDto`.

### `GET /api/exams/{id}`
- **200 OK:** `ExamDetailDto` (includes `questions` and `assignedStudents`).

### `POST /api/exams`
- **Request Body:**
```json
{
  "title": "CS101 Mid-Term",
  "description": "Covers algorithms and HTTP",
  "subjectId": 1,
  "durationMinutes": 30,
  "startTimeUtc": "2026-12-15T10:00:00Z",
  "endTimeUtc": "2026-12-20T10:00:00Z",
  "passingMarks": 4
}
```
- **201 Created:** `ExamSummaryDto` (`400 Bad Request` if `endTimeUtc <= startTimeUtc`).

### `PUT /api/exams/{id}`
- **204 No Content**

### `PUT /api/exams/{id}/questions`
- **Request Body:** `{ "questionIds": [1, 2, 3, 4, 5] }`
- **200 OK:** `{ "totalMarks": 10, "questionCount": 5 }`

### `PUT /api/exams/{id}/students`
- **Request Body:** `{ "studentIds": [3] }`
- **200 OK:** `{ "assignedCount": 1 }`

### `POST /api/exams/{id}/publish?publish=true`
- **200 OK:** `{ "isPublished": true }` (`400 Bad Request` if 0 questions assigned).

### `POST /api/exams/{id}/publish-results?publish=true`
- **200 OK:** `{ "resultsPublished": true }`

### `DELETE /api/exams/{id}`
- **204 No Content** (`400 Bad Request` if attempts already exist).

---

## 6. Attempts, Proctoring & Results (`/api/attempts`)

### `GET /api/attempts/my-exams`
- **Auth:** `Student`
- **Purpose:** Lists published exams assigned to the student; auto-finalizes any expired `InProgress` attempts. Hides `score`, `percentage`, `isPassed` until `resultsPublished == true`.
- **200 OK:** Array of `StudentExamDto`.

### `POST /api/attempts/start/{examId}`
- **Auth:** `Student` (must be assigned and `exam.IsPublished == true`)
- **Purpose:** Starts a new `InProgress` attempt or resumes an existing one. Enforces `StartTimeUtc <= now < EndTimeUtc` and sets `DeadlineUtc = min(now + DurationMinutes, EndTimeUtc)`. Never returns `correctOption`.
- **200 OK:** `StartAttemptResponse` (`attemptId`, `deadlineUtc`, `serverNowUtc`, `tabSwitchCount`, `questions`).

### `PUT /api/attempts/{attemptId}/answer`
- **Auth:** `Student` (owner)
- **Request Body:** `{ "questionId": 1, "selectedOption": "B" }`
- **200 OK:** `{ "savedAtUtc": "2026-12-15T10:05:00Z" }`
- **409 Conflict:** If already finalized or deadline expired (`autoSubmitted: true`).

### `POST /api/attempts/{attemptId}/activity`
- **Auth:** `Student` (owner)
- **Request Body:**
```json
{ "eventType": "TabSwitch", "details": "Student switched browser tab or minimized window." }
```
- **Supported Event Types:** `TabSwitch`, `WindowBlur`, `WindowFocus`, `FullscreenExit`, `CopyAttempt`, `PasteAttempt`, `ContextMenu`, `NoFaceDetected`, `MultipleFacesDetected`, `CameraDisconnected`, `LookingAway`, `PhoneDetected`, `BookDetected`, `LaptopDetected`.
- **Behavior:** On the **6th `TabSwitch`** (`tabSwitchCount > 5`), automatically finalizes the attempt with `Status = "AutoSubmitted"` and `SubmissionReason = "TabSwitchLimitExceeded"`.
- **200 OK:**
```json
{
  "tabSwitchCount": 1,
  "proctoringWarningCount": 0,
  "autoSubmitted": false,
  "submissionReason": "",
  "status": "InProgress"
}
```

### `PUT /api/attempts/{attemptId}/camera-status`
- **Auth:** `Student` (owner)
- **Request Body:** `{ "cameraStatus": "Ready", "cameraConsentGiven": true }`
- **200 OK:** `{ "cameraStatus": "Ready", "cameraConsentGiven": true }`

### `POST /api/attempts/{attemptId}/submit`
- **Auth:** `Student` (owner)
- **Purpose:** Finalizes attempt (idempotent) and returns `AttemptResultDto`.

### `GET /api/attempts/{attemptId}/result`
- **Auth:** Authenticated (`Student` owner, `Examiner` exam owner, or `Admin`)
- **Purpose:** Returns `AttemptResultDto`. For `Student`, `score`, `percentage`, `isPassed`, and `questions` are withheld until `exam.ResultsPublished == true`.

### `GET /api/attempts/exam/{examId}/monitor`
- **Auth:** `Admin`, or `Examiner` (`exam.CreatedById == CurrentUserId`)
- **200 OK:** Array of `ExamAttemptMonitorDto` (includes `cameraStatus`, `tabSwitchCount`, `proctoringWarningCount`, `proctoringReviewStatus`, `proctoringReviewNotes`, `submissionReason`).

### `PUT /api/attempts/{attemptId}/proctoring-review`
- **Auth:** `Admin`, or `Examiner` (`exam.CreatedById == CurrentUserId`)
- **Request Body:** `{ "reviewStatus": "Flagged", "notes": "Reviewed multiple alerts." }` (`Pending` | `Cleared` | `Flagged`)
- **200 OK:** `{ "proctoringReviewStatus": "Flagged", "proctoringReviewNotes": "Reviewed multiple alerts." }`

### `GET /api/attempts/{attemptId}/activities`
- **Auth:** `Admin`, or `Examiner` (`exam.CreatedById == CurrentUserId`)
- **200 OK:** Array of `ActivityLogDto` (`id`, `eventType`, `details`, `severity`, `timestampUtc`).

---

## 7. Statistics (`/api/stats`)

### `GET /api/stats`
- **Auth:** `Admin`, `Examiner`
- **200 OK:** Returns platform totals (`totalUsers`, `totalStudents`, `totalExaminers`, `totalSubjects`, `totalQuestions`, `totalExams`, `publishedExams`, `totalAttempts`, `completedAttempts`, `passedAttempts`, `avgPercentage`, `flaggedAttempts`) and examiner-scoped totals (`myCreatedExams`, `myAssignedStudents`, `myExamAttempts`, `myCompletedAttempts`).
