using System.Net.Http.Json;
using System.Text.Json;
using AppStore.Application.Interfaces;

namespace AppStore.Infrastructure.Services;

public class TelegramHttpClient : ITelegramApiClient
{
    private readonly HttpClient _http;

    public TelegramHttpClient(HttpClient http)
    {
        _http = http;
        _http.Timeout = TimeSpan.FromSeconds(30);
    }

    public async Task<(bool Ok, string? Username, string? FirstName, bool? CanReadAllGroupMessages, string? Error)> GetMeAsync(
        string botToken, CancellationToken ct = default)
    {
        var (ok, result, err) = await CallTelegramAsync(botToken, "getMe", null, ct);
        if (!ok || !result.HasValue)
            return (false, null, null, null, err);

        var r = result.Value;
        var username = r.TryGetProperty("username", out var u) ? u.GetString() : null;
        var firstName = r.TryGetProperty("first_name", out var f) ? f.GetString() : null;
        bool? canReadAll = r.TryGetProperty("can_read_all_group_messages", out var c) && c.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? c.GetBoolean()
            : null;

        return (true, username, firstName, canReadAll, null);
    }

    public async Task<(bool Ok, string? Url, int PendingCount, string? LastErrorMessage, string? Error)> GetWebhookInfoAsync(
        string botToken, CancellationToken ct = default)
    {
        var (ok, result, err) = await CallTelegramAsync(botToken, "getWebhookInfo", null, ct);
        if (!ok || !result.HasValue)
            return (false, null, 0, null, err);

        var r = result.Value;
        var url = r.TryGetProperty("url", out var u) ? u.GetString() : null;
        var pending = r.TryGetProperty("pending_update_count", out var p) && p.TryGetInt32(out var pv) ? pv : 0;
        var lastErr = r.TryGetProperty("last_error_message", out var e) ? e.GetString() : null;
        return (true, url, pending, lastErr, null);
    }

    public async Task<(bool Ok, string? Error)> SetWebhookAsync(
        string botToken, string webhookUrl, string secretToken, CancellationToken ct = default)
    {
        var payload = new Dictionary<string, object?>
        {
            ["url"] = webhookUrl,
            ["secret_token"] = secretToken,
            ["allowed_updates"] = new[] { "message", "channel_post", "edited_message", "edited_channel_post" }
        };
        var (ok, _, err) = await CallTelegramAsync(botToken, "setWebhook", payload, ct);
        return (ok, err);
    }

    public async Task<(bool Ok, IReadOnlyList<JsonElement> Updates, string? Error)> GetUpdatesAsync(
        string botToken, long? offset, CancellationToken ct = default)
    {
        var payload = new Dictionary<string, object?>
        {
            ["limit"] = 100,
            ["timeout"] = 0,
            ["allowed_updates"] = new[] { "message", "channel_post", "edited_message", "edited_channel_post" }
        };
        if (offset.HasValue && offset.Value > 0)
            payload["offset"] = offset.Value;

        var (ok, result, err) = await CallTelegramAsync(botToken, "getUpdates", payload, ct);
        if (!ok || !result.HasValue || result.Value.ValueKind != JsonValueKind.Array)
            return (false, Array.Empty<JsonElement>(), err);

        var list = new List<JsonElement>();
        foreach (var item in result.Value.EnumerateArray())
            list.Add(item.Clone());

        return (true, list, null);
    }

    public async Task<(bool Ok, string? FilePath, long? FileSize, string? Error)> GetFileAsync(
        string botToken, string fileId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(fileId))
            return (false, null, null, "Telegram file_id is required.");

        var (ok, result, err) = await CallTelegramAsync(botToken, "getFile", new { file_id = fileId.Trim() }, ct);
        if (!ok || !result.HasValue)
            return (false, null, null, err);

        var r = result.Value;
        var path = r.TryGetProperty("file_path", out var fp) ? fp.GetString() : null;
        long? size = r.TryGetProperty("file_size", out var fs) && fs.TryGetInt64(out var s) ? s : null;
        return !string.IsNullOrWhiteSpace(path)
            ? (true, path, size, null)
            : (false, null, size, "Telegram getFile response did not include a file_path.");
    }

    public async Task<(bool Ok, byte[]? Bytes, string? Error)> DownloadFileAsync(
        string botToken, string filePath, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(botToken) || string.IsNullOrWhiteSpace(filePath))
            return (false, null, "Bot token and file path are required.");

        const long maxBytes = 25L * 1024 * 1024;
        var url = $"https://api.telegram.org/file/bot{botToken.Trim()}/{filePath.TrimStart('/')}";
        try
        {
            using var res = await _http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct);
            if (!res.IsSuccessStatusCode)
                return (false, null, $"Telegram file download failed ({(int)res.StatusCode}).");

            if (res.Content.Headers.ContentLength is long len && len > maxBytes)
                return (false, null, "File exceeds Telegram Cloud Bot API 20 MB download limit.");

            await using var stream = await res.Content.ReadAsStreamAsync(ct);
            using var ms = new MemoryStream();
            var buffer = new byte[65536];
            long total = 0;
            int read;
            while ((read = await stream.ReadAsync(buffer, ct)) > 0)
            {
                total += read;
                if (total > maxBytes)
                    return (false, null, "File exceeds Telegram Cloud Bot API 20 MB download limit.");
                await ms.WriteAsync(buffer.AsMemory(0, read), ct);
            }
            return (true, ms.ToArray(), null);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return (false, null, ex.Message);
        }
    }

    public async Task<(bool Ok, string? Error)> SendDocumentAsync(
        string botToken, long chatId, string fileId, string? caption, CancellationToken ct = default)
    {
        var payload = new Dictionary<string, object?>
        {
            ["chat_id"] = chatId,
            ["document"] = fileId,
            ["protect_content"] = false
        };
        if (!string.IsNullOrWhiteSpace(caption))
            payload["caption"] = caption;

        var (ok, _, err) = await CallTelegramAsync(botToken, "sendDocument", payload, ct);
        return (ok, err);
    }

    public async Task<(bool Ok, string? Error)> SendMessageAsync(
        string botToken, long chatId, string text, int? replyToMessageId = null, CancellationToken ct = default)
    {
        var payload = new Dictionary<string, object?>
        {
            ["chat_id"] = chatId,
            ["text"] = text,
            ["disable_web_page_preview"] = true
        };
        if (replyToMessageId.HasValue)
            payload["reply_to_message_id"] = replyToMessageId.Value;

        var (ok, _, err) = await CallTelegramAsync(botToken, "sendMessage", payload, ct);
        return (ok, err);
    }

    private async Task<(bool Ok, JsonElement? Result, string? Error)> CallTelegramAsync(
        string botToken, string method, object? body, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(botToken))
            return (false, null, "Telegram Bot Token is not configured.");

        var endpoint = $"https://api.telegram.org/bot{botToken.Trim()}/{method}";
        try
        {
            using var res = body is null
                ? await _http.GetAsync(endpoint, ct)
                : await _http.PostAsJsonAsync(endpoint, body, ct);

            var raw = await res.Content.ReadAsStringAsync(ct);
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;
            var ok = root.TryGetProperty("ok", out var okProp) && okProp.ValueKind == JsonValueKind.True;
            var desc = root.TryGetProperty("description", out var d) ? d.GetString() : null;

            if (!ok)
                return (false, null, desc ?? $"Telegram API error ({(int)res.StatusCode}).");

            JsonElement? result = root.TryGetProperty("result", out var r) ? r.Clone() : null;
            return (true, result, null);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return (false, null, ex.Message);
        }
    }
}
