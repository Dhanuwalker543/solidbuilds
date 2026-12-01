using System.Text.Json;
using AppStore.Application.Common;
using AppStore.Application.Exceptions;

namespace AppStore.Api.Middleware;

public class GlobalExceptionMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<GlobalExceptionMiddleware> _logger;

    public GlobalExceptionMiddleware(RequestDelegate next, ILogger<GlobalExceptionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (BotBlockedException ex)
        {
            _logger.LogWarning("Bot submission blocked: {Message}", ex.Message);
            await WriteErrorAsync(context, ex.StatusCode, ex.Message, ex.Errors, ex.Payload);
        }
        catch (TooManyRequestsException ex)
        {
            _logger.LogWarning("Rate limit or bot challenge triggered: {Message}", ex.Message);
            await WriteErrorAsync(context, ex.StatusCode, ex.Message, ex.Errors, ex.Payload);
        }
        catch (AppException ex)
        {
            _logger.LogWarning(ex, "Handled domain exception ({StatusCode}): {Message}", ex.StatusCode, ex.Message);
            await WriteErrorAsync(context, ex.StatusCode, ex.Message, ex.Errors);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unhandled server exception: {Message}", ex.Message);
            await WriteErrorAsync(context, StatusCodes.Status500InternalServerError, "An unexpected server error occurred.");
        }
    }

    private static async Task WriteErrorAsync(HttpContext context, int statusCode, string message, IReadOnlyList<string>? errors = null, object? data = null)
    {
        if (context.Response.HasStarted) return;
        context.Response.ContentType = "application/json";
        context.Response.StatusCode = statusCode;
        var payload = ApiResponse<object>.Fail(message, errors, data);
        await context.Response.WriteAsync(JsonSerializer.Serialize(payload, new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        }));
    }
}
