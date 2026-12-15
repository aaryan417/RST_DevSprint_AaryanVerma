using ExamSphere.Api.Services;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace ExamSphere.Tests;

public class RenderConfigTests
{
    [Fact]
    public void BuildPostgresConnectionString_ParsesRenderInternalUrlWithoutPort()
    {
        var config = new ConfigurationBuilder().Build();
        var internalUrl = "postgresql://examsphere_user:s3cr3tPass@dpg-abc123-a/examsphere_db";

        var connStr = StartupConfigHelper.BuildPostgresConnectionString(config, internalUrl, null);
        var parsed = new NpgsqlConnectionStringBuilder(connStr);

        Assert.Equal("dpg-abc123-a", parsed.Host);
        Assert.Equal(5432, parsed.Port);
        Assert.Equal("examsphere_db", parsed.Database);
        Assert.Equal("examsphere_user", parsed.Username);
        Assert.Equal("s3cr3tPass", parsed.Password);
    }

    [Fact]
    public void BuildPostgresConnectionString_ParsesUrlWithPortAndEncodedChars()
    {
        var config = new ConfigurationBuilder().Build();
        var url = "postgres://user:p%40ss%2Fword@dpg-xyz-a.oregon-postgres.render.com:5433/examsphere";

        var connStr = StartupConfigHelper.BuildPostgresConnectionString(config, url, null);
        var parsed = new NpgsqlConnectionStringBuilder(connStr);

        Assert.Equal("dpg-xyz-a.oregon-postgres.render.com", parsed.Host);
        Assert.Equal(5433, parsed.Port);
        Assert.Equal("examsphere", parsed.Database);
        Assert.Equal("user", parsed.Username);
        Assert.Equal("p@ss/word", parsed.Password);
    }

    [Fact]
    public void ValidateJwtKey_ThrowsInProduction_WhenMissingOrDevPlaceholder()
    {
        Assert.Throws<InvalidOperationException>(() =>
            StartupConfigHelper.ValidateJwtKey(null, isDevelopment: false));

        Assert.Throws<InvalidOperationException>(() =>
            StartupConfigHelper.ValidateJwtKey(StartupConfigHelper.DevPlaceholderJwtKey, isDevelopment: false));

        Assert.Throws<InvalidOperationException>(() =>
            StartupConfigHelper.ValidateJwtKey("short-key", isDevelopment: false));
    }

    [Fact]
    public void ValidateJwtKey_AllowsDevPlaceholderInDevelopment_AndStrongKeyInProduction()
    {
        var devKey = StartupConfigHelper.ValidateJwtKey(
            StartupConfigHelper.DevPlaceholderJwtKey,
            isDevelopment: true);
        Assert.Equal(StartupConfigHelper.DevPlaceholderJwtKey, devKey);

        var prodKey = "Prod_Strong_Random_JWT_Secret_Key_2026_XYZ!";
        Assert.Equal(prodKey, StartupConfigHelper.ValidateJwtKey(prodKey, isDevelopment: false));
    }
}
