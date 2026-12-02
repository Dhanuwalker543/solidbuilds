using System.IO.Compression;
using System.Security.Cryptography;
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
            var data = await File.ReadAllBytesAsync(fullPath, ct);
            await PersistAssetToDbAsync(storageKey, string.IsNullOrWhiteSpace(contentType) ? InferContentType(safeName) : contentType, data, ct);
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
        await PersistAssetToDbAsync(storageKey, InferContentType(safeName), await File.ReadAllBytesAsync(fullPath, ct), ct);
        return $"/storage/{storageKey}";
    }

    public async Task<string?> ExtractLogoFromApkAsync(Stream apkStream, string originalFileName, CancellationToken ct = default)
    {
        if (!Path.GetExtension(originalFileName).Equals(".apk", StringComparison.OrdinalIgnoreCase))
            return null;

        try
        {
            using var ms = new MemoryStream();
            await apkStream.CopyToAsync(ms, ct);
            ms.Position = 0;

            using var zip = new ZipArchive(ms, ZipArchiveMode.Read, leaveOpen: false);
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
        await PersistAssetToDbAsync(storageKey, InferContentType(safeName), await File.ReadAllBytesAsync(fullPath, ct), ct);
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

        return (new MemoryStream(asset.Data, writable: false),
            string.IsNullOrWhiteSpace(contentType) ? asset.ContentType : contentType,
            resolvedFileName);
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
                        var asset = db.StoredAssets.FirstOrDefault(x => x.StoragePath == dbKey);
                        if (asset is not null)
                        {
                            db.StoredAssets.Remove(asset);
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

        var existing = await db.StoredAssets.FirstOrDefaultAsync(x => x.StoragePath == storageKey, ct);
        if (existing is not null)
        {
            existing.ContentType = contentType;
            existing.SizeBytes = data.LongLength;
            existing.Data = data;
            existing.UpdatedAt = DateTime.UtcNow;
            db.StoredAssets.Update(existing);
        }
        else
        {
            await db.StoredAssets.AddAsync(new StoredAsset
            {
                StoragePath = storageKey,
                ContentType = contentType,
                SizeBytes = data.LongLength,
                Data = data
            }, ct);
        }

        await db.SaveChangesAsync(ct);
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
