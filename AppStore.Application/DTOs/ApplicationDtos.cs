using System.ComponentModel.DataAnnotations;
using AppStore.Application.Common;

namespace AppStore.Application.DTOs;

public class ApplicationSummaryDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string LogoUrl { get; set; } = string.Empty;
    public string? BannerUrl { get; set; }
    public string ShortDescription { get; set; } = string.Empty;
    public int CategoryId { get; set; }
    public string CategoryName { get; set; } = string.Empty;
    public string CurrentVersion { get; set; } = string.Empty;
    public DateTime ReleaseDate { get; set; }
    public string ApplicationSize { get; set; } = string.Empty;
    public IReadOnlyList<string> SupportedPlatforms { get; set; } = Array.Empty<string>();
    public string DeveloperName { get; set; } = string.Empty;
    public string PublishMethod { get; set; } = string.Empty;
    public string? ModTag { get; set; }
    public string Status { get; set; } = string.Empty;
    public bool IsFeatured { get; set; }
    public bool IsTrending { get; set; }
    public bool IsRecommended { get; set; }
    public bool IsActive { get; set; }
    public long TotalDownloads { get; set; }
    public decimal AverageRating { get; set; }
    public int ReviewCount { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class ApplicationScreenshotDto
{
    public int Id { get; set; }
    public string ImageUrl { get; set; } = string.Empty;
    public string? Caption { get; set; }
    public int DisplayOrder { get; set; }
}

public class ApplicationVersionDto
{
    public int Id { get; set; }
    public string VersionNumber { get; set; } = string.Empty;
    public string ReleaseNotes { get; set; } = string.Empty;
    public DateTime ReleaseDate { get; set; }
    public string ApplicationSize { get; set; } = string.Empty;
    public string? ExternalDownloadUrl { get; set; }
    public string? FileName { get; set; }
    public string? Sha256Hash { get; set; }
    public bool IsCurrent { get; set; }
}

public class ApplicationFileDto
{
    public int Id { get; set; }
    public string OriginalFileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public string FileExtension { get; set; } = string.Empty;
    public long FileSizeBytes { get; set; }
    public string Sha256Hash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public class ApplicationDetailDto : ApplicationSummaryDto
{
    public string FullDescription { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string MinimumRequirements { get; set; } = string.Empty;
    public string? ApplicationWebsite { get; set; }
    public string? PrivacyPolicyUrl { get; set; }
    public string? ExternalDownloadUrl { get; set; }
    public string? ModDescription { get; set; }
    public DateTime? ApprovedAt { get; set; }
    public IReadOnlyList<ApplicationScreenshotDto> Screenshots { get; set; } = Array.Empty<ApplicationScreenshotDto>();
    public IReadOnlyList<ApplicationVersionDto> Versions { get; set; } = Array.Empty<ApplicationVersionDto>();
    public ApplicationFileDto? CurrentFile { get; set; }
    public IReadOnlyList<ApplicationSummaryDto> RelatedApplications { get; set; } = Array.Empty<ApplicationSummaryDto>();
}

public class CreateApplicationRequest
{
    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? LogoUrl { get; set; }

    [MaxLength(500)]
    public string? BannerUrl { get; set; }

    [Required, MaxLength(300)]
    public string ShortDescription { get; set; } = string.Empty;

    [Required]
    public string FullDescription { get; set; } = string.Empty;

    [Required]
    public int CategoryId { get; set; }

    [Required, MaxLength(50)]
    public string CurrentVersion { get; set; } = "1.0.0";

    public DateTime ReleaseDate { get; set; } = DateTime.UtcNow;

    [MaxLength(50)]
    public string ApplicationSize { get; set; } = "12.0 MB";

    [MaxLength(1000)]
    public string MinimumRequirements { get; set; } = string.Empty;

    [Required]
    public List<string> SupportedPlatforms { get; set; } = new();

    [Required, MaxLength(150)]
    public string DeveloperName { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? ApplicationWebsite { get; set; }

    [MaxLength(500)]
    public string? PrivacyPolicyUrl { get; set; }

    [Required]
    public string PublishMethod { get; set; } = "ExternalUrl";

    [MaxLength(1000)]
    public string? ExternalDownloadUrl { get; set; }

    [MaxLength(80)]
    public string? ModTag { get; set; }

    [MaxLength(2000)]
    public string? ModDescription { get; set; }

    [MaxLength(30)]
    public string Status { get; set; } = "Draft";

    public bool IsFeatured { get; set; }
    public bool IsTrending { get; set; }
    public bool IsRecommended { get; set; }
    public string? ReleaseNotes { get; set; }
    public List<string> ScreenshotUrls { get; set; } = new();
}

public class UpdateApplicationRequest : CreateApplicationRequest { }

public class CreateApplicationVersionRequest
{
    [Required, MaxLength(50)]
    public string VersionNumber { get; set; } = string.Empty;

    [Required]
    public string ReleaseNotes { get; set; } = string.Empty;

    public DateTime ReleaseDate { get; set; } = DateTime.UtcNow;
    public string? ApplicationSize { get; set; }
    public string? ExternalDownloadUrl { get; set; }
    public bool SetAsCurrent { get; set; } = true;
}

public class ModerateApplicationRequest
{
    [Required]
    public string Status { get; set; } = "Published";
}

public class ApplicationFilterQuery : PagedQuery
{
    public int? CategoryId { get; set; }
    public string? Platform { get; set; }
    public string? Status { get; set; }
    public bool? IsFeatured { get; set; }
    public bool? IsTrending { get; set; }
    public bool? IsRecommended { get; set; }
    public bool PublicOnly { get; set; } = true;
    public string? Collection { get; set; }
}

public class DownloadResponseDto
{
    public int ApplicationId { get; set; }
    public string ApplicationName { get; set; } = string.Empty;
    public string Version { get; set; } = string.Empty;
    public string DownloadUrl { get; set; } = string.Empty;
    public bool IsExternal { get; set; }
    public string? FileName { get; set; }
    public string? Sha256Hash { get; set; }
    public long TotalDownloads { get; set; }
    public DateTime DownloadedAt { get; set; }
}
