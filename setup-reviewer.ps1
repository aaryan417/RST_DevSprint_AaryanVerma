# Reviewer Setup Script for ExamSphere (Hybrid Docker PostgreSQL + Local Backend/Frontend)
# Reads PostgreSQL settings from root .env, starts Docker PostgreSQL, waits for health,
# and configures backend .NET User Secrets without exposing passwords.

$ErrorActionPreference = "Stop"
$rootDir = $PSScriptRoot
$envPath = Join-Path $rootDir ".env"
$backendDir = Join-Path $rootDir "backend"

if (-not (Test-Path $envPath)) {
    Write-Error "Missing '.env' file. Run 'Copy-Item .env.example .env' first, then re-run '.\setup-reviewer.ps1'."
    exit 1
}

if (-not (Test-Path $backendDir)) {
    Write-Error "Backend directory not found at '$backendDir'."
    exit 1
}

# 1. Check Docker Desktop daemon
docker info > $null 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Error "Docker Desktop is not running. Start Docker Desktop, wait until it is ready, and re-run '.\setup-reviewer.ps1'."
    exit 1
}

# 2. Parse .env safely (without printing values)
$envVars = @{}
foreach ($rawLine in Get-Content -Path $envPath) {
    $line = $rawLine.Trim()
    if ([string]::IsNullOrWhiteSpace($line) -or $line.StartsWith("#")) {
        continue
    }
    $eqIndex = $line.IndexOf("=")
    if ($eqIndex -le 0) {
        continue
    }
    $key = $line.Substring(0, $eqIndex).Trim()
    $val = $line.Substring($eqIndex + 1).Trim()
    if (($val.StartsWith('"') -and $val.EndsWith('"')) -or ($val.StartsWith("'") -and $val.EndsWith("'"))) {
        if ($val.Length -ge 2) {
            $val = $val.Substring(1, $val.Length - 2)
        }
    }
    $envVars[$key] = $val
}

$pgDb = $envVars["POSTGRES_DB"]
$pgUser = $envVars["POSTGRES_USER"]
$pgPassword = $envVars["POSTGRES_PASSWORD"]

if ([string]::IsNullOrWhiteSpace($pgDb) -or [string]::IsNullOrWhiteSpace($pgUser) -or [string]::IsNullOrWhiteSpace($pgPassword)) {
    Write-Error "POSTGRES_DB, POSTGRES_USER, and POSTGRES_PASSWORD must all be set in '.env'."
    exit 1
}

# 3. Start PostgreSQL container (preserves existing volumes/data)
Write-Host "Starting PostgreSQL container via Docker Compose..." -ForegroundColor Cyan
Push-Location $rootDir
try {
    docker compose up -d
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to start PostgreSQL container. If port 5432 is in use by a local PostgreSQL service, stop it first."
        exit 1
    }
} finally {
    Pop-Location
}

# 4. Wait for container healthcheck
Write-Host "Waiting for 'examsphere-postgres' to become healthy..." -ForegroundColor Cyan
$healthy = $false
for ($i = 0; $i -lt 45; $i++) {
    $status = (docker inspect -f "{{.State.Health.Status}}" examsphere-postgres 2>$null)
    if ($null -ne $status -and $status.Trim() -eq "healthy") {
        $healthy = $true
        break
    }
    Start-Sleep -Seconds 1
}

if (-not $healthy) {
    Write-Error "PostgreSQL container 'examsphere-postgres' did not become healthy in time. Check 'docker compose logs postgres'."
    exit 1
}
Write-Host "PostgreSQL container is healthy (Database: $pgDb, User: $pgUser)." -ForegroundColor Green

# 5. Configure backend .NET User Secrets without printing the password
$connStr = "Host=localhost;Port=5432;Database=$pgDb;Username=$pgUser;Password=$pgPassword"
Push-Location $backendDir
try {
    dotnet user-secrets set "ConnectionStrings:DefaultConnection" $connStr | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to save ConnectionStrings:DefaultConnection to .NET User Secrets."
        exit 1
    }
    Write-Host "Configured backend .NET User Secrets (ConnectionStrings:DefaultConnection)." -ForegroundColor Green
} finally {
    Pop-Location
    Remove-Variable pgPassword -ErrorAction SilentlyContinue
    Remove-Variable connStr -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Reviewer setup complete! Next steps:" -ForegroundColor Cyan
Write-Host "  cd backend"
Write-Host "  dotnet restore"
Write-Host "  dotnet run --urls http://localhost:5000"
Write-Host ""
Write-Host "In a second terminal:" -ForegroundColor Cyan
Write-Host "  cd frontend"
Write-Host "  npm install"
Write-Host "  npm run dev"
