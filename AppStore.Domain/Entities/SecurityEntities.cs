namespace AppStore.Domain.Entities;

public class SecurityEvent : BaseEntity
{
    public string EventType { get; set; } = string.Empty;
    public string Severity { get; set; } = "Medium";
    public int RiskScore { get; set; }
    public string ActionTaken { get; set; } = "Monitored";
    public string IpAddress { get; set; } = string.Empty;
    public string Location { get; set; } = "Unknown";
    public string UserAgent { get; set; } = "Unknown";
    public string RequestMethod { get; set; } = "GET";
    public string RequestPath { get; set; } = "/";
    public int? UserId { get; set; }
    public User? User { get; set; }
    public string? TargetEmail { get; set; }
    public string SignalsJson { get; set; } = "[]";
    public string Details { get; set; } = string.Empty;
    public string Status { get; set; } = "Open";
    public int? ResolvedByAdminId { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public DateTime DetectedAt { get; set; } = DateTime.UtcNow;
    public bool IsSampleData { get; set; }
}

public class BlockedIpRule : BaseEntity
{
    public string IpAddress { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string Severity { get; set; } = "High";
    public int? BlockedByAdminId { get; set; }
    public DateTime BlockedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ExpiresAt { get; set; }
    public bool IsActive { get; set; } = true;
    public int HitCount { get; set; }
    public DateTime? LastHitAt { get; set; }
}
