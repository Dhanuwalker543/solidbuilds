using System.ComponentModel.DataAnnotations;
using AppStore.Application.Common;

namespace AppStore.Application.DTOs;

public interface IHoneypotRequest
{
    string? HpWebsite { get; }
}

public class SecurityEventDto
{
    public int Id { get; set; }
    public string EventType { get; set; } = string.Empty;
    public string Severity { get; set; } = string.Empty;
    public int RiskScore { get; set; }
    public string ActionTaken { get; set; } = string.Empty;
    public string IpAddress { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public string UserAgent { get; set; } = string.Empty;
    public string RequestMethod { get; set; } = string.Empty;
    public string RequestPath { get; set; } = string.Empty;
    public int? UserId { get; set; }
    public string? TargetEmail { get; set; }
    public IReadOnlyList<string> Signals { get; set; } = Array.Empty<string>();
    public string Details { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public DateTime DetectedAt { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public bool IsSampleData { get; set; }
}

public class SecurityFilterQuery : PagedQuery
{
    public string? Severity { get; set; }
    public string? EventType { get; set; }
    public string? Status { get; set; }
    public string? ActionTaken { get; set; }
    public string DataScope { get; set; } = "all";
}

public class UpdateSecurityEventStatusRequest
{
    [Required]
    public string Status { get; set; } = "Resolved";
}

public class BlockedIpRuleDto
{
    public int Id { get; set; }
    public string IpAddress { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string Severity { get; set; } = string.Empty;
    public DateTime BlockedAt { get; set; }
    public DateTime? ExpiresAt { get; set; }
    public bool IsActive { get; set; }
    public int HitCount { get; set; }
    public DateTime? LastHitAt { get; set; }
}

public class CreateBlockedIpRequest
{
    [Required, MaxLength(64)]
    public string IpAddress { get; set; } = string.Empty;

    [Required, MaxLength(300)]
    public string Reason { get; set; } = string.Empty;

    [MaxLength(20)]
    public string Severity { get; set; } = "High";

    public int? DurationHours { get; set; }
}

public class BotDetectorSettingsDto
{
    public bool Enabled { get; set; } = true;
    public bool AutoBlockOnCritical { get; set; } = true;
    public bool ChallengeEnabled { get; set; } = true;
    public int FailedLoginThreshold { get; set; } = 5;
    public int MaxRequestsPerMinute { get; set; } = 120;
}

public class SuspiciousIpSummaryDto
{
    public string IpAddress { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public int EventCount { get; set; }
    public int MaxRiskScore { get; set; }
    public DateTime LastSeenAt { get; set; }
    public bool IsCurrentlyBlocked { get; set; }
}

public class SecurityOverviewDto
{
    public int TotalEvents { get; set; }
    public int DetectionsLast24Hours { get; set; }
    public int BlockedRequestsCount { get; set; }
    public int ChallengedCount { get; set; }
    public int OpenCriticalHighCount { get; set; }
    public int ActiveBlockedIpsCount { get; set; }
    public BotDetectorSettingsDto Settings { get; set; } = new();
    public IReadOnlyList<BreakdownItemDto> ByEventType { get; set; } = Array.Empty<BreakdownItemDto>();
    public IReadOnlyList<BreakdownItemDto> BySeverity { get; set; } = Array.Empty<BreakdownItemDto>();
    public IReadOnlyList<TimeSeriesPointDto> TrendSeries { get; set; } = Array.Empty<TimeSeriesPointDto>();
    public IReadOnlyList<SuspiciousIpSummaryDto> TopSuspiciousIps { get; set; } = Array.Empty<SuspiciousIpSummaryDto>();
}

public class BotChallengePayloadDto
{
    public string ChallengeToken { get; set; } = string.Empty;
    public string Prompt { get; set; } = string.Empty;
}

public class VerifyBotChallengeRequest
{
    [Required]
    public string ChallengeToken { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Answer { get; set; } = string.Empty;
}

public class BotChallengeVerifiedDto
{
    public string PassToken { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
}
