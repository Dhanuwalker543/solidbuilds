using System.ComponentModel.DataAnnotations;
using AppStore.Application.Common;

namespace AppStore.Application.DTOs;

public class TelegramConfigDto
{
    public string BotTokenMasked { get; set; } = string.Empty;
    public bool HasBotToken { get; set; }
    public string BotUsername { get; set; } = string.Empty;
    public string SourceGroupId { get; set; } = string.Empty;
    public bool NotifyInSourceGroup { get; set; }
    public string EdgeWebhookUrl { get; set; } = string.Empty;
    public string WebhookUrl { get; set; } = string.Empty;
    public bool WebhookSecretConfigured { get; set; }
    public bool WebhookActive { get; set; }
    public DateTime? LastWebhookAt { get; set; }
    public string? LastWebhookError { get; set; }
}

public class UpdateTelegramConfigRequest
{
    [MaxLength(250)]
    public string? BotToken { get; set; }

    [MaxLength(120)]
    public string? BotUsername { get; set; }

    [MaxLength(64)]
    public string? SourceGroupId { get; set; }

    public bool ClearBotToken { get; set; }
    public bool NotifyInSourceGroup { get; set; }

    [MaxLength(500)]
    public string? EdgeWebhookUrl { get; set; }
}

public class TelegramSourceFileDto
{
    public int Id { get; set; }
    public string TelegramChatId { get; set; } = string.Empty;
    public int TelegramMessageId { get; set; }
    public string TelegramFileId { get; set; } = string.Empty;
    public string TelegramFileUniqueId { get; set; } = string.Empty;
    public string FileName { get; set; } = string.Empty;
    public string? MimeType { get; set; }
    public long FileSizeBytes { get; set; }
    public string FormattedSize { get; set; } = string.Empty;
    public string? Caption { get; set; }
    public string? UploadedBy { get; set; }
    public int? ApplicationId { get; set; }
    public string? ApplicationName { get; set; }
    public string? ApplicationSlug { get; set; }
    public string? ApplicationVersion { get; set; }
    public string EncryptedToken { get; set; } = string.Empty;
    public string BotDeepLink { get; set; } = string.Empty;
    public string? IconUrl { get; set; }
    public bool HasTelegramThumbnail { get; set; }
    public bool CanExtractViaBotApi { get; set; }
    public long DownloadCount { get; set; }
    public DateTime? LastDownloadedAt { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class TelegramFilesQuery : PagedQuery
{
    public bool? LinkedOnly { get; set; }
}

public class LinkTelegramFileRequest
{
    public int? ApplicationId { get; set; }
    public bool SetAsExternalDownloadUrl { get; set; } = true;
    public bool SetIconAsLogo { get; set; } = true;
}

public class SetTelegramIconRequest
{
    [Required, MaxLength(500)]
    public string IconUrl { get; set; } = string.Empty;

    public bool ApplyToLinkedApp { get; set; } = true;
}

public class TelegramDiscoveredChatDto
{
    public string ChatId { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string ChatType { get; set; } = string.Empty;
}

public class TelegramSyncResultDto
{
    public int ImportedCount { get; set; }
    public int UpdatedCount { get; set; }
    public int SkippedCount { get; set; }
    public IReadOnlyList<TelegramDiscoveredChatDto> DiscoveredChats { get; set; } = Array.Empty<TelegramDiscoveredChatDto>();
    public string Message { get; set; } = string.Empty;
}

public class TelegramBotTestResultDto
{
    public bool Ok { get; set; }
    public string BotUsername { get; set; } = string.Empty;
    public string BotFirstName { get; set; } = string.Empty;
    public bool? CanReadAllGroupMessages { get; set; }
    public string Message { get; set; } = string.Empty;
}

public class TelegramWebhookStatusResultDto
{
    public bool Ok { get; set; }
    public string WebhookUrl { get; set; } = string.Empty;
    public int PendingUpdateCount { get; set; }
    public string? LastErrorMessage { get; set; }
    public string Message { get; set; } = string.Empty;
}
