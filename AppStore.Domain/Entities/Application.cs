namespace AppStore.Domain.Entities;

public class Application : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string LogoUrl { get; set; } = string.Empty;
    public string? BannerUrl { get; set; }
    public string ShortDescription { get; set; } = string.Empty;
    public string FullDescription { get; set; } = string.Empty;

    public int CategoryId { get; set; }
    public ApplicationCategory Category { get; set; } = null!;

    public string CurrentVersion { get; set; } = "1.0.0";
    public DateTime ReleaseDate { get; set; } = DateTime.UtcNow;
    public string ApplicationSize { get; set; } = "0 MB";
    public long SizeBytes { get; set; }
    public string MinimumRequirements { get; set; } = string.Empty;
    public string SupportedPlatforms { get; set; } = string.Empty;
    public string DeveloperName { get; set; } = string.Empty;
    public string? ApplicationWebsite { get; set; }
    public string? PrivacyPolicyUrl { get; set; }

    /// <summary>FileUpload or ExternalUrl</summary>
    public string PublishMethod { get; set; } = "FileUpload";
    public string? ExternalDownloadUrl { get; set; }
    public string? ModTag { get; set; }
    public string? ModDescription { get; set; }

    /// <summary>Draft, Pending, Published, Unpublished, Rejected</summary>
    public string Status { get; set; } = "Draft";

    public bool IsFeatured { get; set; }
    public bool IsTrending { get; set; }
    public bool IsRecommended { get; set; }

    public long TotalDownloads { get; set; }
    public decimal AverageRating { get; set; }
    public int ReviewCount { get; set; }

    public int? CreatedByUserId { get; set; }
    public User? CreatedByUser { get; set; }
    public int? ApprovedByUserId { get; set; }
    public User? ApprovedByUser { get; set; }
    public DateTime? ApprovedAt { get; set; }
    public bool IsSampleData { get; set; }

    public ICollection<ApplicationVersion> Versions { get; set; } = new List<ApplicationVersion>();
    public ICollection<ApplicationFile> Files { get; set; } = new List<ApplicationFile>();
    public ICollection<ApplicationScreenshot> Screenshots { get; set; } = new List<ApplicationScreenshot>();
    public ICollection<ApplicationDownload> Downloads { get; set; } = new List<ApplicationDownload>();
    public ICollection<ApplicationReview> Reviews { get; set; } = new List<ApplicationReview>();
}
