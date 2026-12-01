namespace AppStore.Domain.Entities;

public class ApplicationDownload : BaseEntity
{
    public int ApplicationId { get; set; }
    public Application Application { get; set; } = null!;

    public int? ApplicationVersionId { get; set; }
    public ApplicationVersion? ApplicationVersion { get; set; }

    public int? UserId { get; set; }
    public User? User { get; set; }

    public string IpAddress { get; set; } = string.Empty;
    public string? Country { get; set; }
    public string? City { get; set; }
    public string? Platform { get; set; }
    public string? Browser { get; set; }
    public string? OperatingSystem { get; set; }
    public string? DeviceType { get; set; }
    public DateTime DownloadedAt { get; set; } = DateTime.UtcNow;
    public bool IsSampleData { get; set; }
}

public class ApplicationReview : BaseEntity
{
    public int ApplicationId { get; set; }
    public Application Application { get; set; } = null!;

    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public int Rating { get; set; }
    public string? Title { get; set; }
    public string Content { get; set; } = string.Empty;

    /// <summary>Pending, Approved, Rejected, Flagged</summary>
    public string Status { get; set; } = "Approved";
    public bool IsReported { get; set; }
    public int ReportCount { get; set; }
    public string? ReportReason { get; set; }
    public string? ModerationNotes { get; set; }
    public int? ModeratedByUserId { get; set; }
    public DateTime? ModeratedAt { get; set; }
    public bool IsSampleData { get; set; }
}
