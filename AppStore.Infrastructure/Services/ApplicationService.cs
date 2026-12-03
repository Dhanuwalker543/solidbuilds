using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public class ApplicationService : IApplicationService
{
    private readonly IUnitOfWork _uow;
    private readonly IFileStorageService _storage;
    private readonly IRequestContextService _ctx;
    private readonly INotificationService _notifications;

    public ApplicationService(IUnitOfWork uow, IFileStorageService storage, IRequestContextService ctx, INotificationService notifications)
    {
        _uow = uow;
        _storage = storage;
        _ctx = ctx;
        _notifications = notifications;
    }

    public async Task<PagedResult<ApplicationSummaryDto>> GetApplicationsAsync(ApplicationFilterQuery query, CancellationToken ct = default)
    {
        var q = _uow.Repository<Domain.Entities.Application>().Query()
            .Include(a => a.Category)
            .AsQueryable();

        if (query.PublicOnly)
        {
            q = q.Where(a => a.Status == "Published" && a.IsActive && a.Category.IsActive);
        }
        else if (!string.IsNullOrWhiteSpace(query.Status))
        {
            q = q.Where(a => a.Status == query.Status);
        }

        if (query.CategoryId.HasValue)
            q = q.Where(a => a.CategoryId == query.CategoryId.Value);

        if (!string.IsNullOrWhiteSpace(query.Platform))
        {
            var plat = query.Platform.Trim().ToLower();
            q = q.Where(a => a.SupportedPlatforms.ToLower().Contains(plat));
        }

        if (query.IsFeatured.HasValue) q = q.Where(a => a.IsFeatured == query.IsFeatured.Value);
        if (query.IsTrending.HasValue) q = q.Where(a => a.IsTrending == query.IsTrending.Value);
        if (query.IsRecommended.HasValue) q = q.Where(a => a.IsRecommended == query.IsRecommended.Value);

        if (!string.IsNullOrWhiteSpace(query.Collection))
        {
            switch (query.Collection.Trim().ToLowerInvariant())
            {
                case "featured": q = q.Where(a => a.IsFeatured); break;
                case "trending": q = q.Where(a => a.IsTrending); break;
                case "recommended": q = q.Where(a => a.IsRecommended); break;
                case "top-rated": q = q.Where(a => a.ReviewCount > 0).OrderByDescending(a => a.AverageRating).ThenByDescending(a => a.TotalDownloads); break;
                case "most-downloaded": q = q.OrderByDescending(a => a.TotalDownloads); break;
                case "recent": q = q.OrderByDescending(a => a.ReleaseDate).ThenByDescending(a => a.CreatedAt); break;
            }
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(a =>
                a.Name.ToLower().Contains(s) ||
                a.ShortDescription.ToLower().Contains(s) ||
                a.DeveloperName.ToLower().Contains(s) ||
                a.Category.Name.ToLower().Contains(s) ||
                a.SupportedPlatforms.ToLower().Contains(s) ||
                (a.ModTag != null && a.ModTag.ToLower().Contains(s)));
        }

        if (string.IsNullOrWhiteSpace(query.Collection) || query.Collection is "featured" or "trending" or "recommended")
        {
            q = (query.SortBy?.ToLowerInvariant()) switch
            {
                "downloads" => query.SortOrder == "asc" ? q.OrderBy(a => a.TotalDownloads) : q.OrderByDescending(a => a.TotalDownloads),
                "rating" => query.SortOrder == "asc" ? q.OrderBy(a => a.AverageRating) : q.OrderByDescending(a => a.AverageRating),
                "name" => query.SortOrder == "asc" ? q.OrderBy(a => a.Name) : q.OrderByDescending(a => a.Name),
                "release" => query.SortOrder == "asc" ? q.OrderBy(a => a.ReleaseDate) : q.OrderByDescending(a => a.ReleaseDate),
                "created" => query.SortOrder == "asc" ? q.OrderBy(a => a.CreatedAt).ThenBy(a => a.Id) : q.OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.Id),
                _ => query.SortOrder == "asc"
                    ? q.OrderBy(a => a.CreatedAt)
                    : q.OrderBy(a => a.IsSampleData).ThenByDescending(a => a.IsFeatured).ThenByDescending(a => a.CreatedAt).ThenByDescending(a => a.TotalDownloads)
            };
        }

        var total = await q.CountAsync(ct);
        var rows = await q.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize).ToListAsync(ct);

        return new PagedResult<ApplicationSummaryDto>
        {
            Items = rows.Select(MapSummary).ToList(),
            Pagination = new PaginationMeta
            {
                Page = query.Page,
                PageSize = query.PageSize,
                TotalCount = total,
                TotalPages = (int)Math.Ceiling(total / (double)query.PageSize)
            }
        };
    }

    public async Task<ApplicationDetailDto> GetByIdAsync(int id, bool includeUnpublished = false, CancellationToken ct = default)
    {
        var app = await _uow.Repository<Domain.Entities.Application>().Query()
            .Include(a => a.Category)
            .Include(a => a.Screenshots.OrderBy(s => s.DisplayOrder))
            .Include(a => a.Versions.OrderByDescending(v => v.ReleaseDate)).ThenInclude(v => v.ApplicationFile)
            .Include(a => a.Files.OrderByDescending(f => f.CreatedAt))
            .FirstOrDefaultAsync(a => a.Id == id, ct)
            ?? throw new NotFoundException($"Application #{id} not found.");

        if (!includeUnpublished && (app.Status != "Published" || !app.IsActive))
            throw new NotFoundException($"Application #{id} is not available in the public store.");

        var related = await _uow.Repository<Domain.Entities.Application>().Query()
            .Include(a => a.Category)
            .Where(a => a.Id != app.Id && a.CategoryId == app.CategoryId && a.Status == "Published" && a.IsActive)
            .OrderByDescending(a => a.TotalDownloads)
            .Take(4)
            .ToListAsync(ct);

        var latestFile = app.Files.OrderByDescending(f => f.CreatedAt).FirstOrDefault();

        return new ApplicationDetailDto
        {
            Id = app.Id,
            Name = app.Name,
            Slug = app.Slug,
            LogoUrl = app.LogoUrl,
            BannerUrl = app.BannerUrl,
            ShortDescription = app.ShortDescription,
            FullDescription = app.FullDescription,
            CategoryId = app.CategoryId,
            CategoryName = app.Category.Name,
            CurrentVersion = app.CurrentVersion,
            ReleaseDate = app.ReleaseDate,
            ApplicationSize = app.ApplicationSize,
            SizeBytes = app.SizeBytes,
            MinimumRequirements = app.MinimumRequirements,
            SupportedPlatforms = SplitPlatforms(app.SupportedPlatforms),
            DeveloperName = app.DeveloperName,
            ApplicationWebsite = app.ApplicationWebsite,
            PrivacyPolicyUrl = app.PrivacyPolicyUrl,
            PublishMethod = app.PublishMethod,
            ExternalDownloadUrl = app.ExternalDownloadUrl,
            ModTag = app.ModTag,
            ModDescription = app.ModDescription,
            Status = app.Status,
            IsFeatured = app.IsFeatured,
            IsTrending = app.IsTrending,
            IsRecommended = app.IsRecommended,
            IsActive = app.IsActive,
            TotalDownloads = app.TotalDownloads,
            AverageRating = app.AverageRating,
            ReviewCount = app.ReviewCount,
            CreatedAt = app.CreatedAt,
            ApprovedAt = app.ApprovedAt,
            Screenshots = app.Screenshots.OrderBy(s => s.DisplayOrder).Select(s => new ApplicationScreenshotDto
            {
                Id = s.Id,
                ImageUrl = s.ImageUrl,
                Caption = s.Caption,
                DisplayOrder = s.DisplayOrder
            }).ToList(),
            Versions = app.Versions.OrderByDescending(v => v.ReleaseDate).Select(v => new ApplicationVersionDto
            {
                Id = v.Id,
                VersionNumber = v.VersionNumber,
                ReleaseNotes = v.ReleaseNotes,
                ReleaseDate = v.ReleaseDate,
                ApplicationSize = v.ApplicationSize,
                ExternalDownloadUrl = v.ExternalDownloadUrl,
                FileName = v.ApplicationFile?.OriginalFileName,
                Sha256Hash = v.ApplicationFile?.Sha256Hash,
                IsCurrent = v.IsCurrent
            }).ToList(),
            CurrentFile = latestFile is null ? null : new ApplicationFileDto
            {
                Id = latestFile.Id,
                OriginalFileName = latestFile.OriginalFileName,
                ContentType = latestFile.ContentType,
                FileExtension = latestFile.FileExtension,
                FileSizeBytes = latestFile.FileSizeBytes,
                Sha256Hash = latestFile.Sha256Hash,
                CreatedAt = latestFile.CreatedAt
            },
            RelatedApplications = related.Select(MapSummary).ToList()
        };
    }

    public async Task<ApplicationDetailDto> CreateAsync(CreateApplicationRequest request, int adminUserId, CancellationToken ct = default)
    {
        var cat = await _uow.Repository<ApplicationCategory>().GetByIdAsync(request.CategoryId, ct)
            ?? throw new NotFoundException($"Category #{request.CategoryId} does not exist.");

        if (request.PublishMethod == "ExternalUrl" && string.IsNullOrWhiteSpace(request.ExternalDownloadUrl))
            throw new BadRequestException("External download URL is required when using the ExternalUrl publish method.");

        var slug = await EnsureUniqueSlugAsync(request.Name, null, ct);
        var now = DateTime.UtcNow;

        var app = new Domain.Entities.Application
        {
            Name = request.Name.Trim(),
            Slug = slug,
            LogoUrl = string.IsNullOrWhiteSpace(request.LogoUrl) ? "/storage/Media/logos/monolith-notes-logo.svg" : request.LogoUrl.Trim(),
            BannerUrl = request.BannerUrl?.Trim(),
            ShortDescription = request.ShortDescription.Trim(),
            FullDescription = request.FullDescription.Trim(),
            CategoryId = cat.Id,
            CurrentVersion = request.CurrentVersion.Trim(),
            ReleaseDate = request.ReleaseDate == default ? now : request.ReleaseDate,
            ApplicationSize = string.IsNullOrWhiteSpace(request.ApplicationSize) ? "1.0 MB" : request.ApplicationSize.Trim(),
            MinimumRequirements = request.MinimumRequirements.Trim(),
            SupportedPlatforms = string.Join(",", request.SupportedPlatforms.Where(p => !string.IsNullOrWhiteSpace(p)).Select(p => p.Trim()).Distinct()),
            DeveloperName = request.DeveloperName.Trim(),
            ApplicationWebsite = request.ApplicationWebsite?.Trim(),
            PrivacyPolicyUrl = request.PrivacyPolicyUrl?.Trim(),
            PublishMethod = request.PublishMethod,
            ExternalDownloadUrl = request.ExternalDownloadUrl?.Trim(),
            ModTag = NormalizeOptional(request.ModTag),
            ModDescription = NormalizeOptional(request.ModDescription),
            Status = ValidateStatus(request.Status),
            IsFeatured = request.IsFeatured,
            IsTrending = request.IsTrending,
            IsRecommended = request.IsRecommended,
            CreatedByUserId = adminUserId,
            ApprovedByUserId = request.Status == "Published" ? adminUserId : null,
            ApprovedAt = request.Status == "Published" ? now : null,
            CreatedAt = now,
            IsActive = true,
            IsSampleData = false
        };

        await _uow.Repository<Domain.Entities.Application>().AddAsync(app, ct);
        await _uow.SaveChangesAsync(ct);

        await _uow.Repository<ApplicationVersion>().AddAsync(new ApplicationVersion
        {
            ApplicationId = app.Id,
            VersionNumber = app.CurrentVersion,
            ReleaseNotes = string.IsNullOrWhiteSpace(request.ReleaseNotes) ? $"Release {app.CurrentVersion}" : request.ReleaseNotes.Trim(),
            ReleaseDate = app.ReleaseDate,
            ApplicationSize = app.ApplicationSize,
            ExternalDownloadUrl = app.ExternalDownloadUrl,
            IsCurrent = true,
            CreatedAt = now
        }, ct);

        for (var i = 0; i < request.ScreenshotUrls.Count; i++)
        {
            var url = request.ScreenshotUrls[i]?.Trim();
            if (string.IsNullOrWhiteSpace(url)) continue;
            await _uow.Repository<ApplicationScreenshot>().AddAsync(new ApplicationScreenshot
            {
                ApplicationId = app.Id,
                ImageUrl = url,
                DisplayOrder = i + 1,
                CreatedAt = now
            }, ct);
        }

        await _uow.SaveChangesAsync(ct);
        await LogAdminAsync(adminUserId, "Application.Created", app.Id.ToString(), $"Created '{app.Name}' v{app.CurrentVersion} ({app.Status})", ct);

        if (app.Status == "Published")
        {
            await _notifications.CreateNotificationAsync("Application Published", $"{app.Name} v{app.CurrentVersion} is now live.", "Application", "Admin", actionUrl: "/admin/applications", ct: ct);
        }

        return await GetByIdAsync(app.Id, true, ct);
    }

    public async Task<ApplicationDetailDto> UpdateAsync(int id, UpdateApplicationRequest request, int adminUserId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<Domain.Entities.Application>();
        var app = await repo.Query(false)
            .Include(a => a.Screenshots)
            .FirstOrDefaultAsync(a => a.Id == id, ct)
            ?? throw new NotFoundException($"Application #{id} not found.");

        if (!await _uow.Repository<ApplicationCategory>().AnyAsync(c => c.Id == request.CategoryId, ct))
            throw new NotFoundException($"Category #{request.CategoryId} not found.");

        if (request.PublishMethod == "ExternalUrl" && string.IsNullOrWhiteSpace(request.ExternalDownloadUrl))
            throw new BadRequestException("External download URL is required when PublishMethod is ExternalUrl.");

        app.Name = request.Name.Trim();
        app.Slug = await EnsureUniqueSlugAsync(request.Name, app.Id, ct);
        if (!string.IsNullOrWhiteSpace(request.LogoUrl)) app.LogoUrl = request.LogoUrl.Trim();
        app.BannerUrl = request.BannerUrl?.Trim();
        app.ShortDescription = request.ShortDescription.Trim();
        app.FullDescription = request.FullDescription.Trim();
        app.CategoryId = request.CategoryId;
        app.CurrentVersion = request.CurrentVersion.Trim();
        app.ReleaseDate = request.ReleaseDate == default ? app.ReleaseDate : request.ReleaseDate;
        app.ApplicationSize = string.IsNullOrWhiteSpace(request.ApplicationSize) ? app.ApplicationSize : request.ApplicationSize.Trim();
        app.MinimumRequirements = request.MinimumRequirements.Trim();
        app.SupportedPlatforms = string.Join(",", request.SupportedPlatforms.Where(p => !string.IsNullOrWhiteSpace(p)).Select(p => p.Trim()).Distinct());
        app.DeveloperName = request.DeveloperName.Trim();
        app.ApplicationWebsite = request.ApplicationWebsite?.Trim();
        app.PrivacyPolicyUrl = request.PrivacyPolicyUrl?.Trim();
        app.PublishMethod = request.PublishMethod;
        app.ExternalDownloadUrl = request.ExternalDownloadUrl?.Trim();
        app.ModTag = NormalizeOptional(request.ModTag);
        app.ModDescription = NormalizeOptional(request.ModDescription);
        app.Status = ValidateStatus(request.Status);
        app.IsFeatured = request.IsFeatured;
        app.IsTrending = request.IsTrending;
        app.IsRecommended = request.IsRecommended;

        if (app.Status == "Published" && app.ApprovedAt is null)
        {
            app.ApprovedAt = DateTime.UtcNow;
            app.ApprovedByUserId = adminUserId;
        }

        if (request.ScreenshotUrls.Any())
        {
            var screenshotRepo = _uow.Repository<ApplicationScreenshot>();
            foreach (var existing in app.Screenshots.ToList())
                screenshotRepo.Remove(existing);

            for (var i = 0; i < request.ScreenshotUrls.Count; i++)
            {
                var url = request.ScreenshotUrls[i]?.Trim();
                if (!string.IsNullOrWhiteSpace(url))
                {
                    await screenshotRepo.AddAsync(new ApplicationScreenshot
                    {
                        ApplicationId = app.Id,
                        ImageUrl = url,
                        DisplayOrder = i + 1
                    }, ct);
                }
            }
        }

        repo.Update(app);
        await _uow.SaveChangesAsync(ct);
        await LogAdminAsync(adminUserId, "Application.Updated", app.Id.ToString(), $"Updated '{app.Name}' v{app.CurrentVersion}", ct);

        return await GetByIdAsync(app.Id, true, ct);
    }

    public async Task<ApplicationDetailDto> ModerateStatusAsync(int id, string status, int adminUserId, CancellationToken ct = default)
    {
        var valid = ValidateStatus(status);
        var repo = _uow.Repository<Domain.Entities.Application>();
        var app = await repo.Query(false).FirstOrDefaultAsync(a => a.Id == id, ct)
            ?? throw new NotFoundException($"Application #{id} not found.");

        app.Status = valid;
        if (valid == "Published")
        {
            app.ApprovedByUserId = adminUserId;
            app.ApprovedAt = DateTime.UtcNow;
        }
        repo.Update(app);
        await _uow.SaveChangesAsync(ct);

        await LogAdminAsync(adminUserId, $"Application.{valid}", app.Id.ToString(), $"Changed '{app.Name}' status to {valid}", ct);
        return await GetByIdAsync(app.Id, true, ct);
    }

    public async Task<ApplicationFileDto> AttachBinaryFileAsync(
        int applicationId, Stream stream, string originalFileName, string contentType,
        string? versionNumber, string? releaseNotes, int adminUserId, CancellationToken ct = default)
    {
        var appRepo = _uow.Repository<Domain.Entities.Application>();
        var app = await appRepo.Query(false).Include(a => a.Versions).FirstOrDefaultAsync(a => a.Id == applicationId, ct)
            ?? throw new NotFoundException($"Application #{applicationId} not found.");

        var (relPath, storedName, sizeBytes, sha256) = await _storage.SaveApplicationBinaryAsync(stream, originalFileName, contentType, ct);

        var fileEntity = new ApplicationFile
        {
            ApplicationId = applicationId,
            OriginalFileName = Path.GetFileName(originalFileName),
            StoredFileName = storedName,
            RelativePath = relPath,
            ContentType = string.IsNullOrWhiteSpace(contentType) ? "application/octet-stream" : contentType,
            FileExtension = Path.GetExtension(originalFileName).ToLowerInvariant(),
            FileSizeBytes = sizeBytes,
            Sha256Hash = sha256,
            UploadedByUserId = adminUserId
        };

        await _uow.Repository<ApplicationFile>().AddAsync(fileEntity, ct);
        await _uow.SaveChangesAsync(ct);

        var formattedSize = FormatSize(sizeBytes);
        app.PublishMethod = "FileUpload";
        app.SizeBytes = sizeBytes;
        app.ApplicationSize = formattedSize;
        if (!string.IsNullOrWhiteSpace(versionNumber))
            app.CurrentVersion = versionNumber.Trim();
        app.ReleaseDate = DateTime.UtcNow;
        appRepo.Update(app);

        var verRepo = _uow.Repository<ApplicationVersion>();
        foreach (var v in app.Versions)
        {
            v.IsCurrent = false;
            verRepo.Update(v);
        }

        await verRepo.AddAsync(new ApplicationVersion
        {
            ApplicationId = app.Id,
            VersionNumber = app.CurrentVersion,
            ReleaseNotes = string.IsNullOrWhiteSpace(releaseNotes) ? $"Uploaded package {fileEntity.OriginalFileName}" : releaseNotes.Trim(),
            ReleaseDate = DateTime.UtcNow,
            ApplicationSize = formattedSize,
            ApplicationFileId = fileEntity.Id,
            IsCurrent = true
        }, ct);

        await _uow.SaveChangesAsync(ct);
        await LogAdminAsync(adminUserId, "Application.FileUploaded", app.Id.ToString(), $"Uploaded binary '{fileEntity.OriginalFileName}' ({formattedSize}, SHA256: {sha256[..12]}...)", ct);

        return new ApplicationFileDto
        {
            Id = fileEntity.Id,
            OriginalFileName = fileEntity.OriginalFileName,
            ContentType = fileEntity.ContentType,
            FileExtension = fileEntity.FileExtension,
            FileSizeBytes = fileEntity.FileSizeBytes,
            Sha256Hash = fileEntity.Sha256Hash,
            CreatedAt = fileEntity.CreatedAt
        };
    }

    public async Task<ApplicationVersionDto> AddVersionAsync(int applicationId, CreateApplicationVersionRequest request, int adminUserId, CancellationToken ct = default)
    {
        var appRepo = _uow.Repository<Domain.Entities.Application>();
        var app = await appRepo.Query(false).Include(a => a.Versions).FirstOrDefaultAsync(a => a.Id == applicationId, ct)
            ?? throw new NotFoundException($"Application #{applicationId} not found.");

        var verRepo = _uow.Repository<ApplicationVersion>();
        if (request.SetAsCurrent)
        {
            foreach (var v in app.Versions)
            {
                v.IsCurrent = false;
                verRepo.Update(v);
            }
            app.CurrentVersion = request.VersionNumber.Trim();
            app.ReleaseDate = request.ReleaseDate == default ? DateTime.UtcNow : request.ReleaseDate;
            if (!string.IsNullOrWhiteSpace(request.ApplicationSize))
                app.ApplicationSize = request.ApplicationSize.Trim();
            if (!string.IsNullOrWhiteSpace(request.ExternalDownloadUrl))
                app.ExternalDownloadUrl = request.ExternalDownloadUrl.Trim();
            appRepo.Update(app);
        }

        var ver = new ApplicationVersion
        {
            ApplicationId = applicationId,
            VersionNumber = request.VersionNumber.Trim(),
            ReleaseNotes = request.ReleaseNotes.Trim(),
            ReleaseDate = request.ReleaseDate == default ? DateTime.UtcNow : request.ReleaseDate,
            ApplicationSize = string.IsNullOrWhiteSpace(request.ApplicationSize) ? app.ApplicationSize : request.ApplicationSize.Trim(),
            ExternalDownloadUrl = request.ExternalDownloadUrl?.Trim(),
            IsCurrent = request.SetAsCurrent
        };

        await verRepo.AddAsync(ver, ct);
        await _uow.SaveChangesAsync(ct);
        await LogAdminAsync(adminUserId, "Application.VersionAdded", app.Id.ToString(), $"Published version {ver.VersionNumber} for '{app.Name}'", ct);

        return new ApplicationVersionDto
        {
            Id = ver.Id,
            VersionNumber = ver.VersionNumber,
            ReleaseNotes = ver.ReleaseNotes,
            ReleaseDate = ver.ReleaseDate,
            ApplicationSize = ver.ApplicationSize,
            ExternalDownloadUrl = ver.ExternalDownloadUrl,
            IsCurrent = ver.IsCurrent
        };
    }

    public async Task<ApplicationScreenshotDto> AddScreenshotAsync(int applicationId, string imageUrl, string? caption, CancellationToken ct = default)
    {
        var exists = await _uow.Repository<Domain.Entities.Application>().AnyAsync(a => a.Id == applicationId, ct);
        if (!exists) throw new NotFoundException($"Application #{applicationId} not found.");

        var count = await _uow.Repository<ApplicationScreenshot>().CountAsync(s => s.ApplicationId == applicationId, ct);
        var entity = new ApplicationScreenshot
        {
            ApplicationId = applicationId,
            ImageUrl = imageUrl,
            Caption = caption,
            DisplayOrder = count + 1
        };
        await _uow.Repository<ApplicationScreenshot>().AddAsync(entity, ct);
        await _uow.SaveChangesAsync(ct);

        return new ApplicationScreenshotDto
        {
            Id = entity.Id,
            ImageUrl = entity.ImageUrl,
            Caption = entity.Caption,
            DisplayOrder = entity.DisplayOrder
        };
    }

    public async Task RemoveScreenshotAsync(int applicationId, int screenshotId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<ApplicationScreenshot>();
        var shot = await repo.Query(false).FirstOrDefaultAsync(s => s.Id == screenshotId && s.ApplicationId == applicationId, ct)
            ?? throw new NotFoundException("Screenshot not found.");

        _storage.DeleteStoredFileIfExists(shot.ImageUrl);
        repo.Remove(shot);
        await _uow.SaveChangesAsync(ct);
    }

    public async Task DeleteAsync(int id, int adminUserId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<Domain.Entities.Application>();
        var app = await repo.Query(false).Include(a => a.Files).FirstOrDefaultAsync(a => a.Id == id, ct)
            ?? throw new NotFoundException($"Application #{id} not found.");

        var filePaths = app.Files.Select(f => f.RelativePath).ToList();

        // Delete Restrict-linked children (Downloads -> Versions) before cascading Files/App in PostgreSQL
        var downloadRepo = _uow.Repository<ApplicationDownload>();
        var downloads = await downloadRepo.Query(false).Where(d => d.ApplicationId == id).ToListAsync(ct);
        foreach (var download in downloads)
            downloadRepo.Remove(download);

        var versionRepo = _uow.Repository<ApplicationVersion>();
        var versions = await versionRepo.Query(false).Where(v => v.ApplicationId == id).ToListAsync(ct);
        foreach (var version in versions)
            versionRepo.Remove(version);

        if (downloads.Count > 0 || versions.Count > 0)
            await _uow.SaveChangesAsync(ct);

        repo.Remove(app);
        await _uow.SaveChangesAsync(ct);

        foreach (var path in filePaths)
            _storage.DeleteStoredFileIfExists(path);

        await LogAdminAsync(adminUserId, "Application.Deleted", id.ToString(), $"Deleted application '{app.Name}'", ct);
    }

    public async Task<DownloadResponseDto> RecordDownloadAsync(int applicationId, int? userId, string? platform, CancellationToken ct = default)
    {
        var repo = _uow.Repository<Domain.Entities.Application>();
        var app = await repo.Query(false)
            .Include(a => a.Versions)
            .Include(a => a.Files)
            .FirstOrDefaultAsync(a => a.Id == applicationId, ct)
            ?? throw new NotFoundException($"Application #{applicationId} not found.");

        if (app.Status != "Published" || !app.IsActive)
            throw new BadRequestException("This application is not currently published for download.");

        var currentVersion = app.Versions.FirstOrDefault(v => v.IsCurrent) ?? app.Versions.OrderByDescending(v => v.ReleaseDate).FirstOrDefault();
        var file = app.Files.OrderByDescending(f => f.CreatedAt).FirstOrDefault();

        var ip = _ctx.GetIpAddress();
        var ua = _ctx.GetUserAgent();
        var now = DateTime.UtcNow;

        await _uow.Repository<ApplicationDownload>().AddAsync(new ApplicationDownload
        {
            ApplicationId = app.Id,
            ApplicationVersionId = currentVersion?.Id,
            UserId = userId,
            IpAddress = ip,
            Country = "Local",
            City = "Workstation",
            Platform = string.IsNullOrWhiteSpace(platform) ? _ctx.ParseOperatingSystem(ua) : platform,
            Browser = _ctx.ParseBrowser(ua),
            OperatingSystem = _ctx.ParseOperatingSystem(ua),
            DeviceType = _ctx.ParseDeviceType(ua),
            DownloadedAt = now,
            IsSampleData = false
        }, ct);

        app.TotalDownloads += 1;
        repo.Update(app);
        await _uow.SaveChangesAsync(ct);

        var hasExternalUrl = !string.IsNullOrWhiteSpace(app.ExternalDownloadUrl);
        var isExternal = string.Equals(app.PublishMethod, "ExternalUrl", StringComparison.OrdinalIgnoreCase) && hasExternalUrl;
        var downloadUrl = isExternal
            ? app.ExternalDownloadUrl!.Trim()
            : $"/api/applications/{app.Id}/file";

        return new DownloadResponseDto
        {
            ApplicationId = app.Id,
            ApplicationName = app.Name,
            Version = app.CurrentVersion,
            DownloadUrl = downloadUrl,
            IsExternal = isExternal,
            FileName = isExternal ? null : file?.OriginalFileName,
            Sha256Hash = isExternal ? null : file?.Sha256Hash,
            TotalDownloads = app.TotalDownloads,
            DownloadedAt = now
        };
    }

    public async Task<(Stream Stream, string ContentType, string FileName)?> GetDownloadableFileAsync(int applicationId, int? fileId = null, CancellationToken ct = default)
    {
        var q = _uow.Repository<ApplicationFile>().Query().Where(f => f.ApplicationId == applicationId);
        var file = fileId.HasValue
            ? await q.FirstOrDefaultAsync(f => f.Id == fileId.Value, ct)
            : await q.OrderByDescending(f => f.CreatedAt).FirstOrDefaultAsync(ct);

        if (file is null) return null;
        return await _storage.OpenStoredFileAsync(file.RelativePath, file.ContentType, file.OriginalFileName);
    }

    private async Task<string> EnsureUniqueSlugAsync(string name, int? ignoreAppId, CancellationToken ct)
    {
        var baseSlug = new string(name.ToLowerInvariant().Select(c => char.IsLetterOrDigit(c) ? c : '-').ToArray());
        while (baseSlug.Contains("--")) baseSlug = baseSlug.Replace("--", "-");
        baseSlug = baseSlug.Trim('-');
        if (string.IsNullOrWhiteSpace(baseSlug)) baseSlug = "application";

        var candidate = baseSlug;
        var counter = 1;
        var repo = _uow.Repository<Domain.Entities.Application>();
        while (await repo.AnyAsync(a => a.Slug == candidate && (!ignoreAppId.HasValue || a.Id != ignoreAppId.Value), ct))
        {
            candidate = $"{baseSlug}-{++counter}";
        }
        return candidate;
    }

    private async Task LogAdminAsync(int adminUserId, string action, string entityId, string details, CancellationToken ct)
    {
        var admin = await _uow.Repository<User>().GetByIdAsync(adminUserId, ct);
        await _uow.Repository<AdminActivityLog>().AddAsync(new AdminActivityLog
        {
            AdminUserId = adminUserId,
            AdminName = admin?.FullName ?? "Administrator",
            Action = action,
            EntityType = "Application",
            EntityId = entityId,
            Details = details,
            IpAddress = _ctx.GetIpAddress(),
            IsSampleData = false
        }, ct);
        await _uow.SaveChangesAsync(ct);
    }

    private static string ValidateStatus(string status) => status switch
    {
        "Draft" or "Pending" or "Published" or "Unpublished" or "Rejected" => status,
        _ => throw new BadRequestException($"Invalid status '{status}'. Allowed: Draft, Pending, Published, Unpublished, Rejected.")
    };

    private static IReadOnlyList<string> SplitPlatforms(string platforms) =>
        platforms.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    private static ApplicationSummaryDto MapSummary(Domain.Entities.Application a) => new()
    {
        Id = a.Id,
        Name = a.Name,
        Slug = a.Slug,
        LogoUrl = a.LogoUrl,
        BannerUrl = a.BannerUrl,
        ShortDescription = a.ShortDescription,
        CategoryId = a.CategoryId,
        CategoryName = a.Category?.Name ?? string.Empty,
        CurrentVersion = a.CurrentVersion,
        ReleaseDate = a.ReleaseDate,
        ApplicationSize = a.ApplicationSize,
        SupportedPlatforms = SplitPlatforms(a.SupportedPlatforms),
        DeveloperName = a.DeveloperName,
        PublishMethod = a.PublishMethod,
        ModTag = a.ModTag,
        Status = a.Status,
        IsFeatured = a.IsFeatured,
        IsTrending = a.IsTrending,
        IsRecommended = a.IsRecommended,
        IsActive = a.IsActive,
        TotalDownloads = a.TotalDownloads,
        AverageRating = a.AverageRating,
        ReviewCount = a.ReviewCount,
        CreatedAt = a.CreatedAt
    };

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string FormatSize(long bytes)
    {
        if (bytes >= 1024L * 1024 * 1024) return $"{bytes / (1024d * 1024 * 1024):F2} GB";
        if (bytes >= 1024L * 1024) return $"{bytes / (1024d * 1024):F1} MB";
        return $"{Math.Max(1, bytes / 1024d):F0} KB";
    }
}
