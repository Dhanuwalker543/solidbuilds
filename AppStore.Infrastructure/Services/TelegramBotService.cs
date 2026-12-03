using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using AppStore.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public partial class TelegramBotService : ITelegramBotService
{
    private const string KeyBotToken = "Telegram.BotToken";
    private const string KeyBotUsername = "Telegram.BotUsername";
    private const string KeySourceGroupId = "Telegram.SourceGroupId";
    private const string KeyNotifyInSourceGroup = "Telegram.NotifyInSourceGroup";
    private const string KeyWebhookSecret = "Telegram.WebhookSecret";
    private const string KeyEncryptionSecret = "Telegram.EncryptionSecret";
    private const string KeyLastUpdateOffset = "Telegram.LastUpdateOffset";
    private const string KeyWebhookActive = "Telegram.WebhookActive";
    private const string KeyEdgeWebhookUrl = "Telegram.EdgeWebhookUrl";
    private const string KeyLastWebhookAt = "Telegram.LastWebhookAt";
    private const string KeyLastWebhookError = "Telegram.LastWebhookError";

    private const long MaxTelegramBotApiDownloadBytes = 20L * 1024 * 1024;

    private readonly AppStoreDbContext _db;
    private readonly ITelegramApiClient _telegram;
    private readonly IRequestContextService _ctx;
    private readonly IFileStorageService _storage;

    [GeneratedRegex(@"(?i)(?:#app[:=]?|appid[:=])\s*(\d+)", RegexOptions.Compiled)]
    private static partial Regex CaptionAppHintRegex();

    public TelegramBotService(
        AppStoreDbContext db,
        ITelegramApiClient telegram,
        IRequestContextService ctx,
        IFileStorageService storage)
    {
        _db = db;
        _telegram = telegram;
        _ctx = ctx;
        _storage = storage;
    }

    public async Task<TelegramConfigDto> GetConfigAsync(string publicApiBaseUrl, CancellationToken ct = default)
    {
        var map = await LoadTelegramSettingsMapAsync(ct);
        var token = GetSetting(map, KeyBotToken);
        var username = CleanUsername(GetSetting(map, KeyBotUsername));
        var groupId = GetSetting(map, KeySourceGroupId);
        var notify = string.Equals(GetSetting(map, KeyNotifyInSourceGroup), "true", StringComparison.OrdinalIgnoreCase);
        var edgeWebhookUrl = GetSetting(map, KeyEdgeWebhookUrl).Trim();
        var webhookSecret = GetSetting(map, KeyWebhookSecret);
        var webhookActive = string.Equals(GetSetting(map, KeyWebhookActive), "true", StringComparison.OrdinalIgnoreCase);
        DateTime? lastAt = DateTime.TryParse(GetSetting(map, KeyLastWebhookAt), out var parsed)
            ? DateTime.SpecifyKind(parsed, DateTimeKind.Utc)
            : null;
        var lastError = GetSetting(map, KeyLastWebhookError);

        return new TelegramConfigDto
        {
            BotTokenMasked = MaskToken(token),
            HasBotToken = !string.IsNullOrWhiteSpace(token),
            BotUsername = username,
            SourceGroupId = groupId,
            NotifyInSourceGroup = notify,
            EdgeWebhookUrl = edgeWebhookUrl,
            WebhookUrl = BuildWebhookUrl(publicApiBaseUrl, edgeWebhookUrl),
            WebhookSecretConfigured = !string.IsNullOrWhiteSpace(webhookSecret),
            WebhookActive = webhookActive,
            LastWebhookAt = lastAt,
            LastWebhookError = string.IsNullOrWhiteSpace(lastError) ? null : lastError
        };
    }

    public async Task<TelegramConfigDto> UpdateConfigAsync(
        UpdateTelegramConfigRequest request, string publicApiBaseUrl, int adminUserId, CancellationToken ct = default)
    {
        var incomingToken = request.BotToken?.Trim();
        if (request.ClearBotToken)
        {
            await UpsertSettingAsync(KeyBotToken, string.Empty, "Telegram Bot API token from @BotFather", ct);
        }
        else if (!string.IsNullOrWhiteSpace(incomingToken) && !incomingToken.Contains("****", StringComparison.Ordinal))
        {
            await UpsertSettingAsync(KeyBotToken, incomingToken, "Telegram Bot API token from @BotFather", ct);
        }

        var username = CleanUsername(request.BotUsername);
        if (!request.ClearBotToken && !string.IsNullOrWhiteSpace(incomingToken) && !incomingToken.Contains("****", StringComparison.Ordinal) && string.IsNullOrWhiteSpace(username))
        {
            var me = await _telegram.GetMeAsync(incomingToken, ct);
            if (me.Ok && !string.IsNullOrWhiteSpace(me.Username))
                username = CleanUsername(me.Username);
        }

        await UpsertSettingAsync(KeyBotUsername, username, "Telegram Bot username without leading @", ct);

        var rawGroup = request.SourceGroupId?.Trim() ?? string.Empty;
        if (!string.IsNullOrWhiteSpace(rawGroup) && !long.TryParse(rawGroup, out _))
            throw new BadRequestException("Source Group ID must be a valid numeric Telegram chat ID (e.g., -1001234567890).");

        await UpsertSettingAsync(KeySourceGroupId, rawGroup, "Telegram Source Group or Channel Chat ID (-100...)", ct);
        await UpsertSettingAsync(KeyNotifyInSourceGroup, request.NotifyInSourceGroup ? "true" : "false", "Reply in Source Group with generated encrypted bot link", ct);

        if (request.EdgeWebhookUrl is not null)
        {
            var rawEdge = request.EdgeWebhookUrl.Trim();
            if (!string.IsNullOrWhiteSpace(rawEdge) && !rawEdge.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                throw new BadRequestException("Edge Webhook URL must start with https://");
            await UpsertSettingAsync(KeyEdgeWebhookUrl, rawEdge, "Optional always-on Cloudflare Worker URL overriding Render webhook", ct);
        }

        await EnsureSecretsExistAsync(ct);

        await _db.SaveChangesAsync(ct);

        await RefreshDeepLinksAsync(username, ct);
        await LogAdminAsync(adminUserId, "Telegram.ConfigUpdated", "TelegramConfig",
            $"Updated Telegram Bot settings (@{(string.IsNullOrEmpty(username) ? "unset" : username)}, SourceGroup: {(string.IsNullOrEmpty(rawGroup) ? "unset" : rawGroup)})", ct);

        return await GetConfigAsync(publicApiBaseUrl, ct);
    }

    public async Task<TelegramBotTestResultDto> VerifyBotTokenAsync(
        string? overrideToken, string publicApiBaseUrl, CancellationToken ct = default)
    {
        var tokenToUse = overrideToken?.Trim();
        if (string.IsNullOrWhiteSpace(tokenToUse) || tokenToUse.Contains("****", StringComparison.Ordinal))
            tokenToUse = await GetSettingValueAsync(KeyBotToken, ct);

        if (string.IsNullOrWhiteSpace(tokenToUse))
            throw new BadRequestException("Please enter or save a Telegram Bot Token first.");

        var (ok, username, firstName, canReadAll, err) = await _telegram.GetMeAsync(tokenToUse, ct);
        if (!ok)
        {
            return new TelegramBotTestResultDto
            {
                Ok = false,
                Message = err ?? "Failed to verify Telegram bot token."
            };
        }

        var cleanUser = CleanUsername(username);
        if (!string.IsNullOrWhiteSpace(cleanUser))
        {
            var existingUser = await GetSettingValueAsync(KeyBotUsername, ct);
            if (!string.Equals(existingUser, cleanUser, StringComparison.Ordinal))
            {
                await UpsertSettingAsync(KeyBotUsername, cleanUser, "Telegram Bot username without leading @", ct);
                await _db.SaveChangesAsync(ct);
                await RefreshDeepLinksAsync(cleanUser, ct);
            }
        }

        var groupNote = canReadAll == false
            ? "Note: Disable Privacy Mode in @BotFather (/setprivacy -> Disable) or make the bot an Admin in the source group so it receives uploaded files."
            : "Bot is ready to receive uploaded files when added as an Admin in your source group/channel.";

        return new TelegramBotTestResultDto
        {
            Ok = true,
            BotUsername = cleanUser,
            BotFirstName = firstName ?? cleanUser,
            CanReadAllGroupMessages = canReadAll,
            Message = $"Verified @{cleanUser} ({firstName}). {groupNote}"
        };
    }

    public async Task<TelegramWebhookStatusResultDto> RegisterWebhookAsync(
        string publicApiBaseUrl, int adminUserId, CancellationToken ct = default)
    {
        var token = await GetSettingValueAsync(KeyBotToken, ct);
        if (string.IsNullOrWhiteSpace(token))
            throw new BadRequestException("Save your Telegram Bot Token before registering the webhook.");

        var edgeUrl = await GetSettingValueAsync(KeyEdgeWebhookUrl, ct);
        var webhookUrl = BuildWebhookUrl(publicApiBaseUrl, edgeUrl);
        if (!webhookUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            throw new BadRequestException("Telegram requires a public HTTPS backend URL to register a webhook.");

        var (secret, _) = await EnsureSecretsExistAsync(ct);
        var (ok, err) = await _telegram.SetWebhookAsync(token, webhookUrl, secret, ct);
        await UpsertSettingAsync(KeyWebhookActive, ok ? "true" : "false", "Whether Telegram webhook is registered with live backend", ct);
        await UpsertSettingAsync(KeyLastWebhookError, ok ? string.Empty : (err ?? "Webhook registration failed"), "Last Telegram webhook error message", ct);
        await _db.SaveChangesAsync(ct);

        await LogAdminAsync(adminUserId, "Telegram.WebhookRegistered", "TelegramConfig",
            ok ? $"Registered webhook at {webhookUrl}" : $"Webhook registration failed: {err}", ct);

        return new TelegramWebhookStatusResultDto
        {
            Ok = ok,
            WebhookUrl = webhookUrl,
            Message = ok ? $"Webhook registered at {webhookUrl}" : (err ?? "Failed to register webhook.")
        };
    }

    public async Task<TelegramWebhookStatusResultDto> GetWebhookStatusAsync(string publicApiBaseUrl, CancellationToken ct = default)
    {
        var edgeUrl = await GetSettingValueAsync(KeyEdgeWebhookUrl, ct);
        var token = await GetSettingValueAsync(KeyBotToken, ct);
        if (string.IsNullOrWhiteSpace(token))
        {
            return new TelegramWebhookStatusResultDto
            {
                Ok = false,
                WebhookUrl = BuildWebhookUrl(publicApiBaseUrl, edgeUrl),
                Message = "Bot token not configured yet."
            };
        }

        var info = await _telegram.GetWebhookInfoAsync(token, ct);
        await UpsertSettingAsync(KeyWebhookActive, info.Ok && !string.IsNullOrWhiteSpace(info.Url) ? "true" : "false", "Whether Telegram webhook is registered with live backend", ct);
        await UpsertSettingAsync(KeyLastWebhookError, info.LastErrorMessage ?? string.Empty, "Last Telegram webhook error message", ct);
        await _db.SaveChangesAsync(ct);

        return new TelegramWebhookStatusResultDto
        {
            Ok = info.Ok,
            WebhookUrl = info.Url ?? string.Empty,
            PendingUpdateCount = info.PendingCount,
            LastErrorMessage = info.LastErrorMessage,
            Message = !info.Ok
                ? (info.Error ?? "Could not fetch webhook status.")
                : string.IsNullOrWhiteSpace(info.Url)
                    ? "No webhook is currently active (use Register Webhook for instant auto-capture, or Sync Updates manually)."
                    : $"Active webhook: {info.Url} ({info.PendingCount} pending)"
        };
    }

    public async Task<TelegramSyncResultDto> SyncFromTelegramAsync(int adminUserId, CancellationToken ct = default)
    {
        var map = await LoadTelegramSettingsMapAsync(ct);
        var token = GetSetting(map, KeyBotToken);
        if (string.IsNullOrWhiteSpace(token))
            throw new BadRequestException("Configure and save your Telegram Bot Token first.");

        long? offset = long.TryParse(GetSetting(map, KeyLastUpdateOffset), out var off) && off > 0 ? off : null;
        var (ok, updates, err) = await _telegram.GetUpdatesAsync(token, offset, ct);
        if (!ok)
        {
            if (err is not null && err.Contains("webhook", StringComparison.OrdinalIgnoreCase))
            {
                throw new BadRequestException(
                    "Telegram webhook is currently active — new uploads to your source group arrive automatically in real time (Telegram disables manual polling while webhook is active).");
            }
            throw new BadRequestException(err ?? "Failed to sync updates from Telegram.");
        }

        var imported = 0;
        var updated = 0;
        var skipped = 0;
        long maxUpdateId = offset ?? 0;
        var chatsById = new Dictionary<long, TelegramDiscoveredChatDto>();

        foreach (var update in updates)
        {
            if (update.TryGetProperty("update_id", out var uidProp) && uidProp.TryGetInt64(out var uid) && uid >= maxUpdateId)
                maxUpdateId = uid + 1;

            DiscoverChatFromUpdate(update, chatsById);
            var outcome = await HandleUpdateInternalAsync(update, map, sendSourceReply: false, ct);
            if (outcome == UpdateOutcome.Imported) imported++;
            else if (outcome == UpdateOutcome.Updated) updated++;
            else skipped++;
        }

        var hasSourceGroup = long.TryParse(GetSetting(map, KeySourceGroupId), out _);
        if (hasSourceGroup && maxUpdateId > (offset ?? 0))
        {
            await UpsertSettingAsync(KeyLastUpdateOffset, maxUpdateId.ToString(), "Last synchronized Telegram getUpdates offset", ct);
            await _db.SaveChangesAsync(ct);
        }

        await LogAdminAsync(adminUserId, "Telegram.Synced", "TelegramSourceFile",
            $"Synced Telegram updates: {imported} imported, {updated} updated, {skipped} skipped", ct);

        var msg = !hasSourceGroup && chatsById.Count > 0
            ? $"Discovered {chatsById.Count} Telegram chat(s). Select your Source Group below and Save Config, then click Sync Updates again to import its files."
            : $"Sync finished: {imported} new file(s), {updated} updated, {skipped} skipped.";

        return new TelegramSyncResultDto
        {
            ImportedCount = imported,
            UpdatedCount = updated,
            SkippedCount = skipped,
            DiscoveredChats = chatsById.Values.ToList(),
            Message = msg
        };
    }

    public async Task<PagedResult<TelegramSourceFileDto>> GetFilesAsync(TelegramFilesQuery query, CancellationToken ct = default)
    {
        var q = _db.TelegramSourceFiles
            .AsNoTracking()
            .Include(x => x.Application)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim().ToLower();
            q = q.Where(x =>
                x.FileName.ToLower().Contains(term) ||
                x.EncryptedToken.ToLower().Contains(term) ||
                (x.Caption != null && x.Caption.ToLower().Contains(term)) ||
                (x.Application != null && x.Application.Name.ToLower().Contains(term)));
        }

        if (query.LinkedOnly.HasValue)
        {
            q = query.LinkedOnly.Value
                ? q.Where(x => x.ApplicationId != null)
                : q.Where(x => x.ApplicationId == null);
        }

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.Id)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .ToListAsync(ct);

        return new PagedResult<TelegramSourceFileDto>
        {
            Items = items.Select(MapDto).ToList(),
            Pagination = new PaginationMeta
            {
                Page = query.Page,
                PageSize = query.PageSize,
                TotalCount = total,
                TotalPages = (int)Math.Ceiling(total / (double)query.PageSize)
            }
        };
    }

    public async Task<TelegramSourceFileDto> LinkToApplicationAsync(
        int sourceFileId, LinkTelegramFileRequest request, int adminUserId, CancellationToken ct = default)
    {
        var file = await _db.TelegramSourceFiles
            .Include(x => x.Application)
            .FirstOrDefaultAsync(x => x.Id == sourceFileId, ct)
            ?? throw new NotFoundException($"Telegram source file #{sourceFileId} not found.");

        Domain.Entities.Application? targetApp = null;
        if (request.ApplicationId.HasValue)
        {
            targetApp = await _db.Applications.FirstOrDefaultAsync(a => a.Id == request.ApplicationId.Value, ct)
                ?? throw new NotFoundException($"Application #{request.ApplicationId.Value} not found.");
        }

        file.ApplicationId = targetApp?.Id;
        file.UpdatedAt = DateTime.UtcNow;

        if (targetApp is not null)
        {
            if (request.SetAsExternalDownloadUrl && !string.IsNullOrWhiteSpace(file.BotDeepLink))
            {
                targetApp.PublishMethod = "ExternalUrl";
                targetApp.ExternalDownloadUrl = file.BotDeepLink;
                if (file.FileSizeBytes > 0)
                {
                    targetApp.SizeBytes = file.FileSizeBytes;
                    targetApp.ApplicationSize = FormatSize(file.FileSizeBytes);
                }
            }

            if (request.SetIconAsLogo && !string.IsNullOrWhiteSpace(file.IconUrl))
            {
                targetApp.LogoUrl = file.IconUrl;
            }

            targetApp.UpdatedAt = DateTime.UtcNow;
            _db.Applications.Update(targetApp);
        }

        await _db.SaveChangesAsync(ct);

        if (targetApp is not null) file.Application = targetApp;

        await LogAdminAsync(adminUserId, "Telegram.FileLinked", file.Id.ToString(),
            targetApp is not null
                ? $"Linked '{file.FileName}' (#{file.Id}) to '{targetApp.Name}' (#{targetApp.Id})"
                : $"Unlinked '{file.FileName}' (#{file.Id}) from catalog app", ct);

        return MapDto(file);
    }

    public async Task<TelegramSourceFileDto> RegenerateTokenAsync(int sourceFileId, int adminUserId, CancellationToken ct = default)
    {
        var file = await _db.TelegramSourceFiles
            .Include(x => x.Application)
            .FirstOrDefaultAsync(x => x.Id == sourceFileId, ct)
            ?? throw new NotFoundException($"Telegram source file #{sourceFileId} not found.");

        var (_, encSecret) = await EnsureSecretsExistAsync(ct);
        var username = CleanUsername(await GetSettingValueAsync(KeyBotUsername, ct));

        file.EncryptedToken = EncryptSourceId(file.Id, encSecret);
        file.BotDeepLink = BuildDeepLink(username, file.EncryptedToken);
        file.UpdatedAt = DateTime.UtcNow;

        if (file.Application is not null &&
            string.Equals(file.Application.PublishMethod, "ExternalUrl", StringComparison.OrdinalIgnoreCase) &&
            !string.IsNullOrWhiteSpace(file.BotDeepLink))
        {
            file.Application.ExternalDownloadUrl = file.BotDeepLink;
            file.Application.UpdatedAt = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync(ct);
        await LogAdminAsync(adminUserId, "Telegram.TokenRegenerated", file.Id.ToString(),
            $"Regenerated encrypted bot link for '{file.FileName}' (#{file.Id})", ct);

        return MapDto(file);
    }

    public async Task<TelegramSourceFileDto> ExtractIconAsync(int sourceFileId, int adminUserId, CancellationToken ct = default)
    {
        var file = await _db.TelegramSourceFiles
            .Include(x => x.Application)
            .FirstOrDefaultAsync(x => x.Id == sourceFileId, ct)
            ?? throw new NotFoundException($"Telegram source file #{sourceFileId} not found.");

        var botToken = await GetSettingValueAsync(KeyBotToken, ct);
        if (string.IsNullOrWhiteSpace(botToken))
            throw new BadRequestException("Configure and save your Telegram Bot Token before extracting icons.");

        var (extractedUrl, failReason) = await TryExtractIconFromTelegramAsync(file, botToken, ct);
        if (string.IsNullOrWhiteSpace(extractedUrl))
            throw new BadRequestException(failReason ?? "Could not extract an icon via Telegram Bot API for this file.");

        file.IconUrl = extractedUrl;
        file.UpdatedAt = DateTime.UtcNow;
        if (file.Application is not null)
        {
            file.Application.LogoUrl = extractedUrl;
            file.Application.UpdatedAt = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync(ct);
        await LogAdminAsync(adminUserId, "Telegram.IconExtracted", file.Id.ToString(),
            $"Extracted icon via Telegram Bot API for '{file.FileName}' (#{file.Id})", ct);

        return MapDto(file);
    }

    public async Task<TelegramSourceFileDto> SetIconUrlAsync(
        int sourceFileId, SetTelegramIconRequest request, int adminUserId, CancellationToken ct = default)
    {
        var file = await _db.TelegramSourceFiles
            .Include(x => x.Application)
            .FirstOrDefaultAsync(x => x.Id == sourceFileId, ct)
            ?? throw new NotFoundException($"Telegram source file #{sourceFileId} not found.");

        var cleanUrl = request.IconUrl.Trim();
        if (string.IsNullOrWhiteSpace(cleanUrl))
            throw new BadRequestException("Icon URL is required.");

        file.IconUrl = Truncate(cleanUrl, 500);
        file.UpdatedAt = DateTime.UtcNow;

        if (request.ApplyToLinkedApp && file.Application is not null && !string.IsNullOrWhiteSpace(file.IconUrl))
        {
            file.Application.LogoUrl = file.IconUrl;
            file.Application.UpdatedAt = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync(ct);
        await LogAdminAsync(adminUserId, "Telegram.IconSaved", file.Id.ToString(),
            $"Attached extracted icon to '{file.FileName}' (#{file.Id})", ct);

        return MapDto(file);
    }

    public async Task<TelegramSourceFileDto> ToggleActiveAsync(int sourceFileId, bool isActive, int adminUserId, CancellationToken ct = default)
    {
        var file = await _db.TelegramSourceFiles
            .Include(x => x.Application)
            .FirstOrDefaultAsync(x => x.Id == sourceFileId, ct)
            ?? throw new NotFoundException($"Telegram source file #{sourceFileId} not found.");

        file.IsActive = isActive;
        file.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        await LogAdminAsync(adminUserId, isActive ? "Telegram.FileEnabled" : "Telegram.FileRevoked", file.Id.ToString(),
            $"{(isActive ? "Enabled" : "Revoked")} bot link for '{file.FileName}' (#{file.Id})", ct);

        return MapDto(file);
    }

    public async Task DeleteSourceFileAsync(int sourceFileId, int adminUserId, CancellationToken ct = default)
    {
        var file = await _db.TelegramSourceFiles.FirstOrDefaultAsync(x => x.Id == sourceFileId, ct)
            ?? throw new NotFoundException($"Telegram source file #{sourceFileId} not found.");

        _db.TelegramSourceFiles.Remove(file);
        await _db.SaveChangesAsync(ct);

        await LogAdminAsync(adminUserId, "Telegram.FileDeleted", sourceFileId.ToString(),
            $"Removed Telegram vault entry '{file.FileName}' (#{sourceFileId})", ct);
    }

    public async Task<bool> ValidateWebhookSecretAsync(string? providedSecret, CancellationToken ct = default)
    {
        var configured = await GetSettingValueAsync(KeyWebhookSecret, ct);
        if (string.IsNullOrWhiteSpace(configured))
            return true;

        if (string.IsNullOrWhiteSpace(providedSecret))
            return false;

        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(configured),
            Encoding.UTF8.GetBytes(providedSecret.Trim()));
    }

    public async Task ProcessWebhookUpdateAsync(JsonElement update, CancellationToken ct = default)
    {
        var map = await LoadTelegramSettingsMapAsync(ct);
        await HandleUpdateInternalAsync(update, map, sendSourceReply: true, ct);

        await UpsertSettingAsync(KeyLastWebhookAt, DateTime.UtcNow.ToString("O"), "Last received Telegram webhook timestamp", ct);
        await UpsertSettingAsync(KeyLastWebhookError, string.Empty, "Last Telegram webhook error message", ct);
        await _db.SaveChangesAsync(ct);
    }

    private enum UpdateOutcome { Skipped, Imported, Updated }

    private async Task<UpdateOutcome> HandleUpdateInternalAsync(
        JsonElement update, Dictionary<string, PlatformSetting> map, bool sendSourceReply, CancellationToken ct)
    {
        if (!TryExtractMessage(update, out var msg))
            return UpdateOutcome.Skipped;

        if (!msg.TryGetProperty("chat", out var chat) || !chat.TryGetProperty("id", out var chatIdProp) || !chatIdProp.TryGetInt64(out var chatId))
            return UpdateOutcome.Skipped;

        var chatType = chat.TryGetProperty("type", out var ctProp) ? (ctProp.GetString() ?? string.Empty) : string.Empty;
        var messageId = msg.TryGetProperty("message_id", out var midProp) && midProp.TryGetInt32(out var mid) ? mid : 0;
        var botToken = GetSetting(map, KeyBotToken);

        // 1. Handle user /start <encryptedToken> request in private bot DM
        if (string.Equals(chatType, "private", StringComparison.OrdinalIgnoreCase) &&
            msg.TryGetProperty("text", out var textProp))
        {
            var text = textProp.GetString()?.Trim() ?? string.Empty;
            if (text.StartsWith("/start", StringComparison.OrdinalIgnoreCase))
            {
                await HandleBotStartCommandAsync(chatId, text, botToken, map, ct);
                return UpdateOutcome.Skipped;
            }
        }

        // 2. Capture uploaded file (or reply icon photo) from configured Source Group / Channel
        var configuredGroupRaw = GetSetting(map, KeySourceGroupId);
        if (!long.TryParse(configuredGroupRaw, out var configuredGroupId) || chatId != configuredGroupId)
            return UpdateOutcome.Skipped;

        if (msg.TryGetProperty("reply_to_message", out var replyProp) &&
            replyProp.ValueKind == JsonValueKind.Object &&
            replyProp.TryGetProperty("message_id", out var replyMidProp) &&
            replyMidProp.TryGetInt32(out var replyMessageId) &&
            TryExtractLargestPhotoFileId(msg, out var replyPhotoFileId))
        {
            var replyTarget = await _db.TelegramSourceFiles
                .Include(x => x.Application)
                .FirstOrDefaultAsync(x => x.TelegramChatId == chatId && x.TelegramMessageId == replyMessageId, ct);

            if (replyTarget is not null)
            {
                replyTarget.ThumbnailFileId = Truncate(replyPhotoFileId, 500);
                var (photoUrl, _) = await TryExtractIconFromTelegramAsync(replyTarget, botToken, ct);
                if (!string.IsNullOrWhiteSpace(photoUrl))
                {
                    replyTarget.IconUrl = photoUrl;
                    if (replyTarget.Application is not null &&
                        (string.IsNullOrWhiteSpace(replyTarget.Application.LogoUrl) ||
                         replyTarget.Application.LogoUrl.EndsWith(".svg", StringComparison.OrdinalIgnoreCase)))
                    {
                        replyTarget.Application.LogoUrl = photoUrl;
                        replyTarget.Application.UpdatedAt = DateTime.UtcNow;
                    }
                }
                replyTarget.UpdatedAt = DateTime.UtcNow;
                await _db.SaveChangesAsync(ct);
                return UpdateOutcome.Updated;
            }
        }

        if (!TryExtractMediaFile(msg, out var fileId, out var uniqueId, out var fileName, out var mimeType, out var fileSize, out var thumbFileId))
            return UpdateOutcome.Skipped;

        var caption = msg.TryGetProperty("caption", out var capProp) ? Truncate(capProp.GetString(), 1000) : null;
        var uploadedBy = ExtractUploaderName(msg, chat);
        var username = CleanUsername(GetSetting(map, KeyBotUsername));
        var encSecret = GetSetting(map, KeyEncryptionSecret);
        if (string.IsNullOrWhiteSpace(encSecret))
        {
            (_, encSecret) = await EnsureSecretsExistAsync(ct);
        }

        var existing = await _db.TelegramSourceFiles
            .Include(x => x.Application)
            .FirstOrDefaultAsync(x =>
                (x.TelegramChatId == chatId && x.TelegramMessageId == messageId) ||
                x.TelegramFileUniqueId == uniqueId, ct);

        if (existing is not null)
        {
            existing.TelegramFileId = fileId;
            existing.FileName = Truncate(fileName, 300) ?? existing.FileName;
            existing.MimeType = Truncate(mimeType, 150);
            existing.FileSizeBytes = fileSize;
            existing.Caption = caption;
            if (!string.IsNullOrWhiteSpace(thumbFileId))
                existing.ThumbnailFileId = Truncate(thumbFileId, 500);
            if (string.IsNullOrWhiteSpace(existing.EncryptedToken))
                existing.EncryptedToken = EncryptSourceId(existing.Id, encSecret);
            existing.BotDeepLink = BuildDeepLink(username, existing.EncryptedToken);
            if (string.IsNullOrWhiteSpace(existing.IconUrl) && !string.IsNullOrWhiteSpace(botToken))
            {
                var (autoIcon, _) = await TryExtractIconFromTelegramAsync(existing, botToken, ct);
                if (!string.IsNullOrWhiteSpace(autoIcon))
                    existing.IconUrl = autoIcon;
            }
            existing.UpdatedAt = DateTime.UtcNow;

            await _db.SaveChangesAsync(ct);
            return UpdateOutcome.Updated;
        }

        var matchedApp = await ResolveApplicationFromCaptionAsync(caption, ct);

        var entity = new TelegramSourceFile
        {
            TelegramChatId = chatId,
            TelegramMessageId = messageId,
            TelegramFileId = Truncate(fileId, 500) ?? string.Empty,
            TelegramFileUniqueId = Truncate(uniqueId, 200) ?? string.Empty,
            FileName = Truncate(fileName, 300) ?? $"file-{messageId}",
            MimeType = Truncate(mimeType, 150),
            FileSizeBytes = fileSize,
            Caption = caption,
            UploadedBy = Truncate(uploadedBy, 160),
            ApplicationId = matchedApp?.Id,
            EncryptedToken = $"pending-{Guid.NewGuid():N}",
            BotDeepLink = string.Empty,
            ThumbnailFileId = Truncate(thumbFileId, 500),
            IsActive = true
        };

        await _db.TelegramSourceFiles.AddAsync(entity, ct);
        await _db.SaveChangesAsync(ct);

        entity.EncryptedToken = EncryptSourceId(entity.Id, encSecret);
        entity.BotDeepLink = BuildDeepLink(username, entity.EncryptedToken);

        if (!string.IsNullOrWhiteSpace(botToken))
        {
            var (autoIcon, _) = await TryExtractIconFromTelegramAsync(entity, botToken, ct);
            if (!string.IsNullOrWhiteSpace(autoIcon))
                entity.IconUrl = autoIcon;
        }

        if (matchedApp is not null && !string.IsNullOrWhiteSpace(entity.BotDeepLink))
        {
            matchedApp.PublishMethod = "ExternalUrl";
            matchedApp.ExternalDownloadUrl = entity.BotDeepLink;
            if (fileSize > 0)
            {
                matchedApp.SizeBytes = fileSize;
                matchedApp.ApplicationSize = FormatSize(fileSize);
            }
            if (!string.IsNullOrWhiteSpace(entity.IconUrl) &&
                (string.IsNullOrWhiteSpace(matchedApp.LogoUrl) || matchedApp.LogoUrl.EndsWith(".svg", StringComparison.OrdinalIgnoreCase)))
            {
                matchedApp.LogoUrl = entity.IconUrl;
            }
            matchedApp.UpdatedAt = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync(ct);

        var notify = string.Equals(GetSetting(map, KeyNotifyInSourceGroup), "true", StringComparison.OrdinalIgnoreCase);
        if (sendSourceReply && notify && !string.IsNullOrWhiteSpace(botToken) && !string.IsNullOrWhiteSpace(entity.BotDeepLink))
        {
            var replyText = matchedApp is not null
                ? $"SolidBuilds Vault #{entity.Id} saved & linked to {matchedApp.Name} (#{matchedApp.Id})\nLink: {entity.BotDeepLink}"
                : $"SolidBuilds Vault #{entity.Id} saved: {entity.FileName}\nLink: {entity.BotDeepLink}";
            await _telegram.SendMessageAsync(botToken, chatId, replyText, messageId > 0 ? messageId : null, ct);
        }

        return UpdateOutcome.Imported;
    }

    private async Task HandleBotStartCommandAsync(
        long chatId, string text, string botToken, Dictionary<string, PlatformSetting> map, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(botToken))
            return;

        var spaceIdx = text.IndexOf(' ');
        var payload = spaceIdx >= 0 ? text[(spaceIdx + 1)..].Trim() : string.Empty;

        if (string.IsNullOrWhiteSpace(payload))
        {
            await _telegram.SendMessageAsync(
                botToken,
                chatId,
                "Welcome to the SolidBuilds Download Bot. Open a download link from the marketplace to fetch its application package.",
                null,
                ct);
            return;
        }

        var encSecret = GetSetting(map, KeyEncryptionSecret);
        if (!TryDecryptSourceId(payload, encSecret, out var sourceFileId))
        {
            await _telegram.SendMessageAsync(
                botToken,
                chatId,
                "Invalid or corrupted download link. Please open a fresh link from SolidBuilds Marketplace.",
                null,
                ct);
            return;
        }

        var sourceFile = await _db.TelegramSourceFiles
            .Include(x => x.Application)
            .FirstOrDefaultAsync(x => x.Id == sourceFileId, ct);

        if (sourceFile is null || !sourceFile.IsActive)
        {
            await _telegram.SendMessageAsync(
                botToken,
                chatId,
                "This download link is no longer active or the file was removed.",
                null,
                ct);
            return;
        }

        var app = sourceFile.Application;
        var captionLines = new List<string>();
        if (app is not null)
        {
            var modSuffix = !string.IsNullOrWhiteSpace(app.ModTag) ? $" [{app.ModTag}]" : string.Empty;
            captionLines.Add($"{app.Name} v{app.CurrentVersion}{modSuffix}");
        }
        captionLines.Add($"{sourceFile.FileName} ({FormatSize(sourceFile.FileSizeBytes)})");
        captionLines.Add("Delivered via SolidBuilds Marketplace");

        var (sent, sendErr) = await _telegram.SendDocumentAsync(
            botToken,
            chatId,
            sourceFile.TelegramFileId,
            string.Join("\n", captionLines),
            ct);

        if (!sent)
        {
            await _telegram.SendMessageAsync(
                botToken,
                chatId,
                $"Unable to deliver package right now: {sendErr ?? "Telegram error"}.",
                null,
                ct);
            return;
        }

        sourceFile.DownloadCount += 1;
        sourceFile.LastDownloadedAt = DateTime.UtcNow;
        if (app is not null)
            app.TotalDownloads += 1;

        await _db.SaveChangesAsync(ct);
    }

    public static string EncryptSourceId(long sourceFileId, string secret)
    {
        Span<byte> plaintext = stackalloc byte[13];
        plaintext[0] = 1;
        BinaryPrimitives.WriteInt64LittleEndian(plaintext[1..9], sourceFileId);
        RandomNumberGenerator.Fill(plaintext[9..13]);

        Span<byte> nonce = stackalloc byte[12];
        RandomNumberGenerator.Fill(nonce);

        var keyBytes = SHA256.HashData(Encoding.UTF8.GetBytes(secret));
        Span<byte> cipher = stackalloc byte[13];
        Span<byte> tag = stackalloc byte[16];

        using var aes = new AesGcm(keyBytes, 16);
        aes.Encrypt(nonce, plaintext, cipher, tag);

        var package = new byte[12 + 13 + 16];
        nonce.CopyTo(package.AsSpan(0, 12));
        cipher.CopyTo(package.AsSpan(12, 13));
        tag.CopyTo(package.AsSpan(25, 16));

        return Convert.ToBase64String(package).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    public static bool TryDecryptSourceId(string token, string secret, out int sourceFileId)
    {
        sourceFileId = 0;
        if (string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(secret) || token.Length > 64)
            return false;

        try
        {
            var base64 = token.Trim().Replace('-', '+').Replace('_', '/');
            switch (base64.Length % 4)
            {
                case 2: base64 += "=="; break;
                case 3: base64 += "="; break;
                case 1: return false;
            }

            var package = Convert.FromBase64String(base64);
            if (package.Length != 41)
                return false;

            var keyBytes = SHA256.HashData(Encoding.UTF8.GetBytes(secret));
            Span<byte> plaintext = stackalloc byte[13];
            using var aes = new AesGcm(keyBytes, 16);
            aes.Decrypt(
                package.AsSpan(0, 12),
                package.AsSpan(12, 13),
                package.AsSpan(25, 16),
                plaintext);

            if (plaintext[0] != 1)
                return false;

            var id64 = BinaryPrimitives.ReadInt64LittleEndian(plaintext[1..9]);
            if (id64 <= 0 || id64 > int.MaxValue)
                return false;

            sourceFileId = (int)id64;
            return true;
        }
        catch (Exception ex) when (ex is FormatException or CryptographicException or ArgumentException)
        {
            return false;
        }
    }

    private async Task<Domain.Entities.Application?> ResolveApplicationFromCaptionAsync(string? caption, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(caption))
            return null;

        var m = CaptionAppHintRegex().Match(caption);
        if (m.Success && int.TryParse(m.Groups[1].Value, out var appId) && appId > 0)
            return await _db.Applications.FirstOrDefaultAsync(a => a.Id == appId, ct);

        return null;
    }

    private async Task RefreshDeepLinksAsync(string cleanUsername, CancellationToken ct)
    {
        var files = await _db.TelegramSourceFiles
            .Include(x => x.Application)
            .ToListAsync(ct);

        if (files.Count == 0) return;

        foreach (var file in files)
        {
            var nextLink = BuildDeepLink(cleanUsername, file.EncryptedToken);
            if (!string.Equals(file.BotDeepLink, nextLink, StringComparison.Ordinal))
            {
                var oldLink = file.BotDeepLink;
                file.BotDeepLink = nextLink;
                file.UpdatedAt = DateTime.UtcNow;
                if (file.Application is not null &&
                    !string.IsNullOrWhiteSpace(nextLink) &&
                    (string.Equals(file.Application.ExternalDownloadUrl, oldLink, StringComparison.Ordinal) ||
                     (file.Application.ExternalDownloadUrl ?? string.Empty).Contains(file.EncryptedToken, StringComparison.Ordinal)))
                {
                    file.Application.ExternalDownloadUrl = nextLink;
                }
            }
        }

        await _db.SaveChangesAsync(ct);
    }

    private async Task<Dictionary<string, PlatformSetting>> LoadTelegramSettingsMapAsync(CancellationToken ct)
    {
        var rows = await _db.PlatformSettings
            .Where(s => s.SettingKey.StartsWith("Telegram."))
            .ToListAsync(ct);
        return rows.ToDictionary(s => s.SettingKey, s => s);
    }

    private async Task<string> GetSettingValueAsync(string key, CancellationToken ct)
    {
        return await _db.PlatformSettings
            .Where(s => s.SettingKey == key)
            .Select(s => s.SettingValue)
            .FirstOrDefaultAsync(ct) ?? string.Empty;
    }

    private async Task UpsertSettingAsync(string key, string value, string desc, CancellationToken ct)
    {
        var setting = await _db.PlatformSettings.FirstOrDefaultAsync(s => s.SettingKey == key, ct);
        if (setting is null)
        {
            await _db.PlatformSettings.AddAsync(new PlatformSetting
            {
                SettingKey = key,
                SettingValue = value,
                Category = "Telegram",
                Description = desc
            }, ct);
        }
        else
        {
            setting.SettingValue = value;
            setting.UpdatedAt = DateTime.UtcNow;
        }
    }

    private async Task<(string WebhookSecret, string EncryptionSecret)> EnsureSecretsExistAsync(CancellationToken ct)
    {
        var webhookSecret = await GetSettingValueAsync(KeyWebhookSecret, ct);
        if (string.IsNullOrWhiteSpace(webhookSecret))
        {
            webhookSecret = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
            await UpsertSettingAsync(KeyWebhookSecret, webhookSecret, "Secret header token verifying incoming Telegram webhooks", ct);
        }

        var encSecret = await GetSettingValueAsync(KeyEncryptionSecret, ct);
        if (string.IsNullOrWhiteSpace(encSecret))
        {
            encSecret = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
            await UpsertSettingAsync(KeyEncryptionSecret, encSecret, "AES-256-GCM key protecting ?start= payload tokens", ct);
        }

        await _db.SaveChangesAsync(ct);
        return (webhookSecret, encSecret);
    }

    private async Task LogAdminAsync(int adminUserId, string action, string entityId, string details, CancellationToken ct)
    {
        var adminName = await _db.Users
            .Where(u => u.Id == adminUserId)
            .Select(u => u.FullName)
            .FirstOrDefaultAsync(ct) ?? "Administrator";

        await _db.AdminActivityLogs.AddAsync(new AdminActivityLog
        {
            AdminUserId = adminUserId,
            AdminName = adminName,
            Action = action,
            EntityType = "TelegramSourceFile",
            EntityId = entityId,
            Details = details,
            IpAddress = _ctx.GetIpAddress()
        }, ct);
        await _db.SaveChangesAsync(ct);
    }

    private static bool TryExtractMessage(JsonElement update, out JsonElement message)
    {
        foreach (var prop in new[] { "message", "channel_post", "edited_message", "edited_channel_post" })
        {
            if (update.TryGetProperty(prop, out message) && message.ValueKind == JsonValueKind.Object)
                return true;
        }
        message = default;
        return false;
    }

    private static bool TryExtractMediaFile(
        JsonElement message, out string fileId, out string uniqueId, out string fileName, out string? mimeType, out long fileSize, out string? thumbnailFileId)
    {
        fileId = string.Empty;
        uniqueId = string.Empty;
        fileName = string.Empty;
        mimeType = null;
        fileSize = 0;
        thumbnailFileId = null;

        foreach (var kind in new[] { "document", "video", "audio" })
        {
            if (message.TryGetProperty(kind, out var doc) && doc.ValueKind == JsonValueKind.Object)
            {
                fileId = doc.TryGetProperty("file_id", out var fi) ? (fi.GetString() ?? string.Empty) : string.Empty;
                uniqueId = doc.TryGetProperty("file_unique_id", out var ui) ? (ui.GetString() ?? string.Empty) : string.Empty;
                fileName = doc.TryGetProperty("file_name", out var fn) ? (fn.GetString() ?? string.Empty) : string.Empty;
                mimeType = doc.TryGetProperty("mime_type", out var mt) ? mt.GetString() : null;
                fileSize = doc.TryGetProperty("file_size", out var fs) && fs.TryGetInt64(out var sizeVal) ? sizeVal : 0;

                if (doc.TryGetProperty("thumbnail", out var thumb) && thumb.ValueKind == JsonValueKind.Object &&
                    thumb.TryGetProperty("file_id", out var tfi))
                {
                    thumbnailFileId = tfi.GetString();
                }
                else if (doc.TryGetProperty("thumb", out var legacyThumb) && legacyThumb.ValueKind == JsonValueKind.Object &&
                    legacyThumb.TryGetProperty("file_id", out var ltfi))
                {
                    thumbnailFileId = ltfi.GetString();
                }

                if (string.IsNullOrWhiteSpace(fileName))
                {
                    var ext = kind == "video" ? ".mp4" : kind == "audio" ? ".mp3" : ".bin";
                    fileName = $"telegram-{kind}-{(string.IsNullOrEmpty(uniqueId) ? "file" : uniqueId[..Math.Min(8, uniqueId.Length)])}{ext}";
                }

                return !string.IsNullOrWhiteSpace(fileId) && !string.IsNullOrWhiteSpace(uniqueId);
            }
        }

        return false;
    }

    private static bool TryExtractLargestPhotoFileId(JsonElement message, out string fileId)
    {
        fileId = string.Empty;
        if (!message.TryGetProperty("photo", out var photos) || photos.ValueKind != JsonValueKind.Array)
            return false;

        long bestSize = -1;
        foreach (var item in photos.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var fid = item.TryGetProperty("file_id", out var f) ? f.GetString() : null;
            var sz = item.TryGetProperty("file_size", out var s) && s.TryGetInt64(out var val) ? val : 0;
            if (!string.IsNullOrWhiteSpace(fid) && sz >= bestSize)
            {
                bestSize = sz;
                fileId = fid!;
            }
        }
        return !string.IsNullOrWhiteSpace(fileId);
    }

    private async Task<(string? IconUrl, string? FailureReason)> TryExtractIconFromTelegramAsync(
        TelegramSourceFile file, string botToken, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(botToken))
            return (null, "Telegram Bot Token is not configured.");

        // 1. Prefer attached Telegram thumbnail / reply photo (always tiny & works even on 80MB+ APKs)
        if (!string.IsNullOrWhiteSpace(file.ThumbnailFileId))
        {
            var (ok, filePath, _, err) = await _telegram.GetFileAsync(botToken, file.ThumbnailFileId, ct);
            if (ok && !string.IsNullOrWhiteSpace(filePath))
            {
                var (dlOk, bytes, dlErr) = await _telegram.DownloadFileAsync(botToken, filePath, ct);
                if (dlOk && bytes is { Length: > 0 })
                {
                    var ext = Path.GetExtension(filePath);
                    if (string.IsNullOrWhiteSpace(ext)) ext = ".jpg";
                    await using var ms = new MemoryStream(bytes);
                    try
                    {
                        var url = await _storage.SaveMediaFileAsync(ms, $"tg-thumb-{file.Id}{ext}", "logos", ct);
                        return (url, null);
                    }
                    catch (Exception ex)
                    {
                        return (null, ex.Message);
                    }
                }
                if (!string.IsNullOrWhiteSpace(dlErr)) return (null, dlErr);
            }
        }

        // 2. For APKs within Telegram Cloud Bot API's 20 MB getFile cap, download & extract launcher PNG/WEBP directly
        if (!file.FileName.EndsWith(".apk", StringComparison.OrdinalIgnoreCase))
            return (null, "Only .apk packages or files with an attached Telegram thumbnail support automatic icon extraction.");

        if (file.FileSizeBytes > MaxTelegramBotApiDownloadBytes)
        {
            return (null,
                $"Telegram Cloud Bot API limits getFile downloads to 20 MB ({FormatSize(file.FileSizeBytes)} is too large). Reply to this APK in your Source Group with an icon image or use 'From .apk' in Admin to extract the icon locally in your browser without uploading the APK.");
        }

        var (apkOk, apkPath, reportedSize, apkErr) = await _telegram.GetFileAsync(botToken, file.TelegramFileId, ct);
        if (!apkOk || string.IsNullOrWhiteSpace(apkPath))
            return (null, apkErr ?? "Telegram getFile failed for this package.");

        if (reportedSize is > MaxTelegramBotApiDownloadBytes)
            return (null, "File exceeds Telegram Cloud Bot API 20 MB limit.");

        var (bytesOk, apkBytes, downloadErr) = await _telegram.DownloadFileAsync(botToken, apkPath, ct);
        if (!bytesOk || apkBytes is null || apkBytes.Length == 0)
            return (null, downloadErr ?? "Could not download APK from Telegram Bot API.");

        await using var apkMs = new MemoryStream(apkBytes);
        var logoUrl = await _storage.ExtractLogoFromApkAsync(apkMs, file.FileName, ct);
        return logoUrl is not null
            ? (logoUrl, null)
            : (null, "No raster launcher icon (ic_launcher.png/.webp) found inside APK resources.");
    }

    private static void DiscoverChatFromUpdate(JsonElement update, Dictionary<long, TelegramDiscoveredChatDto> chatsById)
    {
        if (!TryExtractMessage(update, out var msg)) return;
        if (!msg.TryGetProperty("chat", out var chat) || !chat.TryGetProperty("id", out var idProp) || !idProp.TryGetInt64(out var chatId))
            return;

        var type = chat.TryGetProperty("type", out var tp) ? (tp.GetString() ?? "unknown") : "unknown";
        var title = chat.TryGetProperty("title", out var tt)
            ? tt.GetString()
            : chat.TryGetProperty("username", out var un) ? $"@{un.GetString()}" : chatId.ToString();

        chatsById[chatId] = new TelegramDiscoveredChatDto
        {
            ChatId = chatId.ToString(),
            Title = title ?? chatId.ToString(),
            ChatType = type
        };
    }

    private static string ExtractUploaderName(JsonElement message, JsonElement chat)
    {
        if (message.TryGetProperty("from", out var from) && from.ValueKind == JsonValueKind.Object)
        {
            if (from.TryGetProperty("username", out var u) && !string.IsNullOrWhiteSpace(u.GetString()))
                return $"@{u.GetString()}";
            var fn = from.TryGetProperty("first_name", out var f) ? f.GetString() : string.Empty;
            var ln = from.TryGetProperty("last_name", out var l) ? l.GetString() : string.Empty;
            var combined = $"{fn} {ln}".Trim();
            if (!string.IsNullOrEmpty(combined)) return combined;
        }
        if (chat.TryGetProperty("title", out var t) && !string.IsNullOrWhiteSpace(t.GetString()))
            return t.GetString()!;
        return "Source Group";
    }

    private static string GetSetting(Dictionary<string, PlatformSetting> map, string key)
        => map.TryGetValue(key, out var s) ? s.SettingValue : string.Empty;

    private static string CleanUsername(string? username)
        => string.IsNullOrWhiteSpace(username) ? string.Empty : username.Trim().TrimStart('@');

    private static string BuildDeepLink(string cleanUsername, string encryptedToken)
        => string.IsNullOrWhiteSpace(cleanUsername) || string.IsNullOrWhiteSpace(encryptedToken)
            ? string.Empty
            : $"https://t.me/{cleanUsername}?start={encryptedToken}";

    private static string BuildWebhookUrl(string publicApiBaseUrl, string? edgeWebhookUrl)
        => !string.IsNullOrWhiteSpace(edgeWebhookUrl)
            ? edgeWebhookUrl.Trim()
            : $"{publicApiBaseUrl.TrimEnd('/')}/api/telegram/webhook";

    private static string MaskToken(string token)
    {
        if (string.IsNullOrWhiteSpace(token)) return string.Empty;
        if (token.Length <= 12) return "****";
        return $"{token[..Math.Min(8, token.Length)]}****{token[^4..]}";
    }

    private static string? Truncate(string? value, int maxLen)
        => string.IsNullOrWhiteSpace(value) ? null : (value.Length <= maxLen ? value : value[..maxLen]);

    private static string FormatSize(long bytes)
    {
        if (bytes <= 0) return "0 B";
        if (bytes >= 1024L * 1024 * 1024) return $"{bytes / (1024.0 * 1024 * 1024):0.##} GB";
        if (bytes >= 1024 * 1024) return $"{bytes / (1024.0 * 1024):0.#} MB";
        if (bytes >= 1024) return $"{bytes / 1024.0:0.#} KB";
        return $"{bytes} B";
    }

    private static TelegramSourceFileDto MapDto(TelegramSourceFile f) => new()
    {
        Id = f.Id,
        TelegramChatId = f.TelegramChatId.ToString(),
        TelegramMessageId = f.TelegramMessageId,
        TelegramFileId = f.TelegramFileId,
        TelegramFileUniqueId = f.TelegramFileUniqueId,
        FileName = f.FileName,
        MimeType = f.MimeType,
        FileSizeBytes = f.FileSizeBytes,
        FormattedSize = FormatSize(f.FileSizeBytes),
        Caption = f.Caption,
        UploadedBy = f.UploadedBy,
        ApplicationId = f.ApplicationId,
        ApplicationName = f.Application?.Name,
        ApplicationSlug = f.Application?.Slug,
        ApplicationVersion = f.Application?.CurrentVersion,
        EncryptedToken = f.EncryptedToken,
        BotDeepLink = f.BotDeepLink,
        IconUrl = f.IconUrl,
        HasTelegramThumbnail = !string.IsNullOrWhiteSpace(f.ThumbnailFileId),
        CanExtractViaBotApi = !string.IsNullOrWhiteSpace(f.ThumbnailFileId) ||
            (f.FileName.EndsWith(".apk", StringComparison.OrdinalIgnoreCase) &&
             f.FileSizeBytes > 0 &&
             f.FileSizeBytes <= MaxTelegramBotApiDownloadBytes),
        DownloadCount = f.DownloadCount,
        LastDownloadedAt = f.LastDownloadedAt,
        IsActive = f.IsActive,
        CreatedAt = f.CreatedAt
    };
}
