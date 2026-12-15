# How to Run ExamSphere (Windows PowerShell)

ExamSphere uses a **Hybrid Docker Setup**: PostgreSQL 17 runs in Docker (`docker-compose.yml`), while the ASP.NET Core backend and React + Vite frontend run locally.

---

## 1. Prerequisites

- **Git**
- **Docker Desktop** for Windows (running)
- **.NET SDK 11.0** (`dotnet --version`)
- **Node.js 22+ & npm** (`node -v`, `npm -v`)

---

## 2. Clone & Configure Environment

```powershell
git clone https://github.com/aaryan417/RST_DevSprint_AaryanVerma.git
cd RST_DevSprint_AaryanVerma

Copy-Item .env.example .env
```

- Root [`.env.example`](../.env.example) defines `POSTGRES_DB=examsphere`, `POSTGRES_USER=postgres`, and `POSTGRES_PASSWORD=Aaryan@123`.
- You can customize `.env` if needed; `.env` is ignored by `.gitignore`.
- **Note:** ASP.NET Core does **not** automatically load `.env` files. Step 3 configures `.NET User Secrets` from your `.env` automatically. See [backend-env-example.env](backend-env-example.env) and [frontend-env-example.env](frontend-env-example.env) for all supported keys.

---

## 3. Start PostgreSQL & Configure Backend

Run the automated setup script from the repository root:

```powershell
docker compose up -d
docker compose ps
.\setup-reviewer.ps1
```

This script:
1. Verifies Docker Desktop is running.
2. Reads `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` from `.env`.
3. Starts `examsphere-postgres` (`docker compose up -d`) and waits for `(healthy)` status.
4. Saves `ConnectionStrings:DefaultConnection` into `backend` `.NET User Secrets` without printing the password.

### Fresh Initialization vs. Existing Database
- **Fresh empty volume:** PostgreSQL executes [`database/init/01-examsphere.sql`](../database/init/01-examsphere.sql) once, creating all 9 tables and sanitized reviewer data.
- **Existing volume:** Subsequent `docker compose up -d` restarts reuse `examsphere_pgdata` and preserve all existing data. Never run `docker compose down -v` as a routine troubleshooting step.

---

## 4. Start Backend API

```powershell
cd backend
dotnet restore
dotnet run --urls http://localhost:5000
```

---

## 5. Start Frontend

Open a second PowerShell terminal:

```powershell
cd RST_DevSprint_AaryanVerma\frontend
npm install
npm run dev
```

---

## 6. Application URLs & Demo Credentials

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:5000`
- **Swagger UI:** `http://localhost:5000/swagger`
- **Health Check:** `http://localhost:5000/health`

See the **Demo Login Credentials** and **Verified Reviewer Credentials** tables in [README.md](../README.md).

---

## 7. Troubleshooting

- **PostgreSQL authentication failure (`28P01`):**
  The password in `.NET User Secrets` does not match `.env`. Re-run `.\setup-reviewer.ps1` from the repository root.
- **Port `5432` already in use:**
  Stop any local Windows PostgreSQL service before starting Docker PostgreSQL:
  ```powershell
  Stop-Service postgresql-x64-18
  ```
- **Backend connection refused (`ECONNREFUSED` in Vite):**
  Ensure the backend is running on `http://localhost:5000` (matching `frontend/vite.config.js` proxy).
- **Missing environment variables / `.env` not found:**
  Ensure you ran `Copy-Item .env.example .env` before `.\setup-reviewer.ps1`.
- **JWT configuration errors in Production:**
  `StartupConfigHelper.ValidateJwtKey` requires `Jwt__Key` to be 32+ characters and not the dev placeholder when `ASPNETCORE_ENVIRONMENT=Production`.
- **Docker container health issues:**
  Ensure Docker Desktop is running and inspect logs with `docker compose logs postgres`.
- **`ExamSphere.Api.exe` file locked during build/test:**
  Stop any running `ExamSphere.Api` process (`Ctrl+C` or `Get-Process ExamSphere.Api | Stop-Process -Force`).
