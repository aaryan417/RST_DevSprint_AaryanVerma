# ExamSphere — Optional Docker Setup

> **Note:** Docker is **optional**. The primary development workflow runs natively on Windows using PostgreSQL 18, `.NET 11`, and `npm run dev` — see [README.md](README.md) for local setup instructions.

Run the full stack (PostgreSQL + ASP.NET Core Web API + React/Nginx) in containers if desired.

## Prerequisites
- **Docker Desktop** running on Windows (WSL 2 backend recommended).
- Optional: copy `.env.example` to `.env` to customize credentials.

## Quick Start (8GB RAM Sequential Build)

To avoid downloading and building all images simultaneously on an 8GB RAM laptop:

```powershell
cd "C:\Users\verma\OneDrive\Desktop\exam spare"
$env:COMPOSE_PARALLEL_LIMIT = "1"
docker compose up --build
```

- **Frontend**: http://localhost:3000
- **Backend Swagger**: http://localhost:5000/swagger
- **Backend Health**: http://localhost:5000/health
- **PostgreSQL (Docker)**: `localhost:5433` (mapped from container `5432` to avoid conflicting with any local PostgreSQL 18 on `5432`)

## Architecture & Optimizations (8GB RAM Windows)
- **Memory Limits**: `postgres` (`256m`), `backend` (`512m` with `DOTNET_GCHeapHardLimit=0x18000000` / 384MB), `frontend` (`128m`) — total ~896MB.
- **API Proxy**: `frontend/nginx.conf` proxies `/api/*` directly to `http://backend:8080/api/*` over the Docker network and serves `index.html` for React Router routes.
- **Persistence**: PostgreSQL data is stored in the named volume `examsphere_pgdata`. `DbSeeder` only seeds if the `Users` table is empty, so existing data is preserved across restarts.
- **Stop containers**: `docker compose down` (keeps `examsphere_pgdata` intact).
- **Reset database volume**: `docker compose down -v` (deletes `examsphere_pgdata`).
