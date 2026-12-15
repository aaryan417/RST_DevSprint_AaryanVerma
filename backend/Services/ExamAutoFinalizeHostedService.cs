namespace ExamSphere.Api.Services;

public class ExamAutoFinalizeHostedService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<ExamAutoFinalizeHostedService> _logger;

    public ExamAutoFinalizeHostedService(
        IServiceScopeFactory scopeFactory,
        ILogger<ExamAutoFinalizeHostedService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var evaluator = scope.ServiceProvider.GetRequiredService<ExamEvaluationService>();
                var finalized = await evaluator.FinalizeExpiredAttemptsAsync(stoppingToken);
                if (finalized > 0)
                {
                    _logger.LogInformation("Auto-finalized {Count} expired exam attempt(s).", finalized);
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in ExamAutoFinalizeHostedService.");
            }

            await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);
        }
    }
}
