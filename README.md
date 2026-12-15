# ExamSphere

**ExamSphere** is a full-stack Online Examination & Automated Evaluation Platform built for **RST DevSprint**, featuring role-based dashboards (**Admin**, **Examiner**, **Student**), a 4-option MCQ question bank, scheduled timed examinations, instant answer autosave with offline retry, server-side automatic deadline finalization, best-effort browser activity monitoring, and gated result publishing.

> **Primary Workflow:** Local development on Windows (PostgreSQL + .NET Web API + React/Vite). Docker is completely optional and not required to run the project.

---

## Features

- **Authentication & Role-Based Access Control (RBAC)**:
  - JWT Bearer authentication with BCrypt password hashing.
  - Three roles (`Admin`, `Examiner`, `Student`) enforced on both ASP.NET Core controllers and React Router routes.
- **User, Subject & Question Bank Management**:
  - Admin user management (create, list, update roles, delete).
  - Subject CRUD with unique subject codes and deletion protection.
  - 4-option MCQ bank (`A`–`D`) with marks, difficulty, and subject filtering; answer keys are never sent to student endpoints during an exam.
- **Exam Builder, Scheduling & Assignments**:
  - Configure duration (`DurationMinutes`), UTC availability window (`StartTimeUtc` – `EndTimeUtc`), and `PassingMarks`.
  - Assign questions (auto-calculates `TotalMarks`), assign students, publish/unpublish exams, and publish/hide results.
- **Student Examination Interface**:
  - Server-synchronized countdown timer (`DeadlineUtc = min(attemptStart + DurationMinutes, EndTimeUtc)`).
  - Question navigation (`Previous`/`Next`), Question Palette, and **Mark for Review** persistence.
  - Instant answer autosave (`PUT /api/attempts/{attemptId}/answer`) with an offline retry queue (`localStorage` + `online` listener) and page-refresh recovery.
  - Full-screen mode requested on **Start Exam** click, with `FullscreenExit` logging and graceful exit on submission.
- **Server-Side Automatic Finalization & Evaluation**:
  - Background hosted service (`ExamAutoFinalizeHostedService`, 15s interval) + synchronous deadline checks across API endpoints finalize expired `InProgress` attempts idempotently (`AutoSubmitted`).
  - Automatic MCQ scoring, percentage, and pass/fail calculation.
- **Best-Effort Browser & Camera Proctoring**:
  - Pre-exam camera verification (`/exam/:examId/verify`) with explicit privacy consent, local `getUserMedia()` preview, and MediaPipe Face Detection (verifying exactly 1 face before starting).
  - During-exam local face-presence monitoring (`NoFaceDetected`, `MultipleFacesDetected`, `CameraDisconnected`, `LookingAway`) plus browser activity telemetry (`TabSwitch`, `WindowBlur`, `WindowFocus`, `FullscreenExit`, `CopyAttempt`, `PasteAttempt`, `ContextMenu`).
  - **Privacy**: All face detection runs locally in the student's browser; **no video or images are recorded, stored, or streamed**.
  - Examiner **Proctoring** tab for reviewing camera status, warning counts, event history, and manual review status (`Pending` / `Cleared` / `Flagged`).

---

## Technology Stack

- **Frontend**: React 19, Vite 8, React Router 7, Tailwind CSS v4, Lucide Icons, ESLint, Vitest + React Testing Library
- **Backend**: ASP.NET Core Web API (.NET 11), Entity Framework Core 11, Npgsql PostgreSQL provider, JWT Bearer, BCrypt.Net-Next, Swashbuckle (Swagger), xUnit
- **Database**: PostgreSQL 18 (local Windows service on `localhost:5432`)

---

## Architecture Overview

```mermaid
flowchart LR
    Browser["React + Vite SPA (localhost:5173)"] -->|"/api/* (Vite Proxy)"| API["ASP.NET Core Web API (localhost:5000)"]
    API -->|"EF Core + Npgsql"| PG["PostgreSQL 18 (localhost:5432 / examsphere)"]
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

---

## Project Folder Structure

```text
exam spare/
├── backend/
│   ├── Controllers/
│   │   ├── AttemptsController.cs       # Student exam start/resume, autosave, activity, submit, monitor
│   │   ├── AuthController.cs           # Login, register, me, Admin user management
│   │   ├── ExamsController.cs          # Exam CRUD, question/student assignment, publishing
│   │   ├── QuestionsController.cs      # Question bank CRUD
│   │   ├── StatsController.cs          # Admin & Examiner dashboard statistics
│   │   └── SubjectsController.cs       # Subject CRUD
│   ├── Data/
│   │   ├── AppDbContext.cs             # EF Core DbContext & unique indexes
│   │   └── DbSeeder.cs                 # Idempotent initial seed data
│   ├── DTOs/Dtos.cs                    # Request & response records with validation
│   ├── Middleware/
│   │   └── ExceptionHandlingMiddleware.cs
│   ├── Models/Entities.cs              # Domain entities & role/status constants
│   ├── Properties/launchSettings.json  # Local HTTP profile (http://localhost:5000)
│   ├── Services/
│   │   ├── ExamAutoFinalizeHostedService.cs
│   │   ├── ExamEvaluationService.cs
│   │   ├── JwtService.cs
│   │   └── StartupConfigHelper.cs      # Connection string & JWT validation helpers
│   ├── appsettings.json                # Non-secret defaults (no DB password)
│   ├── ExamSphere.Api.csproj
│   └── Program.cs
├── backend.Tests/
│   ├── RenderConfigTests.cs            # Connection string & JWT validation tests
│   └── ScheduledExamWorkflowTests.cs   # Scheduling, deadline & auto-finalization tests
├── frontend/
│   ├── src/
│   │   ├── api/client.js               # Fetch wrapper (/api proxy or VITE_API_URL)
│   │   ├── components/                 # Navbar, ProtectedRoute, StatCard
│   │   ├── context/AuthContext.jsx     # JWT session & role state
│   │   ├── pages/                      # LoginPage, StaffDashboard, StudentDashboard, ExamTakingPage, ResultPage
│   │   ├── utils/examStatus.js         # Status badge helper + unit tests
│   │   └── App.jsx                     # Role-guarded routes (/admin, /examiner, /student)
│   ├── eslint.config.js
│   ├── package.json
│   └── vite.config.js                  # Port 5173 + /api -> http://localhost:5000 proxy
├── setup-db.ps1                        # Interactive PostgreSQL & User Secrets setup script
├── README.md
└── DOCKER_SETUP.md                     # Optional container setup
```

---

## Prerequisites & Local Installation (Windows)

1. **.NET SDK 11.0** (`dotnet --version`)
2. **Node.js 22+ & npm** (`node -v`, `npm -v`)
3. **PostgreSQL 18** installed and running as a Windows service (`postgresql-x64-18` on `localhost:5432`)

---

## Local Setup & Run Instructions (Windows PowerShell)

### Step 1: Configure PostgreSQL & `.NET User Secrets`

Run the interactive setup script from the project root. It prompts securely for your `postgres` password (never printed or committed to Git), creates the `examsphere` database if missing, and saves `ConnectionStrings:DefaultConnection` into `.NET User Secrets`:

```powershell
cd "C:\Users\verma\OneDrive\Desktop\exam spare"
.\setup-db.ps1
```

*(If you prefer manual setup instead of `setup-db.ps1`:)*
```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -c "CREATE DATABASE examsphere;"
cd "C:\Users\verma\OneDrive\Desktop\exam spare\backend"
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5432;Database=examsphere;Username=postgres;Password=YOUR_PASSWORD"
```

### Step 2: Start the Backend API

```powershell
cd "C:\Users\verma\OneDrive\Desktop\exam spare\backend"
dotnet restore
dotnet run --urls http://localhost:5000
```

On startup in `Development` mode, `Program.cs` runs `db.Database.EnsureCreatedAsync()` (creates missing tables without deleting existing data) and `DbSeeder.SeedAsync(db, app.Configuration)` (bootstraps the initial Admin account only if no Admin exists and `ADMIN_EMAIL` / `ADMIN_PASSWORD` or `SeedAdmin` User Secrets are configured).

*(If upgrading an existing PostgreSQL database that already has tables from an earlier run, execute [backend/Data/upgrade-camera-proctoring.sql](backend/Data/upgrade-camera-proctoring.sql) using `psql` to add the proctoring columns non-destructively.)*

### Step 3: Create the First Admin Account Securely

Demo accounts are not seeded automatically. To create your initial Admin account on first startup, set `SeedAdmin:Email` and `SeedAdmin:Password` via `.NET User Secrets` (or `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables) before running the backend:

```powershell
cd "C:\Users\verma\OneDrive\Desktop\exam spare\backend"
dotnet user-secrets set "SeedAdmin:Email" "your-admin@example.com"
dotnet user-secrets set "SeedAdmin:Password" "YourStrongPassword!"
```

Once signed in as Admin at `/admin`, you can create **Examiner** and **Student** accounts from the **Users** tab (students can also self-register on `/login`).

### Step 4: Install & Start the Frontend

Open a second PowerShell terminal:

```powershell
cd "C:\Users\verma\OneDrive\Desktop\exam spare\frontend"
npm install
npm run dev
```

---

## Application URLs & Ports

- **Frontend (React + Vite)**: `http://localhost:5173`
- **Backend API Base**: `http://localhost:5000/api`
- **Swagger UI**: `http://localhost:5000/swagger`
- **Health Check**: `http://localhost:5000/health`
- **PostgreSQL**: `localhost:5432` (Database: `examsphere`)

---

## Environment Variables & Configuration

| Setting | Where Configured Locally | Purpose |
| :--- | :--- | :--- |
| `ConnectionStrings:DefaultConnection` | `.NET User Secrets` (via `setup-db.ps1`) or env var `ConnectionStrings__DefaultConnection` | PostgreSQL connection string (`Host=localhost;Port=5432;Database=examsphere;Username=postgres;Password=...`) |
| `PGPASSWORD` | Optional PowerShell env var | Fallback password if `DefaultConnection` omits `Password=` |
| `Jwt:Key` | `backend/appsettings.json` (dev) or User Secrets / `Jwt__Key` (prod) | Symmetric signing key for JWT Bearer tokens (32+ chars required in Production) |
| `CORS_ORIGINS` | Optional env var | Comma-separated extra allowed CORS origins (`http://localhost:5173` and `http://127.0.0.1:5173` are allowed automatically in Development) |
| `ENABLE_AUTO_SEED` | Optional env var (`true`/`false`) | Forces `EnsureCreatedAsync` + `DbSeeder` outside Development |
| `SeedAdmin:Email` / `ADMIN_EMAIL` | Optional User Secret / env var | Email for initial Admin bootstrap if no Admin user exists |
| `SeedAdmin:Password` / `ADMIN_PASSWORD` | Optional User Secret / env var | Password for initial Admin bootstrap if no Admin user exists |
| `VITE_API_URL` | Optional `frontend/.env` | Overrides `/api` Vite proxy if pointing frontend to a separate backend origin |

---

## API Overview & Swagger

Interactive documentation is available at `http://localhost:5000/swagger` when the backend is running.

- **Auth**: `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `GET /api/auth/students`, `GET/POST/PUT/DELETE /api/auth/users` (`Admin`)
- **Subjects**: `GET /api/subjects`, `POST/PUT/DELETE /api/subjects` (`Admin, Examiner`)
- **Questions**: `GET/POST/PUT/DELETE /api/questions` (`Admin, Examiner`)
- **Exams**: `GET/POST/PUT/DELETE /api/exams`, `PUT /api/exams/{id}/questions`, `PUT /api/exams/{id}/students`, `POST /api/exams/{id}/publish`, `POST /api/exams/{id}/publish-results`
- **Attempts & Monitoring**: `GET /api/attempts/my-exams`, `POST /api/attempts/start/{examId}`, `PUT /api/attempts/{attemptId}/answer`, `POST /api/attempts/{attemptId}/activity`, `POST /api/attempts/{attemptId}/submit`, `GET /api/attempts/{attemptId}/result`, `GET /api/attempts/exam/{examId}/monitor`, `GET /api/attempts/{attemptId}/activities`
- **Stats**: `GET /api/stats` (`Admin, Examiner`)

---

## Testing & Verification Commands

### Backend Build & xUnit Tests

```powershell
cd "C:\Users\verma\OneDrive\Desktop\exam spare\backend"
dotnet build

cd "C:\Users\verma\OneDrive\Desktop\exam spare\backend.Tests"
dotnet test
```

### Frontend Lint, Unit Tests & Production Build

```powershell
cd "C:\Users\verma\OneDrive\Desktop\exam spare\frontend"
npm run lint
npm test
npm run build
```

---

## Troubleshooting

- **`28P01: password authentication failed for user "postgres"`**:
  Run `.\setup-db.ps1` from the project root to store your actual PostgreSQL password in `.NET User Secrets`.
- **`Unable to copy file ... ExamSphere.Api.exe ... being used by another process`**:
  An earlier backend instance is still running. Stop it (`Ctrl+C` or `Get-Process ExamSphere.Api | Stop-Process -Force`) before rebuilding or running `dotnet test`.
- **Frontend `/api` requests fail with `ECONNREFUSED`**:
  Ensure the backend is running on `http://localhost:5000` (matching `frontend/vite.config.js`).
- **Docker is not required**:
  You can ignore `Dockerfile`, `docker-compose.yml`, and `DOCKER_SETUP.md` when developing locally on Windows.

---

# Clone, Install and Run Locally (For Team Members / Evaluators)

ExamSphere uses a **Reviewer-Friendly Hybrid Docker Setup**:
- **PostgreSQL** runs inside Docker (`docker compose up -d`) and automatically initializes the schema and sanitized reviewer data from [`database/init/01-examsphere.sql`](database/init/01-examsphere.sql) on first startup.
- **Backend** runs locally using ASP.NET Core (`dotnet run --urls http://localhost:5000`).
- **Frontend** runs locally using React + Vite (`npm run dev` on `http://localhost:5173`).

> **Important:** Cloning the GitHub repository downloads the source code only. Docker Compose starts PostgreSQL and automatically initializes the `examsphere` database and sanitized reviewer data on the first run of an empty Docker volume.

## 1. Prerequisites

- **Git**
- **Docker Desktop** (running)
- **.NET SDK 11.0** (`dotnet --version`)
- **Node.js 22+ & npm** (`node -v`, `npm -v`)

## 2. Clone Repository

```powershell
git clone https://github.com/aaryan417/RST_DevSprint_AaryanVerma.git
cd RST_DevSprint_AaryanVerma
```

## 3. Copy `.env.example` to `.env`

```powershell
Copy-Item .env.example .env
```

Edit `.env` to set your preferred local PostgreSQL password (`POSTGRES_PASSWORD`). `.env` is ignored by `.gitignore` and must never be committed to Git.

## 4. Start PostgreSQL Using Docker Compose

```powershell
docker compose up -d
```

Verify PostgreSQL is healthy:

```powershell
docker compose ps
```

Wait until `examsphere-postgres` shows `(healthy)`.

> **How Automatic Initialization Works:**
> The official `postgres:17-alpine` image executes `database/init/01-examsphere.sql` **only once** when the `examsphere_pgdata` volume is empty.
> - Subsequent restarts (`docker compose stop` / `docker compose up -d`) reuse `examsphere_pgdata` and preserve all data.
> - Editing `01-examsphere.sql` does **not** rerun against an existing volume.
> - **Never run `docker compose down -v`** if you want to preserve database data (the `-v` flag deletes volumes).

## 5. Run Backend Locally

> **Note:** ASP.NET Core does **not** automatically load `.env` files. Pass your PostgreSQL connection string via PowerShell `$env:ConnectionStrings__DefaultConnection` (matching `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` in `.env`) or `.NET User Secrets`:

```powershell
$env:ConnectionStrings__DefaultConnection = "Host=localhost;Port=5432;Database=examsphere;Username=postgres;Password=examsphere_local_pwd"
cd backend
dotnet restore
dotnet run --urls http://localhost:5000
```

## 6. Run Frontend Locally

Open a second PowerShell terminal:

```powershell
cd RST_DevSprint_AaryanVerma\frontend
npm install
npm run dev
```

`frontend/vite.config.js` proxies `/api/*` directly to `http://localhost:5000`, so no `frontend/.env` file is needed locally.

## 7. Application URLs

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:5000`
- **Swagger UI:** `http://localhost:5000/swagger`
- **Health Check:** `http://localhost:5000/health`

## 8. Sanitized Reviewer Login Credentials

Seeded automatically into PostgreSQL on first Docker volume initialization by [`database/init/01-examsphere.sql`](database/init/01-examsphere.sql) (sample evaluation data only — no real user records):

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `reviewer-admin@example.com` | `ReviewerAdmin@123` |
| **Examiner** | `reviewer-examiner@example.com` | `ReviewerExaminer@123` |
| **Student** | `reviewer-student@example.com` | `ReviewerStudent@123` |

## 9. Backup & Fresh Setup Rules

- **Create a backup** without affecting your running database:
  ```powershell
  docker exec examsphere-postgres pg_dump -U postgres -Fc -d examsphere > examsphere_backup.dump
  ```
- **Troubleshooting:**
  - **Port `5432` already in use:** If you have a local Windows PostgreSQL service running on `5432`, stop it before running `docker compose up -d`:
    ```powershell
    Stop-Service postgresql-x64-18
    ```
  - **Docker daemon not running:** Start **Docker Desktop** and wait for it to finish initializing before running `docker compose up -d`.
  - **`28P01: password authentication failed for user "postgres"`:** Ensure the password in `$env:ConnectionStrings__DefaultConnection` matches `POSTGRES_PASSWORD` in `.env` (or reset your local Secret/env var).
