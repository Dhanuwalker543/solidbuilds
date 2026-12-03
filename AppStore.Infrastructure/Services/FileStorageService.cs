using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using AppStore.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace AppStore.Infrastructure.Services;

public class FileStorageService : IFileStorageService
{
    private static readonly HashSet<string> AllowedAppExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".zip", ".exe", ".msi", ".dmg", ".pkg", ".apk", ".deb", ".rpm", ".appimage", ".tar", ".gz"
    };

    private static readonly HashSet<string> AllowedImageExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".png", ".jpg", ".jpeg", ".webp", ".svg"
    };

    private static readonly HashSet<string> AllowedSupportExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".png", ".jpg", ".jpeg", ".webp", ".pdf", ".txt", ".log", ".zip"
    };

    private const long MaxAppSizeBytes = 250L * 1024 * 1024; // 250 MB
    private const long MaxDbAssetBytes = 100L * 1024 * 1024; // 100 MB persisted in DB
    private const int ChunkSizeBytes = 4 * 1024 * 1024; // 4 MB chunks keep RAM & Postgres TXs small
    private const string ChunkManifestPrefix = "CHUNKED_V1:";
    private const string ChunkKeySeparator = "::part=";
    private const long MaxImageSizeBytes = 10L * 1024 * 1024; // 10 MB

    private readonly string _storageRoot;
    private readonly IServiceScopeFactory? _scopeFactory;

    public FileStorageService(IConfiguration configuration, IServiceScopeFactory? scopeFactory = null)
    {
        _scopeFactory = scopeFactory;
        var configured = configuration["Storage:RootPath"];
        _storageRoot = string.IsNullOrWhiteSpace(configured)
            ? Path.Combine(Directory.GetCurrentDirectory(), "Storage")
            : Path.GetFullPath(configured);

        Directory.CreateDirectory(Path.Combine(_storageRoot, "Applications"));
        Directory.CreateDirectory(Path.Combine(_storageRoot, "Media", "logos"));
        Directory.CreateDirectory(Path.Combine(_storageRoot, "Media", "banners"));
        Directory.CreateDirectory(Path.Combine(_storageRoot, "Media", "screenshots"));
        Directory.CreateDirectory(Path.Combine(_storageRoot, "Media", "categories"));
        Directory.CreateDirectory(Path.Combine(_storageRoot, "Media", "avatars"));
        Directory.CreateDirectory(Path.Combine(_storageRoot, "Media", "coffee"));
        Directory.CreateDirectory(Path.Combine(_storageRoot, "Support"));
    }

    public string StorageRoot => _storageRoot;

    public bool IsAllowedApplicationExtension(string fileName)
        => AllowedAppExtensions.Contains(Path.GetExtension(fileName));

    public bool IsAllowedImageExtension(string fileName)
        => AllowedImageExtensions.Contains(Path.GetExtension(fileName));

    public async Task<(string RelativePath, string StoredFileName, long SizeBytes, string Sha256Hash)> SaveApplicationBinaryAsync(
        Stream stream, string originalFileName, string contentType, CancellationToken ct = default)
    {
        var ext = Path.GetExtension(originalFileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedAppExtensions.Contains(ext))
            throw new BadRequestException($"Unsupported application file type '{ext}'. Allowed: {string.Join(", ", AllowedAppExtensions)}.");

        var safeName = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        var relativePath = Path.Combine("Applications", safeName);
        var fullPath = Path.Combine(_storageRoot, relativePath);

        long totalBytes = 0;
        using var sha256 = SHA256.Create();
        await using (var fs = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
        {
            var buffer = new byte[81920];
            int read;
            while ((read = await stream.ReadAsync(buffer, 0, buffer.Length, ct)) > 0)
            {
                totalBytes += read;
                if (totalBytes > MaxAppSizeBytes)
                {
                    fs.Close();
                    File.Delete(fullPath);
                    throw new BadRequestException("Application binary exceeds the 250 MB upload limit.");
                }
                sha256.TransformBlock(buffer, 0, read, null, 0);
                await fs.WriteAsync(buffer.AsMemory(0, read), ct);
            }
            sha256.TransformFinalBlock(Array.Empty<byte>(), 0, 0);
        }

        if (totalBytes == 0)
        {
            File.Delete(fullPath);
            throw new BadRequestException("Uploaded application file cannot be empty.");
        }

        var hash = Convert.ToHexString(sha256.Hash!).ToLowerInvariant();
        var storageKey = relativePath.Replace('\\', '/');
        if (totalBytes <= MaxDbAssetBytes)
        {
            var resolvedType = string.IsNullOrWhiteSpace(contentType) ? InferContentType(safeName) : contentType;
            await PersistFileAssetToDbAsync(storageKey, resolvedType, fullPath, totalBytes, ct);
        }
        return (storageKey, safeName, totalBytes, hash);
    }

    public async Task<string> SaveMediaFileAsync(Stream stream, string originalFileName, string folder, CancellationToken ct = default)
    {
        var ext = Path.GetExtension(originalFileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedImageExtensions.Contains(ext))
            throw new BadRequestException($"Unsupported image file type '{ext}'. Allowed: PNG, JPG, JPEG, WEBP, SVG.");

        var cleanFolder = folder.Trim().ToLowerInvariant() switch
        {
            "logos" or "banners" or "screenshots" or "categories" or "avatars" or "coffee" => folder.Trim().ToLowerInvariant(),
            _ => "misc"
        };

        var dir = Path.Combine(_storageRoot, "Media", cleanFolder);
        Directory.CreateDirectory(dir);

        var safeName = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        var fullPath = Path.Combine(dir, safeName);

        long total = 0;
        await using (var fs = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
        {
            var buffer = new byte[81920];
            int read;
            while ((read = await stream.ReadAsync(buffer, 0, buffer.Length, ct)) > 0)
            {
                total += read;
                if (total > MaxImageSizeBytes)
                {
                    fs.Close();
                    File.Delete(fullPath);
                    throw new BadRequestException("Image file exceeds the 10 MB upload limit.");
                }
                await fs.WriteAsync(buffer.AsMemory(0, read), ct);
            }
        }

        var storageKey = $"Media/{cleanFolder}/{safeName}";
        await PersistFileAssetToDbAsync(storageKey, InferContentType(safeName), fullPath, total, ct);
        return $"/storage/{storageKey}";
    }

    public async Task<string?> ExtractLogoFromApkAsync(Stream apkStream, string originalFileName, CancellationToken ct = default)
    {
        if (!Path.GetExtension(originalFileName).Equals(".apk", StringComparison.OrdinalIgnoreCase))
            return null;

        try
        {
            Stream zipSource = apkStream;
            MemoryStream? bufferedStream = null;
            if (!apkStream.CanSeek)
            {
                bufferedStream = new MemoryStream();
                await apkStream.CopyToAsync(bufferedStream, ct);
                bufferedStream.Position = 0;
                zipSource = bufferedStream;
            }
            else
            {
                apkStream.Position = 0;
            }

            using var _ = bufferedStream;
            using var zip = new ZipArchive(zipSource, ZipArchiveMode.Read, leaveOpen: bufferedStream is null);
            var candidates = zip.Entries
                .Where(e =>
                {
                    if (e.Length <= 64 || e.Length > 5 * 1024 * 1024) return false;
                    var p = e.FullName.Replace('\\', '/');
                    if (!p.StartsWith("res/", StringComparison.OrdinalIgnoreCase)) return false;
                    if (p.EndsWith(".9.png", StringComparison.OrdinalIgnoreCase)) return false;
                    return p.EndsWith(".png", StringComparison.OrdinalIgnoreCase)
                        || p.EndsWith(".webp", StringComparison.OrdinalIgnoreCase)
                        || p.EndsWith(".jpg", StringComparison.OrdinalIgnoreCase)
                        || p.EndsWith(".jpeg", StringComparison.OrdinalIgnoreCase);
                })
                .Select(e =>
                {
                    var p = e.FullName.ToLowerInvariant();
                    var score = 0;
                    if (p.Contains("ic_launcher")) score += 1000;
                    else if (p.Contains("app_icon") || p.Contains("launcher")) score += 800;
                    else if (p.Contains("icon") || p.Contains("logo")) score += 500;
                    if (p.Contains("ic_launcher.png") || p.Contains("ic_launcher_foreground")) score += 200;
                    if (p.Contains("round")) score += 50;
                    if (p.Contains("xxxhdpi")) score += 400;
                    else if (p.Contains("xxhdpi")) score += 320;
                    else if (p.Contains("xhdpi")) score += 240;
                    else if (p.Contains("hdpi")) score += 160;
                    else if (p.Contains("mdpi")) score += 80;
                    score += (int)Math.Min(e.Length / 128, 120);
                    return (Entry: e, Score: score);
                })
                .OrderByDescending(x => x.Score)
                .ToList();

            foreach (var item in candidates)
            {
                await using var entryStream = item.Entry.Open();
                using var iconMs = new MemoryStream();
                await entryStream.CopyToAsync(iconMs, ct);
                var bytes = iconMs.ToArray();
                if (!IsValidRasterSignature(bytes)) continue;

                var ext = Path.GetExtension(item.Entry.FullName).ToLowerInvariant();
                if (string.IsNullOrWhiteSpace(ext)) ext = ".png";
                var dir = Path.Combine(_storageRoot, "Media", "logos");
                Directory.CreateDirectory(dir);
                var safeName = $"{Guid.NewGuid():N}{ext}";
                var fullPath = Path.Combine(dir, safeName);
                await File.WriteAllBytesAsync(fullPath, bytes, ct);
                var storageKey = $"Media/logos/{safeName}";
                await PersistAssetToDbAsync(storageKey, InferContentType(safeName), bytes, ct);
                return $"/storage/{storageKey}";
            }
        }
        catch (InvalidDataException)
        {
            return null;
        }
        return null;
    }

    private static bool IsValidRasterSignature(byte[] b)
    {
        if (b.Length < 12) return false;
        // PNG
        if (b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47) return true;
        // JPEG
        if (b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return true;
        // WEBP (RIFF....WEBP)
        if (b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' &&
            b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return true;
        return false;
    }

    public async Task<string> SaveSupportAttachmentAsync(Stream stream, string originalFileName, CancellationToken ct = default)
    {
        var ext = Path.GetExtension(originalFileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedSupportExtensions.Contains(ext))
            throw new BadRequestException($"Unsupported attachment type '{ext}'.");

        var dir = Path.Combine(_storageRoot, "Support");
        Directory.CreateDirectory(dir);
        var safeName = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        var fullPath = Path.Combine(dir, safeName);

        long total = 0;
        await using (var fs = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
        {
            var buffer = new byte[81920];
            int read;
            while ((read = await stream.ReadAsync(buffer, 0, buffer.Length, ct)) > 0)
            {
                total += read;
                if (total > 20L * 1024 * 1024)
                {
                    fs.Close();
                    File.Delete(fullPath);
                    throw new BadRequestException("Support attachment exceeds 20 MB limit.");
                }
                await fs.WriteAsync(buffer.AsMemory(0, read), ct);
            }
        }

        var storageKey = $"Support/{safeName}";
        await PersistFileAssetToDbAsync(storageKey, InferContentType(safeName), fullPath, total, ct);
        return $"/storage/{storageKey}";
    }

    public async Task<(Stream Stream, string ContentType, string FileName)?> OpenStoredFileAsync(string relativePath, string contentType, string downloadFileName)
    {
        var dbKey = NormalizeStorageKey(relativePath);
        if (string.IsNullOrWhiteSpace(dbKey))
            return null;

        var resolvedContentType = string.IsNullOrWhiteSpace(contentType) ? InferContentType(dbKey) : contentType;
        var resolvedFileName = string.IsNullOrWhiteSpace(downloadFileName) ? Path.GetFileName(dbKey) : downloadFileName;

        var normalized = dbKey.Replace('/', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(_storageRoot, normalized));
        if (!fullPath.StartsWith(_storageRoot, StringComparison.OrdinalIgnoreCase))
            return null;

        if (File.Exists(fullPath))
        {
            Stream diskStream = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
            return (diskStream, resolvedContentType, resolvedFileName);
        }

        if (_scopeFactory is null)
            return null;

        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetService<AppStoreDbContext>();
        if (db is null)
            return null;

        var asset = await db.StoredAssets.AsNoTracking()
            .FirstOrDefaultAsync(x => x.StoragePath == dbKey);
        if (asset is null || asset.Data.Length == 0)
            return null;

        var finalContentType = string.IsNullOrWhiteSpace(contentType) ? asset.ContentType : contentType;

        if (TryParseChunkManifest(asset, out var chunkCount))
        {
            var rehydrated = await RehydrateChunkedAssetAsync(db, dbKey, chunkCount, fullPath);
            if (rehydrated is null)
                return null;
            return (rehydrated, finalContentType, resolvedFileName);
        }

        try
        {
            var dir = Path.GetDirectoryName(fullPath);
            if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);
            await File.WriteAllBytesAsync(fullPath, asset.Data);
        }
        catch
        {
            // Ephemeral disk may be read-only or racing across workers; serve from DB bytes directly
        }

        return (new MemoryStream(asset.Data, writable: false), finalContentType, resolvedFileName);
    }

    public void DeleteStoredFileIfExists(string? relativePath)
    {
        if (string.IsNullOrWhiteSpace(relativePath)) return;
        var dbKey = NormalizeStorageKey(relativePath);
        if (!string.IsNullOrWhiteSpace(dbKey))
        {
            var fullPath = Path.GetFullPath(Path.Combine(_storageRoot, dbKey.Replace('/', Path.DirectorySeparatorChar)));
            if (fullPath.StartsWith(_storageRoot, StringComparison.OrdinalIgnoreCase) && File.Exists(fullPath))
                File.Delete(fullPath);

            if (_scopeFactory is not null)
            {
                try
                {
                    using var scope = _scopeFactory.CreateScope();
                    var db = scope.ServiceProvider.GetService<AppStoreDbContext>();
                    if (db is not null)
                    {
                        var partPrefix = $"{dbKey}{ChunkKeySeparator}";
                        var matchingIds = db.StoredAssets.AsNoTracking()
                            .Where(x => x.StoragePath == dbKey || x.StoragePath.StartsWith(partPrefix))
                            .Select(x => x.Id)
                            .ToList();
                        if (matchingIds.Count > 0)
                        {
                            db.StoredAssets.RemoveRange(matchingIds.Select(id => new StoredAsset { Id = id }));
                            db.SaveChanges();
                        }
                    }
                }
                catch
                {
                    // Ignore asset deletion failures if DB context is unavailable
                }
            }
        }
    }

    private async Task PersistAssetToDbAsync(string storageKey, string contentType, byte[] data, CancellationToken ct)
    {
        if (_scopeFactory is null || data.Length == 0) return;

        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetService<AppStoreDbContext>();
        if (db is null) return;

        await RemoveAssetChunksAsync(db, storageKey, fromIndexInclusive: 0, ct);
        await UpsertStoredAssetRowAsync(db, storageKey, contentType, data.LongLength, data, ct);
    }

    private async Task PersistFileAssetToDbAsync(string storageKey, string contentType, string filePath, long totalBytes, CancellationToken ct)
    {
        if (_scopeFactory is null || totalBytes <= 0 || totalBytes > MaxDbAssetBytes) return;

        if (totalBytes <= ChunkSizeBytes)
        {
            var bytes = await File.ReadAllBytesAsync(filePath, ct);
            await PersistAssetToDbAsync(storageKey, contentType, bytes, ct);
            return;
        }

        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetService<AppStoreDbContext>();
        if (db is null) return;

        var partPrefix = $"{storageKey}{ChunkKeySeparator}";
        var existingIds = await db.StoredAssets.AsNoTracking()
            .Where(x => x.StoragePath == storageKey || x.StoragePath.StartsWith(partPrefix))
            .ToDictionaryAsync(x => x.StoragePath, x => x.Id, ct);

        var chunkIndex = 0;
        var buffer = new byte[ChunkSizeBytes];
        await using (var fs = new FileStream(filePath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true))
        {
            while (true)
            {
                var offset = 0;
                while (offset < ChunkSizeBytes)
                {
                    var read = await fs.ReadAsync(buffer.AsMemory(offset, ChunkSizeBytes - offset), ct);
                    if (read == 0) break;
                    offset += read;
                }
                if (offset == 0) break;

                var chunkData = offset == ChunkSizeBytes ? buffer : buffer[..offset];
                var chunkKey = BuildChunkKey(storageKey, chunkIndex);
                existingIds.TryGetValue(chunkKey, out var existingChunkId);
                await UpsertStoredAssetRowAsync(db, chunkKey, contentType, offset, chunkData, existingChunkId > 0 ? existingChunkId : null, ct);
                chunkIndex++;
            }
        }

        var staleChunks = existingIds
            .Where(kv => kv.Key.StartsWith(partPrefix, StringComparison.Ordinal)
                         && int.TryParse(kv.Key[partPrefix.Length..], out var idx)
                         && idx >= chunkIndex)
            .Select(kv => new StoredAsset { Id = kv.Value })
            .ToList();
        if (staleChunks.Count > 0)
        {
            db.StoredAssets.RemoveRange(staleChunks);
            await db.SaveChangesAsync(ct);
            db.ChangeTracker.Clear();
        }

        var manifestBytes = Encoding.UTF8.GetBytes($"{ChunkManifestPrefix}{chunkIndex}:{totalBytes}");
        existingIds.TryGetValue(storageKey, out var existingManifestId);
        await UpsertStoredAssetRowAsync(db, storageKey, contentType, totalBytes, manifestBytes, existingManifestId > 0 ? existingManifestId : null, ct);
    }

    private static async Task UpsertStoredAssetRowAsync(
        AppStoreDbContext db, string storagePath, string contentType, long sizeBytes, byte[] data, CancellationToken ct)
    {
        var existingId = await db.StoredAssets.AsNoTracking()
            .Where(x => x.StoragePath == storagePath)
            .Select(x => (int?)x.Id)
            .FirstOrDefaultAsync(ct);

        await UpsertStoredAssetRowAsync(db, storagePath, contentType, sizeBytes, data, existingId, ct);
    }

    private static async Task UpsertStoredAssetRowAsync(
        AppStoreDbContext db, string storagePath, string contentType, long sizeBytes, byte[] data, int? existingId, CancellationToken ct)
    {

        if (existingId.HasValue)
        {
            var existing = new StoredAsset
            {
                Id = existingId.Value,
                StoragePath = storagePath,
                ContentType = contentType,
                SizeBytes = sizeBytes,
                Data = data,
                UpdatedAt = DateTime.UtcNow
            };
            db.StoredAssets.Attach(existing);
            db.Entry(existing).Property(x => x.ContentType).IsModified = true;
            db.Entry(existing).Property(x => x.SizeBytes).IsModified = true;
            db.Entry(existing).Property(x => x.Data).IsModified = true;
            db.Entry(existing).Property(x => x.UpdatedAt).IsModified = true;
        }
        else
        {
            await db.StoredAssets.AddAsync(new StoredAsset
            {
                StoragePath = storagePath,
                ContentType = contentType,
                SizeBytes = sizeBytes,
                Data = data
            }, ct);
        }

        await db.SaveChangesAsync(ct);
        db.ChangeTracker.Clear();
    }

    private static async Task RemoveAssetChunksAsync(AppStoreDbContext db, string storageKey, int fromIndexInclusive, CancellationToken ct)
    {
        var prefix = $"{storageKey}{ChunkKeySeparator}";
        var candidates = await db.StoredAssets.AsNoTracking()
            .Where(x => x.StoragePath.StartsWith(prefix))
            .Select(x => new { x.Id, x.StoragePath })
            .ToListAsync(ct);

        var toRemove = new List<StoredAsset>();
        foreach (var item in candidates)
        {
            var suffix = item.StoragePath[prefix.Length..];
            if (fromIndexInclusive <= 0 || (int.TryParse(suffix, out var idx) && idx >= fromIndexInclusive))
                toRemove.Add(new StoredAsset { Id = item.Id });
        }

        if (toRemove.Count > 0)
        {
            db.StoredAssets.RemoveRange(toRemove);
            await db.SaveChangesAsync(ct);
            db.ChangeTracker.Clear();
        }
    }

    private static string BuildChunkKey(string storageKey, int index) => $"{storageKey}{ChunkKeySeparator}{index:D4}";

    private static bool TryParseChunkManifest(StoredAsset asset, out int chunkCount)
    {
        chunkCount = 0;
        if (asset.SizeBytes <= ChunkSizeBytes || asset.Data.Length == 0 || asset.Data.Length > 128)
            return false;

        var text = Encoding.UTF8.GetString(asset.Data);
        if (!text.StartsWith(ChunkManifestPrefix, StringComparison.Ordinal))
            return false;

        var parts = text[ChunkManifestPrefix.Length..].Split(':');
        return parts.Length >= 1 && int.TryParse(parts[0], out chunkCount) && chunkCount > 0;
    }

    private static async Task<Stream?> RehydrateChunkedAssetAsync(AppStoreDbContext db, string dbKey, int chunkCount, string fullPath)
    {
        var dir = Path.GetDirectoryName(fullPath);
        if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);

        var tempPath = $"{fullPath}.{Guid.NewGuid():N}.tmp";
        try
        {
            await using (var fs = new FileStream(tempPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
            {
                for (var i = 0; i < chunkCount; i++)
                {
                    var partKey = BuildChunkKey(dbKey, i);
                    var part = await db.StoredAssets.AsNoTracking()
                        .FirstOrDefaultAsync(x => x.StoragePath == partKey);
                    if (part is null || part.Data.Length == 0)
                    {
                        fs.Close();
                        try { File.Delete(tempPath); } catch { }
                        return null;
                    }
                    await fs.WriteAsync(part.Data);
                }
            }

            try
            {
                File.Move(tempPath, fullPath, overwrite: true);
            }
            catch (IOException) when (File.Exists(fullPath))
            {
                try { File.Delete(tempPath); } catch { }
            }

            return new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
        }
        catch
        {
            try { File.Delete(tempPath); } catch { }
            return null;
        }
    }

    private static string NormalizeStorageKey(string path)
    {
        var clean = path.Trim().Replace('\\', '/');
        if (clean.StartsWith("/storage/", StringComparison.OrdinalIgnoreCase))
            clean = clean["/storage/".Length..];
        else if (clean.StartsWith("storage/", StringComparison.OrdinalIgnoreCase))
            clean = clean["storage/".Length..];
        return clean.TrimStart('/');
    }

    private static string InferContentType(string fileName) => Path.GetExtension(fileName).ToLowerInvariant() switch
    {
        ".png" => "image/png",
        ".jpg" or ".jpeg" => "image/jpeg",
        ".webp" => "image/webp",
        ".svg" => "image/svg+xml",
        ".pdf" => "application/pdf",
        ".txt" or ".log" => "text/plain",
        ".zip" => "application/zip",
        ".apk" => "application/vnd.android.package-archive",
        _ => "application/octet-stream"
    };
}
