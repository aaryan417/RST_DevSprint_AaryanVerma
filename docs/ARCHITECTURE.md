# ExamSphere System Architecture

## 1. High-Level Architecture

ExamSphere uses a **three-tier architecture** running in a Hybrid Docker local setup:
- **Presentation Tier (`frontend/`):** React 19 + Vite 8 + Tailwind CSS SPA served on `http://localhost:5173`. In local development, Vite proxies `/api/*` requests to `http://localhost:5000`.
- **Application Tier (`backend/`):** ASP.NET Core Web API (.NET 11) running on `http://localhost:5000` with JWT Bearer authentication, EF Core 11, Swagger, and a background hosted service (`ExamAutoFinalizeHostedService`).
- **Data Tier (`docker-compose.yml`):** PostgreSQL 17 (`postgres:17-alpine`) running inside Docker on `localhost:5432` with persistent volume `examsphere_pgdata`.

```mermaid
flowchart LR
    Client["React + Vite SPA (localhost:5173)"] -->|"/api/* (Vite Proxy)"| API["ASP.NET Core Web API (localhost:5000)"]
    Client -->|"Local Inference (No Upload)"| MediaPipe["MediaPipe Face & Object Detection (WASM)"]
    API -->|"EF Core + Npgsql"| DB["PostgreSQL 17 Docker Container (localhost:5432)"]
    Worker["ExamAutoFinalizeHostedService (15s)"] -->|"ExamEvaluationService"| DB
```

---

## 2. Authentication & Role-Based Access Control (RBAC)

- **Passwords:** Hashed with `BCrypt.Net-Next` (`BCrypt.HashPassword` / `BCrypt.Verify`).
- **JWT Tokens:** Issued by `JwtService` with `NameIdentifier`, `Email`, `Name`, and `Role` claims, signed with HMAC-SHA256.
- **Route & API Enforcement:**
  - Frontend [`ProtectedRoute.jsx`](../frontend/src/components/ProtectedRoute.jsx) guards `/admin`, `/examiner`, `/student`, `/exam/:examId/verify`, `/exam/:examId`, and `/results/:attemptId`.
  - Backend controllers enforce `[Authorize(Roles = ...)]`, student attempt ownership (`attempt.StudentId == CurrentUserId`), and examiner exam ownership (`exam.CreatedById == CurrentUserId`).

---

## 3. Exam Lifecycle & Automatic Evaluation Workflow

```mermaid
sequenceDiagram
    participant S as Student Browser
    participant API as AttemptsController
    participant Eval as ExamEvaluationService
    participant DB as PostgreSQL

    S->>API: POST /api/attempts/start/{examId}
    API->>DB: Verify assignment, IsPublished, StartTimeUtc <= now < EndTimeUtc
    API-->>S: StartAttemptResponse (DeadlineUtc, ServerNowUtc, Questions without CorrectOption)

    loop Answer Selection
        S->>API: PUT /api/attempts/{id}/answer
        API->>DB: Check InProgress & DeadlineUtc > now, upsert AttemptAnswer
    end

    alt Manual Submit OR 6th TabSwitch OR Deadline Expired
        API->>Eval: FinalizeAttemptAsync(id, isAutoSubmitted, reason)
        Eval->>DB: Score answers against Question.CorrectOption, set Status & SubmissionReason
    end
```

- **Server-Side Authority:** `DeadlineUtc = min(attemptStart + DurationMinutes, exam.EndTimeUtc)` is calculated on the backend. Both `ExamAutoFinalizeHostedService` (every 15s) and synchronous API checks (`GetMyExams`, `StartOrResume`, `SaveAnswer`, `LogActivity`, `UpdateCameraStatus`, `GetResult`, `MonitorExam`) enforce deadlines idempotently.
- **Offline Autosave Recovery:** [`ExamTakingPage.jsx`](../frontend/src/pages/ExamTakingPage.jsx) queues failed `PUT /answer` requests in `localStorage` and flushes them automatically on `window` `online` events or a 5s retry loop.

---

## 4. Camera Proctoring & Activity Monitoring Workflow

1. **Consent & Pre-Exam Check ([`CameraVerificationPage.jsx`](../frontend/src/pages/CameraVerificationPage.jsx)):**
   - Displays privacy disclosure and requires explicit consent before calling `navigator.mediaDevices.getUserMedia()`.
   - Runs MediaPipe `FaceDetector` locally to confirm **exactly 1 face** before enabling **Start Exam**.
2. **During-Exam Local Inference ([`ExamTakingPage.jsx`](../frontend/src/pages/ExamTakingPage.jsx)):**
   - Runs MediaPipe `FaceDetector` (`NoFaceDetected`, `MultipleFacesDetected`, `LookingAway`) and `ObjectDetector` (`PhoneDetected`, `BookDetected`, `LaptopDetected` with bounding-box `<canvas>` overlay) every `1.5s`.
   - Uses consecutive-frame streaks and 15–20s cooldowns to minimize false positives. **No video or images are uploaded or stored.**
   - Tracks browser events (`TabSwitch`, `WindowBlur`, `WindowFocus`, `FullscreenExit`, `CopyAttempt`, `PasteAttempt`, `ContextMenu`). On the **6th `TabSwitch`**, the backend auto-submits the attempt (`TabSwitchLimitExceeded`).
3. **Examiner Review ([`StaffDashboard.jsx`](../frontend/src/pages/StaffDashboard.jsx)):**
   - Displays camera status, warning counts, chronological `ActivityLogs` with `Severity`, and manual review decisions (`Pending` / `Cleared` / `Flagged` + notes).

---

## 5. Key Design Decisions

- **No EF Core `Migrations/` Folder:** Schema is initialized via [`database/init/01-examsphere.sql`](../database/init/01-examsphere.sql) in Docker and `EnsureCreatedAsync()` + `EnsureProctoringColumnsAsync()` in `Program.cs` so existing data is never overwritten.
- **Centralized Error Handling:** `ExceptionHandlingMiddleware` catches unhandled exceptions and returns structured JSON.
- **Production Safety (`StartupConfigHelper`):** Rejects missing or placeholder `Jwt:Key` in Production, supports Render `DATABASE_URL` URIs, and disables auto-seeding in Production unless `ENABLE_AUTO_SEED=true`.
