using System.Text.Json;
using AppStore.Application.Common;
using AppStore.Application.Interfaces;

namespace AppStore.Api.Middleware;

public class BotDetectionMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<BotDetectionMiddleware> _logger;

    public BotDetectionMiddleware(RequestDelegate next, ILogger<BotDetectionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context, ISecurityService security, IRequestContextService ctx)
    {
        var input = new BotInspectionInput(
            IpAddress: ctx.GetIpAddress(),
            UserAgent: ctx.GetUserAgent(),
            Method: context.Request.Method,
            Path: context.Request.Path.Value ?? "/",
            QueryString: context.Request.QueryString.Value ?? string.Empty,
            UserId: ctx.GetCurrentUserId(),
            IsAuthenticatedAdmin: ctx.IsAdmin(),
            HumanPassToken: context.Request.Headers["X-Human-Pass"].FirstOrDefault(),
            HoneypotHeaderValue: context.Request.Headers["X-Bot-Trap"].FirstOrDefault(),
            ClientSignalsHeader: context.Request.Headers["X-Client-Signals"].FirstOrDefault());

        var decision = await security.InspectIncomingRequestAsync(input, context.RequestAborted);
        if (!decision.IsBlocked)
        {
            await _next(context);
            return;
        }

        _logger.LogWarning("Bot/Threat detected ({EventType}, Risk {Risk}) on {Path} from {Ip}",
            decision.EventType, decision.RiskScore, input.Path, input.IpAddress);

        if (context.Response.HasStarted) return;

        context.Response.StatusCode = decision.HttpStatusCode;
        context.Response.ContentType = "application/json";

        var payload = ApiResponse<object>.Fail(
            decision.Message,
            new[] { decision.EventType },
            new
            {
                botDetected = true,
                botChallengeRequired = decision.RequireChallenge,
                eventType = decision.EventType,
                riskScore = decision.RiskScore,
                challenge = decision.Challenge
            });

        await context.Response.WriteAsync(JsonSerializer.Serialize(payload, new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        }));
    }
}
