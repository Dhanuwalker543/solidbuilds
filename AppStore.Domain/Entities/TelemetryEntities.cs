namespace AppStore.Domain.Entities;

public class WebsiteVisit : BaseEntity
{
    public string Path { get; set; } = "/";
    public string? Referrer { get; set; }
    public int? UserId { get; set; }
    public User? User { get; set; }
    public string? SessionId { get; set; }
    public string IpAddress { get; set; } = string.Empty;
    public string Country { get; set; } = "Unknown";
    public string? City { get; set; }
    public string? ApproximateLocation { get; set; }
    public string OperatingSystem { get; set; } = "Unknown";
    public string Browser { get; set; } = "Unknown";
    public string DeviceType { get; set; } = "Desktop";
    public DateTime VisitedAt { get; set; } = DateTime.UtcNow;
    public bool IsSampleData { get; set; }
}

public class UserLoginHistory : BaseEntity
{
    public int UserId { get; set; }
    public User User { get; set; } = null!;

    /// <summary>User or Admin</summary>
    public string LoginType { get; set; } = "User";
    public string IpAddress { get; set; } = string.Empty;
    public string Browser { get; set; } = "Unknown";
    public string OperatingSystem { get; set; } = "Unknown";
    public string Device { get; set; } = "Desktop";
    public string ApproximateLocation { get; set; } = "Unknown";
    public bool Success { get; set; } = true;
    public string? FailureReason { get; set; }
    public DateTime LoggedInAt { get; set; } = DateTime.UtcNow;
    public bool IsSampleData { get; set; }
}
