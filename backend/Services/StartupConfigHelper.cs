using Npgsql;

namespace ExamSphere.Api.Services;

public static class StartupConfigHelper
{
    public const string DevPlaceholderJwtKey = "ExamSphere_SuperSecret_DevSprint_Key_2026_ChangeInProd!";

    public static string ValidateJwtKey(string? jwtKey, bool isDevelopment)
    {
        if (string.IsNullOrWhiteSpace(jwtKey))
            throw new InvalidOperationException("Jwt:Key is missing.");

        if (!isDevelopment &&
            (jwtKey == DevPlaceholderJwtKey || jwtKey.Length < 32))
        {
            throw new InvalidOperationException(
                "Jwt:Key must be configured to a strong secret (32+ characters) in Production.");
        }

        return jwtKey;
    }

    public static string BuildPostgresConnectionString(
        IConfiguration config,
        string? databaseUrl,
        string? pgPassword)
    {
        var raw = !string.IsNullOrWhiteSpace(databaseUrl)
            ? databaseUrl
            : config.GetConnectionString("DefaultConnection")
              ?? "Host=localhost;Port=5432;Database=examsphere;Username=postgres";

        if (raw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
            raw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            var uri = new Uri(raw);
            var userInfo = uri.UserInfo.Split(':', 2);
            var npgsqlBuilder = new NpgsqlConnectionStringBuilder
            {
                Host = uri.Host,
                Port = uri.Port > 0 ? uri.Port : 5432,
                Database = uri.AbsolutePath.TrimStart('/'),
                Username = Uri.UnescapeDataString(userInfo[0]),
                Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
                SslMode = SslMode.Prefer
            };
            return npgsqlBuilder.ConnectionString;
        }

        if (!raw.Contains("Password=", StringComparison.OrdinalIgnoreCase) &&
            !string.IsNullOrEmpty(pgPassword))
        {
            raw = $"{raw.TrimEnd(';')};Password={pgPassword}";
        }

        return raw;
    }
}
