namespace AppStore.Domain.Entities;

public class CoffeeDonation : BaseEntity
{
    public int? UserId { get; set; }
    public User? User { get; set; }

    public string DonorName { get; set; } = "Anonymous";
    public string? DonorEmail { get; set; }
    public decimal AmountInr { get; set; }
    public string UpiIdUsed { get; set; } = string.Empty;
    public string? UpiTransactionRef { get; set; }
    public string? Message { get; set; }

    /// <summary>PendingVerification, Verified, Rejected</summary>
    public string VerificationStatus { get; set; } = "PendingVerification";
    public int? VerifiedByUserId { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public bool IsSampleData { get; set; }
}

public class Notification : BaseEntity
{
    public int? UserId { get; set; }
    public User? User { get; set; }
    public string? TargetRole { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string Type { get; set; } = "System";
    public string? ActionUrl { get; set; }
    public bool IsRead { get; set; }
}

public class AdminActivityLog : BaseEntity
{
    public int? AdminUserId { get; set; }
    public User? AdminUser { get; set; }
    public string AdminName { get; set; } = "System";
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public string EntityId { get; set; } = string.Empty;
    public string Details { get; set; } = string.Empty;
    public string IpAddress { get; set; } = string.Empty;
    public bool IsSampleData { get; set; }
}

public class PlatformSetting : BaseEntity
{
    public string SettingKey { get; set; } = string.Empty;
    public string SettingValue { get; set; } = string.Empty;
    public string Category { get; set; } = "General";
    public string Description { get; set; } = string.Empty;
}
