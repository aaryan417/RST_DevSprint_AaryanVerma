# ExamSphere — RST DevSprint

Online Examination & Automated Evaluation Platform built with **ASP.NET Core Web API**, **PostgreSQL + Entity Framework Core**, **JWT Authentication**, **Swagger**, **React + Vite**, and **Tailwind CSS**.

---

## Architecture Overview

- **Frontend (`frontend/`)**: React 19 + Vite + Tailwind CSS SPA with role-protected routes (`/admin`, `/examiner`, `/student`, `/exam/:examId`, `/results/:attemptId`), Vite `/api` proxy, and ESLint verification.
- **Backend (`backend/`)**: ASP.NET Core Web API with EF Core + Npgsql, JWT Bearer authentication, BCrypt password hashing, centralized exception middleware, Swagger/OpenAPI, and a background hosted service (`ExamAutoFinalizeHostedService`) that finalizes expired attempts every 15 seconds.

### Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Subject : creates
    User ||--o{ Question : authors
    User ||--o{ Exam : creates
    User ||--o{ ExamAssignment : assigned_to
    User ||--o{ ExamAttempt : takes
    Subject ||--o{ Question : categorizes
    Subject ||--o{ Exam : covers
    Exam ||--o{ ExamQuestion : contains
    Question ||--o{ ExamQuestion : included_in
    Exam ||--o{ ExamAssignment : has
    Exam ||--o{ ExamAttempt : receives
    ExamAttempt ||--o{ AttemptAnswer : stores
    Question ||--o{ AttemptAnswer : answered_in
    ExamAttempt ||--o{ ActivityLog : records
```

---

## Core Features

1. **Authentication & RBAC**: JWT login/registration, BCrypt password hashing, and `Admin`, `Examiner`, `Student` authorization policies.
2. **User, Subject & Question Bank Management**: Admin user management (`GET/POST/PUT/DELETE /api/auth/users`), Subject CRUD, and 4-option MCQ bank with answer keys hidden from student endpoints.
3. **Exam Creation, Scheduling & Assignment**: Configure duration, UTC start/end windows, passing marks, assign questions & students, publish exams, and publish results.
4. **Student Examination Interface**: Server-synced countdown timer, question palette, instant answer autosave (`PUT /api/attempts/{id}/answer`), page-refresh resume, manual submit, and automatic server-side deadline finalization.
5. **Automated Evaluation & Results**: Server-side MCQ scoring, percentage & pass/fail calculation, and gated result release (`ResultsPublished`).
6. **Best-Effort Browser Activity Monitoring**: Logs `TabSwitch`, `WindowBlur`, `WindowFocus`, `FullscreenExit`, `CopyAttempt`, `PasteAttempt`, and `ContextMenu` events to `/api/attempts/{id}/activity` for examiner/admin review. *(Note: Browser-level monitoring is best-effort telemetry and does not guarantee prevention of external cheating.)*

---

## Environment & Database Configuration

Configure `backend/appsettings.json` (or set environment variables `ConnectionStrings__DefaultConnection` and `Jwt__Key` before running):

```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Host=localhost;Port=5432;Database=examsphere;Username=postgres;Password=YOUR_PASSWORD"
  },
  "Jwt": {
    "Key": "YOUR_32_PLUS_CHAR_SECRET_KEY",
    "Issuer": "ExamSphere",
    "Audience": "ExamSphereClients",
    "ExpiryMinutes": 480
  }
}
```

Create the PostgreSQL database:

```powershell
psql -U postgres -h localhost -c "CREATE DATABASE examsphere;"
```

*(On startup, `Program.cs` runs `db.Database.EnsureCreatedAsync()` and `DbSeeder.SeedAsync(db)` automatically.)*

---

## Running Locally

### 1. Backend API + Swagger

```powershell
cd backend
dotnet run --urls http://localhost:5000
```

Swagger UI is available at `http://localhost:5000/swagger`.

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## Default Seeded Accounts

Seeded automatically on first startup by `DbSeeder.SeedAsync` (requires PostgreSQL connection):

| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `admin@examsphere.local` | `Admin@123` |
| Examiner | `examiner@examsphere.local` | `Examiner@123` |
| Student | `student@examsphere.local` | `Student@123` |

---

## API Usage Examples (PowerShell)

```powershell
# 1. Login and capture JWT
$login = Invoke-RestMethod -Uri "http://localhost:5000/api/auth/login" -Method Post -ContentType "application/json" -Body '{"email":"student@examsphere.local","password":"Student@123"}'
$headers = @{ Authorization = "Bearer $($login.token)" }

# 2. List assigned exams
Invoke-RestMethod -Uri "http://localhost:5000/api/attempts/my-exams" -Headers $headers

# 3. Start or resume exam #1
$attempt = Invoke-RestMethod -Uri "http://localhost:5000/api/attempts/start/1" -Method Post -Headers $headers

# 4. Autosave an answer
Invoke-RestMethod -Uri "http://localhost:5000/api/attempts/$($attempt.attemptId)/answer" -Method Put -Headers $headers -ContentType "application/json" -Body '{"questionId":1,"selectedOption":"B"}'

# 5. Submit attempt
Invoke-RestMethod -Uri "http://localhost:5000/api/attempts/$($attempt.attemptId)/submit" -Method Post -Headers $headers
```
