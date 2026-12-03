namespace AppStore.Domain.Entities;

public class TelegramSourceFile : BaseEntity
{
    public long TelegramChatId { get; set; }
    public int TelegramMessageId { get; set; }
    public string TelegramFileId { get; set; } = string.Empty;
    public string TelegramFileUniqueId { get; set; } = string.Empty;
    public string FileName { get; set; } = string.Empty;
    public string? MimeType { get; set; }
    public long FileSizeBytes { get; set; }
    public string? Caption { get; set; }
    public string? UploadedBy { get; set; }
    public int? ApplicationId { get; set; }
    public string EncryptedToken { get; set; } = string.Empty;
    public string BotDeepLink { get; set; } = string.Empty;
    public string? ThumbnailFileId { get; set; }
    public string? IconUrl { get; set; }
    public long DownloadCount { get; set; }
    public DateTime? LastDownloadedAt { get; set; }

    public Application? Application { get; set; }
}
