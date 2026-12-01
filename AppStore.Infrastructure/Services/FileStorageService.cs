using System.Security.Cryptography;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using Microsoft.Extensions.Configuration;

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
    private const long MaxImageSizeBytes = 10L * 1024 * 1024; // 10 MB

    private readonly string _storageRoot;

    public FileStorageService(IConfiguration configuration)
    {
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
        return (relativePath.Replace('\\', '/'), safeName, totalBytes, hash);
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

        return $"/storage/Media/{cleanFolder}/{safeName}";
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

        return $"/storage/Support/{safeName}";
    }

    public Task<(Stream Stream, string ContentType, string FileName)?> OpenStoredFileAsync(string relativePath, string contentType, string downloadFileName)
    {
        var normalized = relativePath.TrimStart('/', '\\').Replace('/', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(_storageRoot, normalized));
        if (!fullPath.StartsWith(_storageRoot, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
            return Task.FromResult<(Stream, string, string)?>(null);

        Stream stream = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
        return Task.FromResult<(Stream, string, string)?>((stream, contentType, downloadFileName));
    }

    public void DeleteStoredFileIfExists(string? relativePath)
    {
        if (string.IsNullOrWhiteSpace(relativePath)) return;
        var clean = relativePath.StartsWith("/storage/", StringComparison.OrdinalIgnoreCase)
            ? relativePath["/storage/".Length..]
            : relativePath;
        var fullPath = Path.GetFullPath(Path.Combine(_storageRoot, clean.Replace('/', Path.DirectorySeparatorChar)));
        if (fullPath.StartsWith(_storageRoot, StringComparison.OrdinalIgnoreCase) && File.Exists(fullPath))
            File.Delete(fullPath);
    }
}
