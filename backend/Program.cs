using System.Text;
using ExamSphere.Api.Data;
using ExamSphere.Api.Middleware;
using ExamSphere.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

var renderPort = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(renderPort))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{renderPort}");
}

builder.Services.AddControllers();

var connectionString = StartupConfigHelper.BuildPostgresConnectionString(
    builder.Configuration,
    Environment.GetEnvironmentVariable("DATABASE_URL"),
    Environment.GetEnvironmentVariable("PGPASSWORD"));
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString));

builder.Services.AddScoped<JwtService>();
builder.Services.AddScoped<ExamEvaluationService>();
builder.Services.AddHostedService<ExamAutoFinalizeHostedService>();

var jwtKey = StartupConfigHelper.ValidateJwtKey(
    builder.Configuration["Jwt:Key"],
    builder.Environment.IsDevelopment());
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "ExamSphere";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "ExamSphereClients";

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };
    });

builder.Services.AddAuthorization();

var corsOriginsEnv = Environment.GetEnvironmentVariable("CORS_ORIGINS")
    ?? builder.Configuration["Cors:Origins"]
    ?? string.Empty;

var originList = corsOriginsEnv
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    .ToList();

if (builder.Environment.IsDevelopment())
{
    originList.Add("http://localhost:5173");
    originList.Add("http://127.0.0.1:5173");
}

var allowedOrigins = originList
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod());
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

app.UseMiddleware<ExceptionHandlingMiddleware>();

app.UseSwagger();
app.UseSwaggerUI();

app.UseCors("Frontend");

app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { status = "healthy" }));
app.MapControllers();

// Database initialization: only auto-create/seed in Development or when ENABLE_AUTO_SEED=true
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
    var autoSeed = string.Equals(
        Environment.GetEnvironmentVariable("ENABLE_AUTO_SEED"),
        "true",
        StringComparison.OrdinalIgnoreCase);

    try
    {
        if (app.Environment.IsDevelopment() || autoSeed)
        {
            await db.Database.EnsureCreatedAsync();
            await EnsureProctoringColumnsAsync(db);
            await DbSeeder.SeedAsync(db, app.Configuration);
        }
        else
        {
            var canConnect = await db.Database.CanConnectAsync();
            if (!canConnect)
            {
                logger.LogCritical("Unable to connect to PostgreSQL database in Production.");
            }
            else
            {
                await EnsureProctoringColumnsAsync(db);
            }
        }
    }
    catch (PostgresException ex) when (ex.SqlState == "28P01")
    {
        logger.LogCritical("PostgreSQL authentication failed (28P01). Check User Secrets, ConnectionStrings__DefaultConnection, or DATABASE_URL.");
        throw;
    }
}

app.Run();

static async Task EnsureProctoringColumnsAsync(AppDbContext db)
{
    if (!db.Database.IsRelational()) return;

    const string sql = """
        ALTER TABLE "ExamAttempts"
            ADD COLUMN IF NOT EXISTS "CameraConsentGiven" boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS "CameraStatus" character varying(30) NOT NULL DEFAULT 'NotStarted',
            ADD COLUMN IF NOT EXISTS "ProctoringWarningCount" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "ProctoringReviewStatus" character varying(30) NOT NULL DEFAULT 'Pending',
            ADD COLUMN IF NOT EXISTS "ProctoringReviewNotes" character varying(500) NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS "SubmissionReason" character varying(60) NOT NULL DEFAULT '';
        ALTER TABLE "ActivityLogs"
            ADD COLUMN IF NOT EXISTS "Severity" character varying(20) NOT NULL DEFAULT 'Info';
        """;

    await db.Database.ExecuteSqlRawAsync(sql);
}
