using System.Text.Json;
using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppStore.Api.Controllers;

[ApiController]
[Route("api/telegram")]
public class TelegramController : ControllerBase
{
    private readonly ITelegramBotService _telegram;
    private readonly IRequestContextService _ctx;

    public TelegramController(ITelegramBotService telegram, IRequestContextService ctx)
    {
        _telegram = telegram;
        _ctx = ctx;
    }

    [HttpGet("config")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramConfigDto>>> GetConfig(CancellationToken ct)
    {
        var cfg = await _telegram.GetConfigAsync(ResolvePublicBaseUrl(), ct);
        return Ok(ApiResponse<TelegramConfigDto>.Ok(cfg));
    }

    [HttpPut("config")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramConfigDto>>> UpdateConfig(
        [FromBody] UpdateTelegramConfigRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var cfg = await _telegram.UpdateConfigAsync(request, ResolvePublicBaseUrl(), adminId, ct);
        return Ok(ApiResponse<TelegramConfigDto>.Ok(cfg, "Telegram bot settings saved."));
    }

    [HttpPost("verify")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramBotTestResultDto>>> VerifyBot(
        [FromBody] VerifyTelegramBotRequest? request, CancellationToken ct)
    {
        var res = await _telegram.VerifyBotTokenAsync(request?.BotToken, ResolvePublicBaseUrl(), ct);
        return Ok(ApiResponse<TelegramBotTestResultDto>.Ok(res, res.Message));
    }

    [HttpPost("webhook/register")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramWebhookStatusResultDto>>> RegisterWebhook(CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var res = await _telegram.RegisterWebhookAsync(ResolvePublicBaseUrl(), adminId, ct);
        return Ok(ApiResponse<TelegramWebhookStatusResultDto>.Ok(res, res.Message));
    }

    [HttpGet("webhook/status")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramWebhookStatusResultDto>>> GetWebhookStatus(CancellationToken ct)
    {
        var res = await _telegram.GetWebhookStatusAsync(ResolvePublicBaseUrl(), ct);
        return Ok(ApiResponse<TelegramWebhookStatusResultDto>.Ok(res, res.Message));
    }

    [HttpPost("sync")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramSyncResultDto>>> SyncUpdates(CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var res = await _telegram.SyncFromTelegramAsync(adminId, ct);
        return Ok(ApiResponse<TelegramSyncResultDto>.Ok(res, res.Message));
    }

    [HttpGet("files")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<TelegramSourceFileDto>>>> GetFiles(
        [FromQuery] TelegramFilesQuery query, CancellationToken ct)
    {
        var result = await _telegram.GetFilesAsync(query, ct);
        return Ok(ApiResponse<IReadOnlyList<TelegramSourceFileDto>>.Ok(result.Items, "Telegram vault files retrieved.", result.Pagination));
    }

    [HttpPut("files/{id:int}/link")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramSourceFileDto>>> LinkToApp(
        int id, [FromBody] LinkTelegramFileRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var dto = await _telegram.LinkToApplicationAsync(id, request, adminId, ct);
        return Ok(ApiResponse<TelegramSourceFileDto>.Ok(dto, "Application link updated."));
    }

    [HttpPost("files/{id:int}/regenerate")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramSourceFileDto>>> RegenerateToken(int id, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var dto = await _telegram.RegenerateTokenAsync(id, adminId, ct);
        return Ok(ApiResponse<TelegramSourceFileDto>.Ok(dto, "Encrypted bot link regenerated."));
    }

    [HttpPost("files/{id:int}/extract-icon")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramSourceFileDto>>> ExtractIcon(int id, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var dto = await _telegram.ExtractIconAsync(id, adminId, ct);
        return Ok(ApiResponse<TelegramSourceFileDto>.Ok(dto, "Application icon extracted via Telegram Bot API."));
    }

    [HttpPut("files/{id:int}/icon")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramSourceFileDto>>> SetIconUrl(
        int id, [FromBody] SetTelegramIconRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var dto = await _telegram.SetIconUrlAsync(id, request, adminId, ct);
        return Ok(ApiResponse<TelegramSourceFileDto>.Ok(dto, "Application icon saved to vault entry."));
    }

    [HttpPut("files/{id:int}/active")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TelegramSourceFileDto>>> ToggleActive(
        int id, [FromBody] ToggleTelegramFileActiveRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var dto = await _telegram.ToggleActiveAsync(id, request.IsActive, adminId, ct);
        return Ok(ApiResponse<TelegramSourceFileDto>.Ok(dto, request.IsActive ? "Bot link enabled." : "Bot link revoked."));
    }

    [HttpDelete("files/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> DeleteFile(int id, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        await _telegram.DeleteSourceFileAsync(id, adminId, ct);
        return Ok(ApiResponse<object>.Ok(new { deleted = true }, "Telegram source entry removed."));
    }

    [HttpPost("webhook")]
    [AllowAnonymous]
    public async Task<IActionResult> ReceiveWebhook([FromBody] JsonElement update, CancellationToken ct)
    {
        var secretHeader = Request.Headers["X-Telegram-Bot-Api-Secret-Token"].FirstOrDefault();
        if (!await _telegram.ValidateWebhookSecretAsync(secretHeader, ct))
            return Unauthorized();

        await _telegram.ProcessWebhookUpdateAsync(update, ct);
        return Ok(new { ok = true });
    }

    private string ResolvePublicBaseUrl()
    {
        var host = Request.Host.Value ?? "localhost";
        var forwardedProto = Request.Headers["X-Forwarded-Proto"].FirstOrDefault();
        var scheme = !string.IsNullOrWhiteSpace(forwardedProto)
            ? forwardedProto.Split(',')[0].Trim()
            : host.EndsWith(".onrender.com", StringComparison.OrdinalIgnoreCase)
                ? "https"
                : Request.Scheme;

        return $"{scheme}://{host}";
    }
}

public class VerifyTelegramBotRequest
{
    public string? BotToken { get; set; }
}

public class ToggleTelegramFileActiveRequest
{
    public bool IsActive { get; set; }
}
