using AppStore.Application.Common;
using AppStore.Application.DTOs;

namespace AppStore.Application.Interfaces;

public record BotInspectionInput(
    string IpAddress,
    string UserAgent,
    string Method,
    string Path,
    string QueryString,
    int? UserId,
    bool IsAuthenticatedAdmin,
    string? HumanPassToken,
    string? HoneypotHeaderValue,
    string? ClientSignalsHeader);

public record BotInspectionResult(
    bool IsBlocked,
    bool RequireChallenge,
    int HttpStatusCode,
    string Message,
    string EventType,
    int RiskScore,
    BotChallengePayloadDto? Challenge);

public interface ISecurityService
{
    Task<BotInspectionResult> InspectIncomingRequestAsync(BotInspectionInput input, CancellationToken ct = default);
    Task<bool> IsLoginRateLimitedAsync(string ipAddress, string email, string? humanPassToken, CancellationToken ct = default);
    Task RecordAuthFailureAsync(string ipAddress, string email, string endpointPath, string reason, CancellationToken ct = default);
    void ClearAuthFailures(string ipAddress, string email);
    Task RecordHoneypotHitAsync(string ipAddress, string endpointPath, string? targetEmail, string trapValue, CancellationToken ct = default);

    BotChallengePayloadDto IssueHumanChallenge(string ipAddress);
    Task<BotChallengeVerifiedDto> VerifyHumanChallengeAsync(VerifyBotChallengeRequest request, string ipAddress, CancellationToken ct = default);

    Task<SecurityOverviewDto> GetOverviewAsync(string dataScope = "all", CancellationToken ct = default);
    Task<PagedResult<SecurityEventDto>> GetEventsAsync(SecurityFilterQuery query, CancellationToken ct = default);
    Task<SecurityEventDto> UpdateEventStatusAsync(int eventId, string status, int adminUserId, CancellationToken ct = default);
    Task<IReadOnlyList<BlockedIpRuleDto>> GetBlockedIpsAsync(CancellationToken ct = default);
    Task<BlockedIpRuleDto> BlockIpAsync(CreateBlockedIpRequest request, int adminUserId, CancellationToken ct = default);
    Task UnblockIpAsync(int ruleId, int adminUserId, CancellationToken ct = default);
    Task<BotDetectorSettingsDto> UpdateSettingsAsync(BotDetectorSettingsDto request, int adminUserId, CancellationToken ct = default);
}
