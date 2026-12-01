using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using Microsoft.AspNetCore.Mvc.Filters;

namespace AppStore.Api.Filters;

public class HoneypotGuardFilter : IAsyncActionFilter
{
    private readonly ISecurityService _security;
    private readonly IRequestContextService _ctx;

    public HoneypotGuardFilter(ISecurityService security, IRequestContextService ctx)
    {
        _security = security;
        _ctx = ctx;
    }

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        foreach (var arg in context.ActionArguments.Values)
        {
            if (arg is IHoneypotRequest trap && !string.IsNullOrWhiteSpace(trap.HpWebsite))
            {
                var ip = _ctx.GetIpAddress();
                var path = context.HttpContext.Request.Path.Value ?? "/";
                var targetEmail = ExtractEmail(arg);

                await _security.RecordHoneypotHitAsync(ip, path, targetEmail, trap.HpWebsite, context.HttpContext.RequestAborted);
                throw new BotBlockedException(
                    "Automated form submission detected and blocked.",
                    new { botDetected = true, botChallengeRequired = false, eventType = "HoneypotTriggered" });
            }
        }

        await next();
    }

    private static string? ExtractEmail(object arg) => arg switch
    {
        LoginRequest l => l.Email,
        RegisterRequest r => r.Email,
        AdminLoginRequest a => a.Email,
        CreateSupportTicketRequest s => s.Email,
        SubmitCoffeeDonationRequest c => c.DonorEmail,
        _ => null
    };
}
