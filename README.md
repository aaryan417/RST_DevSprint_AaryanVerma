# ExamSphere

**ExamSphere** is a full-stack Online Examination & Automated Evaluation Platform built for **RST DevSprint**. It addresses the need for secure, scheduled, auto-evaluated online assessments with role-based dashboards (**Admin**, **Examiner**, **Student**), instant answer autosave with offline recovery, server-side deadline enforcement, tab-switch limit auto-submission, and privacy-preserving browser camera & object proctoring.

> **Hybrid Local + Docker Workflow:** PostgreSQL 17 runs in Docker (`docker compose up -d`) with automatic schema & reviewer data initialization, while the **ASP.NET Core backend** and **React + Vite frontend** run locally without requiring Docker containers.

---

## Problem Statement

Conducting online assessments reliably requires more than displaying multiple-choice questions in a browser: institutions and examiners need strict role separation, server-enforced exam windows and deadlines (resistant to client clock tampering or closed browsers), resilient answer autosave across network drops, automated evaluation with controlled result release, and privacy-respecting proctoring telemetry.

**Project Objectives:**
- Enforce server-side exam scheduling, deadline calculation, and idempotent auto-finalization.
- Protect answer keys and restrict endpoints by role (`Admin`, `Examiner`, `Student`) and exam ownership.
- Provide instant answer autosave with offline recovery and automatic submission after >5 tab switches.
- Run face and prohibited-object detection locally in the student's browser without recording or uploading video/images.

---

## Documentation

- [API Documentation](docs/API-DOCUMENTATION.md) — All 37 REST endpoints, roles, payloads, and JWT examples
- [ER Diagram](docs/ER-DIAGRAM.md) — PostgreSQL schema, 9 tables, foreign keys, and indexes
- [Architecture](docs/ARCHITECTURE.md) — System design, RBAC, exam lifecycle, and camera/object proctoring flows
- [How to Run](docs/HOW-TO-RUN.md) — Complete Windows PowerShell setup and troubleshooting guide
- Environment Examples: [Root `.env.example`](.env.example) | [Backend Env Example](docs/backend-env-example.env) | [Frontend Env Example](docs/frontend-env-example.env) | [`backend/.env.example`](backend/.env.example) | [`frontend/.env.example`](frontend/.env.example)

---

## Features

- **Authentication & Role-Based Access Control (RBAC)**:
  - JWT Bearer authentication with BCrypt password hashing.
  - Three roles (`Admin`, `Examiner`, `Student`) enforced on both ASP.NET Core controllers and React Router routes.
- **User, Subject & Question Bank Management**:
  - Admin user management (`GET/POST/PUT/DELETE /api/auth/users`).
  - Subject CRUD with unique subject codes and in-use deletion protection.
  - 4-option MCQ bank (`A`–`D`) with marks, difficulty, and subject filtering; answer keys are never exposed to student exam endpoints.
- **Exam Builder, Scheduling & Assignments**:
  - Configure duration (`DurationMinutes`), UTC availability window (`StartTimeUtc` – `EndTimeUtc`), and `PassingMarks`.
  - Assign questions (auto-calculates `TotalMarks`), assign students, publish/unpublish exams, and publish/hide results.
- **Student Examination Interface**:
  - Server-synchronized countdown timer (`DeadlineUtc = min(attemptStart + DurationMinutes, EndTimeUtc)`).
  - Question navigation (`Previous`/`Next`), Question Palette, and **Mark for Review** persistence.
  - Instant answer autosave (`PUT /api/attempts/{attemptId}/answer`) with an offline retry queue (`localStorage` + `online` listener) and page-refresh recovery.
  - Full-screen mode requested on **Start Exam** click, with `FullscreenExit` logging and graceful exit on submission.
- **Server-Side Automatic Finalization & Tab-Switch Enforcement**:
  - Background hosted service (`ExamAutoFinalizeHostedService`, 15s interval) + synchronous deadline checks finalize expired `InProgress` attempts idempotently (`AutoSubmitted`).
  - Allows up to **5 tab switches** with warnings; on the **6th tab switch**, automatically submits and evaluates the attempt (`SubmissionReason = TabSwitchLimitExceeded`).
- **Privacy-Preserving Camera & Object Proctoring**:
  - Pre-exam camera verification (`/exam/:examId/verify`) with explicit privacy consent, local `getUserMedia()` preview, and MediaPipe Face Detection (verifying 1 face before starting).
  - During-exam local MediaPipe Face Detection (`NoFaceDetected`, `MultipleFacesDetected`, `CameraDisconnected`, `LookingAway`) and Object Detection (`PhoneDetected`, `BookDetected`, `LaptopDetected` with bounding-box overlay and consecutive-frame/cooldown filtering).
  - **Privacy:** All inference runs locally in the student's browser; **no video or images are recorded, stored, or streamed**.
  - Examiner **Proctoring** tab and **Monitor & Results** modal for reviewing camera status, warning counts, event logs, and manual review decisions (`Pending` / `Cleared` / `Flagged`).

---

## Technology Stack

- **Frontend (Local):** React 19, Vite 8, React Router 7, Tailwind CSS v4, Lucide Icons, MediaPipe Tasks Vision, ESLint, Vitest + React Testing Library
- **Backend (Local):** ASP.NET Core Web API (.NET 11), Entity Framework Core 11, Npgsql PostgreSQL provider, JWT Bearer, BCrypt.Net-Next, Swashbuckle (Swagger), xUnit
- **Database (Docker):** PostgreSQL 17 (`postgres:17-alpine` on `localhost:5432`)

---

## Architecture Overview

```mermaid
flowchart LR
    Browser["React + Vite SPA (localhost:5173)"] -->|"/api/* (Vite Proxy)"| API["ASP.NET Core Web API (localhost:5000)"]
    API -->|"EF Core + Npgsql"| PG["PostgreSQL 17 in Docker (localhost:5432 / examsphere)"]
    BG["ExamAutoFinalizeHostedService (15s)"] -->|"Finalize expired attempts"| PG
```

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

### Database Schema Summary

*(Full column types, constraints, and unique indexes are documented in [docs/ER-DIAGRAM.md](docs/ER-DIAGRAM.md).)*

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `Users` | Stores Admin, Examiner, and Student accounts | `Id`, `FullName`, `Email` (unique), `PasswordHash`, `Role` |
| `Subjects` | Academic subjects for organizing questions and exams | `Id`, `Name`, `Code` (unique), `CreatedById` |
| `Questions` | 4-option MCQs with marks, difficulty, and answer key | `Id`, `SubjectId`, `Text`, `OptionA`–`OptionD`, `CorrectOption`, `Marks` |
| `Exams` | Scheduled exam definitions and publishing flags | `Id`, `Title`, `SubjectId`, `DurationMinutes`, `StartTimeUtc`, `EndTimeUtc`, `IsPublished`, `ResultsPublished` |
| `ExamQuestions` | Ordered many-to-many mapping between exams and questions | `Id`, `ExamId`, `QuestionId`, `OrderIndex` |
| `ExamAssignments` | Assigns students to exams | `Id`, `ExamId`, `StudentId`, `AssignedAtUtc` |
| `ExamAttempts` | Tracks student exam sessions, scores, and proctoring status | `Id`, `ExamId`, `StudentId`, `DeadlineUtc`, `Status`, `SubmissionReason`, `Score`, `TabSwitchCount`, `CameraStatus`, `ProctoringWarningCount`, `ProctoringReviewStatus` |
| `AttemptAnswers` | Persists autosaved student answers per question | `Id`, `AttemptId`, `QuestionId`, `SelectedOption`, `UpdatedAtUtc` |
| `ActivityLogs` | Records timestamped browser/camera proctoring events | `Id`, `AttemptId`, `EventType`, `Details`, `Severity`, `TimestampUtc` |

---

## Project Folder Structure

```text
RST_DevSprint_AaryanVerma/
├── backend/
│   ├── Controllers/
│   │   ├── AttemptsController.cs       # Exam start/resume, autosave, activity, camera status, submit, monitor, review
│   │   ├── AuthController.cs           # Login, register, me, Admin user management
│   │   ├── ExamsController.cs          # Exam CRUD, question/student assignment, publishing
│   │   ├── QuestionsController.cs      # Question bank CRUD
│   │   ├── StatsController.cs          # Admin & Examiner dashboard statistics
│   │   └── SubjectsController.cs       # Subject CRUD
│   ├── Data/
│   │   ├── AppDbContext.cs             # EF Core DbContext & unique indexes
│   │   ├── DbSeeder.cs                 # Optional Admin bootstrap (for empty DBs without reviewer init)
│   │   └── upgrade-camera-proctoring.sql
│   ├── DTOs/Dtos.cs                    # Request & response records with validation
│   ├── Middleware/
│   │   └── ExceptionHandlingMiddleware.cs
│   ├── Models/Entities.cs              # Domain entities & role/status constants
│   ├── Properties/launchSettings.json  # Local HTTP profile (http://localhost:5000)
│   ├── Services/
│   │   ├── ExamAutoFinalizeHostedService.cs
│   │   ├── ExamEvaluationService.cs
│   │   ├── JwtService.cs
│   │   └── StartupConfigHelper.cs
│   ├── appsettings.json                # Non-secret defaults (no DB password)
│   ├── ExamSphere.Api.csproj           # UserSecretsId configured
│   └── Program.cs
├── backend.Tests/
│   ├── CameraProctoringTests.cs        # Proctoring events, >5 tab-switch auto-submit & auth tests
│   ├── RenderConfigTests.cs            # Connection string & JWT validation tests
│   └── ScheduledExamWorkflowTests.cs   # Scheduling, deadline & auto-finalization tests
├── database/
│   └── init/
│       └── 01-examsphere.sql           # Auto-run schema + sanitized reviewer data on empty Docker volume
├── frontend/
│   ├── src/
│   │   ├── api/client.js               # Fetch wrapper (/api proxy or VITE_API_URL)
│   │   ├── components/                 # Navbar, ProtectedRoute, StatCard
│   │   ├── context/AuthContext.jsx     # JWT session & role state
│   │   ├── pages/                      # LoginPage, StaffDashboard, StudentDashboard, CameraVerificationPage, ExamTakingPage, ResultPage
│   │   ├── utils/                      # cameraProctoring.js, examStatus.js + unit tests
│   │   └── App.jsx                     # Role-guarded routes (/admin, /examiner, /student, /exam/:examId/verify, /exam/:examId, /results/:attemptId)
│   ├── eslint.config.js
│   ├── package.json
│   └── vite.config.js                  # Port 5173 + /api -> http://localhost:5000 proxy
├── .env.example                        # Docker PostgreSQL environment template
├── docker-compose.yml                  # PostgreSQL 17 service + persistent volume + init SQL
├── setup-reviewer.ps1                  # Starts Docker Postgres & configures backend User Secrets from .env
└── README.md
```

---

## Reviewer Setup (Hybrid Docker Workflow)

Cloning the GitHub repository downloads the source code only. Docker Compose starts **PostgreSQL 17** and automatically initializes the `examsphere` schema and sanitized reviewer data on the first run of an empty Docker volume, while the backend and frontend run locally.

### Prerequisites

- **Git**
- **Docker Desktop** (running)
- **.NET SDK 11.0** (`dotnet --version`)
- **Node.js 22+ & npm** (`node -v`, `npm -v`)

### Step 1: Clone the Repository

```powershell
git clone https://github.com/aaryan417/RST_DevSprint_AaryanVerma.git
cd RST_DevSprint_AaryanVerma
```

### Step 2: Copy `.env.example` to `.env`

```powershell
Copy-Item .env.example .env


```

`.env.example` comes preconfigured with consistent local reviewer defaults (`POSTGRES_DB=examsphere`, `POSTGRES_USER=postgres`, `POSTGRES_PASSWORD=Aaryan@123`). You can keep these defaults or edit `.env` with your preferred local password.

> **Important:** `.env` is excluded by `.gitignore` and must never be committed to Git. Because ASP.NET Core does **not** automatically load `.env` files, Step 3 reads your `.env` and saves the matching connection string into backend `.NET User Secrets` automatically.

### Step 3: Start PostgreSQL & Configure Backend Automatically

```powershell
docker compose up -d
docker compose ps
.\setup-reviewer.ps1
```

`setup-reviewer.ps1` verifies Docker Desktop is running, starts `examsphere-postgres` via `docker compose up -d`, waits until it is `(healthy)`, and writes `ConnectionStrings:DefaultConnection` into `backend` `.NET User Secrets` from your `.env` without printing your password.

- **Automatic Initialization:** On first startup of an empty `examsphere_pgdata` volume, PostgreSQL runs [`database/init/01-examsphere.sql`](database/init/01-examsphere.sql) to create all 9 tables and insert sanitized reviewer sample data.
- **Persistence:** Subsequent restarts reuse `examsphere_pgdata` and preserve all data; `01-examsphere.sql` does not re-run on an existing volume.
- **Data Safety:** Never run `docker compose down -v` if you want to keep your database data (`-v` deletes volumes).

### Step 4: Run the Backend Locally

```powershell
cd backend
dotnet restore
dotnet run --urls http://localhost:5000
```

### Step 5: Install & Run the Frontend Locally

Open a second PowerShell terminal:

```powershell
cd RST_DevSprint_AaryanVerma\frontend
npm install
npm run dev
```

`frontend/vite.config.js` runs on port `5173` and proxies `/api/*` requests directly to `http://localhost:5000`, so no `frontend/.env` file is needed.

---

## Application URLs & Ports

- **Frontend (React + Vite):** `http://localhost:5173`
- **Backend API Base:** `http://localhost:5000/api`
- **Swagger UI:** `http://localhost:5000/swagger`
- **Health Check:** `http://localhost:5000/health`
- **PostgreSQL (Docker):** `localhost:5432` (Database: `examsphere`)

---

## Demo Login Credentials

| Role | Email / Login ID | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@examsphere.local` | `Admin@123` |
| **Examiner** | `examiner@examsphere.local` | `Examiner@123` |
| **Student** | `aaryanverma751@gmail.com` | `Aaryan@123` |

---



## API Overview & Swagger

Interactive Swagger documentation is available at `http://localhost:5000/swagger` when the backend is running.

- **Auth:** `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `GET /api/auth/students`, `GET/POST/PUT/DELETE /api/auth/users` (`Admin`)
- **Subjects:** `GET /api/subjects`, `POST/PUT/DELETE /api/subjects` (`Admin, Examiner`)
- **Questions:** `GET/POST/PUT/DELETE /api/questions` (`Admin, Examiner`)
- **Exams:** `GET/POST/PUT/DELETE /api/exams`, `PUT /api/exams/{id}/questions`, `PUT /api/exams/{id}/students`, `POST /api/exams/{id}/publish`, `POST /api/exams/{id}/publish-results`
- **Attempts & Proctoring:** `GET /api/attempts/my-exams`, `POST /api/attempts/start/{examId}`, `PUT /api/attempts/{attemptId}/answer`, `PUT /api/attempts/{attemptId}/camera-status`, `POST /api/attempts/{attemptId}/activity`, `POST /api/attempts/{attemptId}/submit`, `GET /api/attempts/{attemptId}/result`, `GET /api/attempts/exam/{examId}/monitor`, `GET /api/attempts/{attemptId}/activities`, `PUT /api/attempts/{attemptId}/proctoring-review`
- **Stats & Health:** `GET /api/stats` (`Admin, Examiner`), `GET /health`

#### Authentication & Request/Response Examples

Protected endpoints require `Authorization: Bearer <token>` obtained from `POST /api/auth/login` or `POST /api/auth/register`. *(See [docs/API-DOCUMENTATION.md](docs/API-DOCUMENTATION.md) for all 37 endpoints.)*

**Login Request (`POST /api/auth/login`):**
```json
{ "email": "reviewer-student@example.com", "password": "ReviewerStudent@123" }
```

**Login Response (`200 OK`):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": { "id": 3, "fullName": "Reviewer Student", "email": "reviewer-student@example.com", "role": "Student" }
}
```

**Autosave Answer (`PUT /api/attempts/{attemptId}/answer`, `Student`):**
```json
{ "questionId": 1, "selectedOption": "B" }
```
Response (`200 OK`): `{ "savedAtUtc": "2026-12-15T10:05:00Z" }`

---

## Backup & Persistence

- **Create a backup** of the Docker PostgreSQL database (replace `YOUR_USER` / `YOUR_DB` if changed in `.env`):
  ```powershell
  docker exec examsphere-postgres pg_dump -U postgres -Fc -d examsphere > examsphere_backup.dump
  ```
- Keep reviewer sample data separate from personal/production data. Never commit `.env`, database dumps (`*.dump`), or real user passwords to Git.

---

## Testing & Verification Commands

### Backend Build & xUnit Tests

```powershell
cd RST_DevSprint_AaryanVerma\backend
dotnet build

cd ..\backend.Tests
dotnet test
```

### Frontend Lint, Unit Tests & Production Build

```powershell
cd RST_DevSprint_AaryanVerma\frontend
npm run lint
npm test
npm run build
```

---

## Troubleshooting

- **Port `5432` already in use when running `docker compose up -d`:**
  If a local Windows PostgreSQL service is listening on `5432`, stop it first:
  ```powershell
  Stop-Service postgresql-x64-18
  ```
- **Docker daemon not running:**
  Start **Docker Desktop** and wait until it is ready before running `docker compose up -d`.
- **`28P01: password authentication failed for user "postgres"`:**
  The password in your backend User Secrets does not match `POSTGRES_PASSWORD` in `.env`. Re-run `.\setup-reviewer.ps1` from the repository root to sync User Secrets with `.env`.
- **`Unable to copy file ... ExamSphere.Api.exe ... being used by another process`:**
  Stop any running `ExamSphere.Api` process (`Ctrl+C` or `Get-Process ExamSphere.Api | Stop-Process -Force`) before rebuilding or running `dotnet test`.

---

## Future Improvements

- Optional TURN/WebRTC live proctoring stream with explicit student opt-in.
- Code-splitting large frontend bundles (MediaPipe Tasks Vision) via dynamic `import()`.
- Automated CI workflow (GitHub Actions) running `dotnet test`, `npm run lint`, `npm test`, and `npm run build` on pull requests.

---

## Screenshots

### 1. Login Page
![Login Page](docs/screenshots/login.jpg)

### 2. Admin Dashboard — Overview & Analytics
![Admin Overview](docs/screenshots/admin-overview.png)

### 3. Admin Dashboard — User & Role Management
![Admin User Management](docs/screenshots/admin-users.jpg)

### 4. Exam Builder & Management
![Exam Management](docs/screenshots/exam-management.jpg)

### 5. Live Proctoring Monitor & Activity Logs
![Proctoring Monitor and Activity Logs](docs/screenshots/proctoring-monitor.jpg)

### 6. Student Dashboard — My Examinations
![Student Dashboard](docs/screenshots/student-dashboard.jpg)

### 7. Pre-Exam Camera Verification & Privacy Consent
![Camera Verification](docs/screenshots/camera-verification.jpg)

### 8. Live Exam Taking Interface with Camera Monitor
![Exam Taking with Camera Proctoring](docs/screenshots/exam-taking-proctoring.png)
