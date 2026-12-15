# Interactive PostgreSQL Setup for ExamSphere
# Prompts securely for your PostgreSQL password, verifies connectivity,
# creates the 'examsphere' database if missing, and stores the connection
# string in .NET User Secrets + current session environment variable.

$ErrorActionPreference = "Stop"

$pgHost = "localhost"
$pgPort = "5432"
$pgUser = "postgres"
$dbName = "examsphere"

$psqlPath = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
if (-not (Test-Path $psqlPath)) {
    $cmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($cmd) {
        $psqlPath = $cmd.Source
    } else {
        Write-Error "psql.exe was not found. Ensure PostgreSQL 18 is installed."
        exit 1
    }
}

$securePwd = Read-Host -AsSecureString "Enter PostgreSQL password for user '$pgUser'"
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePwd)
try {
    $plainPwd = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

if ([string]::IsNullOrWhiteSpace($plainPwd)) {
    Write-Error "Password cannot be empty."
    exit 1
}

$previousPgPwd = $env:PGPASSWORD
$env:PGPASSWORD = $plainPwd

try {
    Write-Host "Testing PostgreSQL connection at ${pgHost}:${pgPort}..." -ForegroundColor Cyan
    & $psqlPath -h $pgHost -p $pgPort -U $pgUser -d postgres -tAc "SELECT 1;" | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to connect to PostgreSQL. Verify the password and that PostgreSQL is running."
        exit 1
    }
    Write-Host "PostgreSQL authentication succeeded." -ForegroundColor Green

    $existsRaw = & $psqlPath -h $pgHost -p $pgPort -U $pgUser -d postgres -tAc "SELECT COUNT(*) FROM pg_database WHERE datname = '$dbName';" 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to check whether database '$dbName' exists."
        exit 1
    }
    $exists = if ($null -eq $existsRaw) { "" } else { ($existsRaw | Out-String).Trim() }
    if ($exists -eq "1") {
        Write-Host "Database '$dbName' already exists (preserving existing data)." -ForegroundColor Yellow
    } elseif ($exists -eq "0" -or $exists -eq "") {
        Write-Host "Creating database '$dbName'..." -ForegroundColor Cyan
        & $psqlPath -h $pgHost -p $pgPort -U $pgUser -d postgres -c "CREATE DATABASE $dbName;" | Out-Null
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Failed to create database '$dbName'."
            exit 1
        }
        Write-Host "Database '$dbName' created." -ForegroundColor Green
    } else {
        Write-Error "Unexpected response while checking database '$dbName': $exists"
        exit 1
    }

    $connStr = "Host=$pgHost;Port=$pgPort;Database=$dbName;Username=$pgUser;Password=$plainPwd"

    Push-Location (Join-Path $PSScriptRoot "backend")
    try {
        dotnet user-secrets set "ConnectionStrings:DefaultConnection" $connStr | Out-Null
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Failed to save connection string to .NET User Secrets."
            exit 1
        }
        Write-Host "Saved connection string to .NET User Secrets (not tracked by Git)." -ForegroundColor Green
    } finally {
        Pop-Location
    }

    $env:ConnectionStrings__DefaultConnection = $connStr
    Write-Host "Set ConnectionStrings__DefaultConnection for the current PowerShell session." -ForegroundColor Green
    Write-Host ""
    Write-Host "Next step: start the backend API:" -ForegroundColor Cyan
    Write-Host "  cd backend; dotnet run --urls http://localhost:5000"
} finally {
    $env:PGPASSWORD = $previousPgPwd
    Remove-Variable plainPwd -ErrorAction SilentlyContinue
}
