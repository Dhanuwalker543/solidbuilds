namespace AppStore.Domain.Entities;

public class ApplicationVersion : BaseEntity
{
    public int ApplicationId { get; set; }
    public Application Application { get; set; } = null!;

    public string VersionNumber { get; set; } = string.Empty;
    public string ReleaseNotes { get; set; } = string.Empty;
    public DateTime ReleaseDate { get; set; } = DateTime.UtcNow;
    public string ApplicationSize { get; set; } = "0 MB";
    public string? ExternalDownloadUrl { get; set; }
    public int? ApplicationFileId { get; set; }
    public ApplicationFile? ApplicationFile { get; set; }
    public bool IsCurrent { get; set; }
}

public class ApplicationFile : BaseEntity
{
    public int ApplicationId { get; set; }
    public Application Application { get; set; } = null!;

    public string OriginalFileName { get; set; } = string.Empty;
    public string StoredFileName { get; set; } = string.Empty;
    public string RelativePath { get; set; } = string.Empty;
    public string ContentType { get; set; } = "application/octet-stream";
    public string FileExtension { get; set; } = string.Empty;
    public long FileSizeBytes { get; set; }
    public string Sha256Hash { get; set; } = string.Empty;
    public int? UploadedByUserId { get; set; }
}

public class ApplicationScreenshot : BaseEntity
{
    public int ApplicationId { get; set; }
    public Application Application { get; set; } = null!;

    public string ImageUrl { get; set; } = string.Empty;
    public string? Caption { get; set; }
    public int DisplayOrder { get; set; }
}
