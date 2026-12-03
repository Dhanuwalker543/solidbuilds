using System.Text.Json;
using AppStore.Application.Common;
using AppStore.Application.DTOs;

namespace AppStore.Application.Interfaces;

public interface ITelegramBotService
{
    Task<TelegramConfigDto> GetConfigAsync(string publicApiBaseUrl, CancellationToken ct = default);
    Task<TelegramConfigDto> UpdateConfigAsync(UpdateTelegramConfigRequest request, string publicApiBaseUrl, int adminUserId, CancellationToken ct = default);
    Task<TelegramBotTestResultDto> VerifyBotTokenAsync(string? overrideToken, string publicApiBaseUrl, CancellationToken ct = default);
    Task<TelegramWebhookStatusResultDto> RegisterWebhookAsync(string publicApiBaseUrl, int adminUserId, CancellationToken ct = default);
    Task<TelegramWebhookStatusResultDto> GetWebhookStatusAsync(string publicApiBaseUrl, CancellationToken ct = default);
    Task<TelegramSyncResultDto> SyncFromTelegramAsync(int adminUserId, CancellationToken ct = default);

    Task<PagedResult<TelegramSourceFileDto>> GetFilesAsync(TelegramFilesQuery query, CancellationToken ct = default);
    Task<TelegramSourceFileDto> LinkToApplicationAsync(int sourceFileId, LinkTelegramFileRequest request, int adminUserId, CancellationToken ct = default);
    Task<TelegramSourceFileDto> RegenerateTokenAsync(int sourceFileId, int adminUserId, CancellationToken ct = default);
    Task<TelegramSourceFileDto> ExtractIconAsync(int sourceFileId, int adminUserId, CancellationToken ct = default);
    Task<TelegramSourceFileDto> SetIconUrlAsync(int sourceFileId, SetTelegramIconRequest request, int adminUserId, CancellationToken ct = default);
    Task<TelegramSourceFileDto> ToggleActiveAsync(int sourceFileId, bool isActive, int adminUserId, CancellationToken ct = default);
    Task DeleteSourceFileAsync(int sourceFileId, int adminUserId, CancellationToken ct = default);

    Task<bool> ValidateWebhookSecretAsync(string? providedSecret, CancellationToken ct = default);
    Task ProcessWebhookUpdateAsync(JsonElement update, CancellationToken ct = default);
}

public interface ITelegramApiClient
{
    Task<(bool Ok, string? Username, string? FirstName, bool? CanReadAllGroupMessages, string? Error)> GetMeAsync(string botToken, CancellationToken ct = default);
    Task<(bool Ok, string? Url, int PendingCount, string? LastErrorMessage, string? Error)> GetWebhookInfoAsync(string botToken, CancellationToken ct = default);
    Task<(bool Ok, string? Error)> SetWebhookAsync(string botToken, string webhookUrl, string secretToken, CancellationToken ct = default);
    Task<(bool Ok, IReadOnlyList<JsonElement> Updates, string? Error)> GetUpdatesAsync(string botToken, long? offset, CancellationToken ct = default);
    Task<(bool Ok, string? FilePath, long? FileSize, string? Error)> GetFileAsync(string botToken, string fileId, CancellationToken ct = default);
    Task<(bool Ok, byte[]? Bytes, string? Error)> DownloadFileAsync(string botToken, string filePath, CancellationToken ct = default);
    Task<(bool Ok, string? Error)> SendDocumentAsync(string botToken, long chatId, string fileId, string? caption, CancellationToken ct = default);
    Task<(bool Ok, string? Error)> SendMessageAsync(string botToken, long chatId, string text, int? replyToMessageId = null, CancellationToken ct = default);
}
