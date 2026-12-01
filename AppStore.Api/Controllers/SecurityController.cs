using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppStore.Api.Controllers;

[ApiController]
[Route("api/security")]
public class SecurityController : ControllerBase
{
    private readonly ISecurityService _security;
    private readonly IRequestContextService _ctx;

    public SecurityController(ISecurityService security, IRequestContextService ctx)
    {
        _security = security;
        _ctx = ctx;
    }

    [HttpGet("overview")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<SecurityOverviewDto>>> GetOverview([FromQuery] string dataScope = "all", CancellationToken ct = default)
    {
        return Ok(ApiResponse<SecurityOverviewDto>.Ok(await _security.GetOverviewAsync(dataScope, ct)));
    }

    [HttpGet("events")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SecurityEventDto>>>> GetEvents([FromQuery] SecurityFilterQuery query, CancellationToken ct)
    {
        var result = await _security.GetEventsAsync(query, ct);
        return Ok(ApiResponse<IReadOnlyList<SecurityEventDto>>.Ok(result.Items, "Security events retrieved.", result.Pagination));
    }

    [HttpPut("events/{id:int}/status")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<SecurityEventDto>>> UpdateEventStatus(int id, [FromBody] UpdateSecurityEventStatusRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var updated = await _security.UpdateEventStatusAsync(id, request.Status, adminId, ct);
        return Ok(ApiResponse<SecurityEventDto>.Ok(updated, "Security event status updated."));
    }

    [HttpGet("blocked-ips")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<BlockedIpRuleDto>>>> GetBlockedIps(CancellationToken ct)
    {
        return Ok(ApiResponse<IReadOnlyList<BlockedIpRuleDto>>.Ok(await _security.GetBlockedIpsAsync(ct)));
    }

    [HttpPost("blocked-ips")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<BlockedIpRuleDto>>> BlockIp([FromBody] CreateBlockedIpRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var rule = await _security.BlockIpAsync(request, adminId, ct);
        return Ok(ApiResponse<BlockedIpRuleDto>.Ok(rule, $"IP {rule.IpAddress} blocked."));
    }

    [HttpDelete("blocked-ips/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> UnblockIp(int id, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        await _security.UnblockIpAsync(id, adminId, ct);
        return Ok(ApiResponse<object>.Ok(new { unblocked = true }, "IP block removed."));
    }

    [HttpPut("settings")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<BotDetectorSettingsDto>>> UpdateSettings([FromBody] BotDetectorSettingsDto request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var saved = await _security.UpdateSettingsAsync(request, adminId, ct);
        return Ok(ApiResponse<BotDetectorSettingsDto>.Ok(saved, "Bot detector settings updated."));
    }

    [HttpPost("challenge/issue")]
    [AllowAnonymous]
    public ActionResult<ApiResponse<BotChallengePayloadDto>> IssueChallenge()
    {
        var challenge = _security.IssueHumanChallenge(_ctx.GetIpAddress());
        return Ok(ApiResponse<BotChallengePayloadDto>.Ok(challenge));
    }

    [HttpPost("challenge/verify")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<BotChallengeVerifiedDto>>> VerifyChallenge([FromBody] VerifyBotChallengeRequest request, CancellationToken ct)
    {
        var verified = await _security.VerifyHumanChallengeAsync(request, _ctx.GetIpAddress(), ct);
        return Ok(ApiResponse<BotChallengeVerifiedDto>.Ok(verified, "Verification passed."));
    }
}
