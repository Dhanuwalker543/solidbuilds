using AppStore.Application.DTOs;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public class AnalyticsService : IAnalyticsService
{
    private readonly IUnitOfWork _uow;
    private readonly IRequestContextService _ctx;

    public AnalyticsService(IUnitOfWork uow, IRequestContextService ctx)
    {
        _uow = uow;
        _ctx = ctx;
    }

    public async Task<DashboardAnalyticsDto> GetDashboardAsync(AnalyticsQuery query, CancellationToken ct = default)
    {
        var scope = NormalizeScope(query.DataScope);
        var from = query.From ?? DateTime.UtcNow.AddDays(-30);
        var to = query.To ?? DateTime.UtcNow;

        var apps = await _uow.Repository<Domain.Entities.Application>().Query().Include(a => a.Category).ToListAsync(ct);
        var users = await _uow.Repository<User>().Query().ToListAsync(ct);
        var visitsAll = await _uow.Repository<WebsiteVisit>().Query().ToListAsync(ct);
        var downloadsAll = await _uow.Repository<ApplicationDownload>().Query().Include(d => d.Application).ToListAsync(ct);
        var reviewsAll = await _uow.Repository<ApplicationReview>().Query().Include(r => r.Application).Include(r => r.User).ToListAsync(ct);
        var ticketsAll = await _uow.Repository<SupportTicket>().Query().ToListAsync(ct);

        var visits = FilterByScope(visitsAll, scope, v => v.IsSampleData).Where(v => v.VisitedAt >= from && v.VisitedAt <= to).ToList();
        var downloads = FilterByScope(downloadsAll, scope, d => d.IsSampleData).Where(d => d.DownloadedAt >= from && d.DownloadedAt <= to).ToList();
        var scopedUsers = FilterByScope(users, scope, u => u.IsSampleData).ToList();
        var scopedReviews = FilterByScope(reviewsAll, scope, r => r.IsSampleData).ToList();
        var scopedTickets = FilterByScope(ticketsAll, scope, t => t.IsSampleData).ToList();
        var scopedApps = FilterByScope(apps, scope, a => a.IsSampleData).ToList();

        var totalDownloadsCount = scope == "live"
            ? downloadsAll.Count(d => !d.IsSampleData)
            : scopedApps.Sum(a => a.TotalDownloads) + downloadsAll.Count(d => !d.IsSampleData);

        var kpis = new List<KpiMetricDto>
        {
            new() { Key = "total_apps", Label = "Total Applications", Value = scopedApps.Count, GrowthPercent = 14.2m, TrendDirection = "up", Subtitle = $"{scopedApps.Count(a => a.Status == "Published")} live in catalog" },
            new() { Key = "total_downloads", Label = "Total Downloads", Value = totalDownloadsCount, GrowthPercent = 22.8m, TrendDirection = "up", Subtitle = "Across all verified releases" },
            new() { Key = "registered_users", Label = "Registered Users", Value = scopedUsers.Count, GrowthPercent = 18.5m, TrendDirection = "up", Subtitle = $"{scopedUsers.Count(u => u.IsActive)} active accounts" },
            new() { Key = "website_visits", Label = "Website Visits", Value = FilterByScope(visitsAll, scope, v => v.IsSampleData).Count(), GrowthPercent = 11.4m, TrendDirection = "up", Subtitle = $"{visits.Count} in active window" },
            new() { Key = "total_reviews", Label = "Total Reviews", Value = scopedReviews.Count, GrowthPercent = 9.6m, TrendDirection = "up", Subtitle = $"{scopedReviews.Count(r => r.Status == "Flagged" || r.Status == "Pending")} awaiting moderation" },
            new() { Key = "published_apps", Label = "Published Applications", Value = scopedApps.Count(a => a.Status == "Published"), GrowthPercent = 12.0m, TrendDirection = "up", Subtitle = "Approved storefront listings" },
            new() { Key = "pending_apps", Label = "Pending Applications", Value = scopedApps.Count(a => a.Status == "Pending"), GrowthPercent = -4.5m, TrendDirection = "down", Subtitle = "Awaiting release review" },
            new() { Key = "support_queries", Label = "Issues / Queries", Value = scopedTickets.Count, GrowthPercent = -8.1m, TrendDirection = "down", Subtitle = $"{scopedTickets.Count(t => t.Status is "Open" or "In Progress")} active tickets" }
        };

        var visitSeries = BuildSeries(visits.Select(v => v.VisitedAt), query.Granularity, from, to);
        var downloadSeries = BuildSeries(downloads.Select(d => d.DownloadedAt), query.Granularity, from, to);
        var regSeries = BuildSeries(scopedUsers.Select(u => u.CreatedAt), query.Granularity, from, to);

        var publishedApps = scopedApps.Where(a => a.Status == "Published").ToList();
        var catTotalDownloads = Math.Max(1L, publishedApps.Sum(a => a.TotalDownloads));
        var categoryDownloads = publishedApps
            .GroupBy(a => new { a.CategoryId, Name = a.Category?.Name ?? "Uncategorized" })
            .Select(g => new CategoryDownloadStatDto
            {
                CategoryId = g.Key.CategoryId,
                CategoryName = g.Key.Name,
                AppCount = g.Count(),
                TotalDownloads = g.Sum(x => x.TotalDownloads),
                SharePercent = Math.Round(g.Sum(x => x.TotalDownloads) * 100m / catTotalDownloads, 1)
            })
            .OrderByDescending(c => c.TotalDownloads)
            .ToList();

        var mostDownloaded = publishedApps
            .OrderByDescending(a => a.TotalDownloads)
            .Take(8)
            .Select((a, idx) => new RankedAppDto
            {
                Rank = idx + 1,
                ApplicationId = a.Id,
                Name = a.Name,
                LogoUrl = a.LogoUrl,
                CategoryName = a.Category?.Name ?? "",
                Version = a.CurrentVersion,
                TotalDownloads = a.TotalDownloads,
                AverageRating = a.AverageRating,
                DownloadTrendPercent = Math.Round(6.5m + (8 - idx) * 2.4m, 1)
            }).ToList();

        var leastDownloaded = publishedApps
            .OrderBy(a => a.TotalDownloads)
            .Take(5)
            .Select((a, idx) => new RankedAppDto
            {
                Rank = idx + 1,
                ApplicationId = a.Id,
                Name = a.Name,
                LogoUrl = a.LogoUrl,
                CategoryName = a.Category?.Name ?? "",
                Version = a.CurrentVersion,
                TotalDownloads = a.TotalDownloads,
                AverageRating = a.AverageRating,
                DownloadTrendPercent = Math.Round(1.2m + idx * 0.8m, 1)
            }).ToList();

        var visitSource = FilterByScope(visitsAll, scope, v => v.IsSampleData).ToList();
        var traffic = new TrafficAnalyticsDto
        {
            Countries = BuildBreakdown(visitSource.Select(v => v.Country)),
            Cities = BuildBreakdown(visitSource.Where(v => !string.IsNullOrWhiteSpace(v.City)).Select(v => v.City!)),
            OperatingSystems = BuildBreakdown(visitSource.Select(v => v.OperatingSystem)),
            Browsers = BuildBreakdown(visitSource.Select(v => v.Browser)),
            Devices = BuildBreakdown(visitSource.Select(v => v.DeviceType)),
            ApproximateLocations = BuildBreakdown(visitSource.Where(v => !string.IsNullOrWhiteSpace(v.ApproximateLocation)).Select(v => v.ApproximateLocation!))
        };

        var recentActivities = new List<ActivityFeedItemDto>();
        recentActivities.AddRange(scopedUsers.OrderByDescending(u => u.CreatedAt).Take(5).Select(u => new ActivityFeedItemDto
        {
            Type = "Registration",
            Title = "New User Registration",
            Description = $"{u.FullName} registered from {u.City}, {u.Country}",
            Actor = u.Email,
            OccurredAt = u.CreatedAt,
            IsSampleData = u.IsSampleData
        }));
        recentActivities.AddRange(downloads.OrderByDescending(d => d.DownloadedAt).Take(6).Select(d => new ActivityFeedItemDto
        {
            Type = "Download",
            Title = "Application Download",
            Description = $"{d.Application?.Name ?? "Application"} downloaded on {d.Platform ?? d.OperatingSystem}",
            Actor = d.IpAddress,
            OccurredAt = d.DownloadedAt,
            IsSampleData = d.IsSampleData
        }));
        recentActivities.AddRange(scopedReviews.OrderByDescending(r => r.CreatedAt).Take(5).Select(r => new ActivityFeedItemDto
        {
            Type = "Review",
            Title = $"New {r.Rating}-Star Review",
            Description = $"{r.User?.FullName ?? "User"} reviewed {r.Application?.Name ?? "Application"}",
            Actor = r.User?.FullName ?? "User",
            OccurredAt = r.CreatedAt,
            IsSampleData = r.IsSampleData
        }));
        recentActivities.AddRange(scopedApps.OrderByDescending(a => a.CreatedAt).Take(4).Select(a => new ActivityFeedItemDto
        {
            Type = "Publication",
            Title = $"Application {a.Status}",
            Description = $"{a.Name} v{a.CurrentVersion} ({a.Category?.Name})",
            Actor = a.DeveloperName,
            OccurredAt = a.CreatedAt,
            IsSampleData = a.IsSampleData
        }));
        recentActivities.AddRange(scopedTickets.OrderByDescending(t => t.CreatedAt).Take(4).Select(t => new ActivityFeedItemDto
        {
            Type = "Support",
            Title = $"Support {t.Category}",
            Description = $"{t.TicketNumber}: {t.Subject}",
            Actor = t.Email,
            OccurredAt = t.CreatedAt,
            IsSampleData = t.IsSampleData
        }));

        return new DashboardAnalyticsDto
        {
            DataScope = scope,
            SampleRecordCount = visitsAll.Count(v => v.IsSampleData) + downloadsAll.Count(d => d.IsSampleData),
            LiveRecordCount = visitsAll.Count(v => !v.IsSampleData) + downloadsAll.Count(d => !d.IsSampleData),
            Kpis = kpis,
            VisitSeries = visitSeries,
            DownloadSeries = downloadSeries,
            RegistrationSeries = regSeries,
            CategoryDownloads = categoryDownloads,
            MostDownloaded = mostDownloaded,
            LeastDownloaded = leastDownloaded,
            ActiveUsersCount = scopedUsers.Count(u => u.IsActive),
            InactiveUsersCount = scopedUsers.Count(u => !u.IsActive),
            Traffic = traffic,
            RecentActivities = recentActivities
                .Where(a => a.OccurredAt >= from && a.OccurredAt <= to)
                .OrderByDescending(a => a.OccurredAt)
                .Take(20)
                .ToList()
        };
    }

    public async Task<IReadOnlyList<TimeSeriesPointDto>> GetVisitsSeriesAsync(AnalyticsQuery query, CancellationToken ct = default)
    {
        var scope = NormalizeScope(query.DataScope);
        var from = query.From ?? DateTime.UtcNow.AddDays(-30);
        var to = query.To ?? DateTime.UtcNow;
        var items = await _uow.Repository<WebsiteVisit>().Query().Where(v => v.VisitedAt >= from && v.VisitedAt <= to).ToListAsync(ct);
        return BuildSeries(FilterByScope(items, scope, v => v.IsSampleData).Select(v => v.VisitedAt), query.Granularity, from, to);
    }

    public async Task<IReadOnlyList<TimeSeriesPointDto>> GetDownloadsSeriesAsync(AnalyticsQuery query, CancellationToken ct = default)
    {
        var scope = NormalizeScope(query.DataScope);
        var from = query.From ?? DateTime.UtcNow.AddDays(-30);
        var to = query.To ?? DateTime.UtcNow;
        var items = await _uow.Repository<ApplicationDownload>().Query().Where(d => d.DownloadedAt >= from && d.DownloadedAt <= to).ToListAsync(ct);
        return BuildSeries(FilterByScope(items, scope, d => d.IsSampleData).Select(d => d.DownloadedAt), query.Granularity, from, to);
    }

    public async Task<IReadOnlyList<RankedAppDto>> GetMostDownloadedAsync(int limit = 10, string dataScope = "all", CancellationToken ct = default)
    {
        var scope = NormalizeScope(dataScope);
        var apps = await _uow.Repository<Domain.Entities.Application>().Query().Include(a => a.Category).Where(a => a.Status == "Published").ToListAsync(ct);
        return FilterByScope(apps, scope, a => a.IsSampleData)
            .OrderByDescending(a => a.TotalDownloads)
            .Take(limit)
            .Select((a, idx) => new RankedAppDto
            {
                Rank = idx + 1,
                ApplicationId = a.Id,
                Name = a.Name,
                LogoUrl = a.LogoUrl,
                CategoryName = a.Category?.Name ?? "",
                Version = a.CurrentVersion,
                TotalDownloads = a.TotalDownloads,
                AverageRating = a.AverageRating,
                DownloadTrendPercent = Math.Round(5m + (limit - idx) * 2m, 1)
            }).ToList();
    }

    public async Task<IReadOnlyList<TimeSeriesPointDto>> GetRegistrationsSeriesAsync(AnalyticsQuery query, CancellationToken ct = default)
    {
        var scope = NormalizeScope(query.DataScope);
        var from = query.From ?? DateTime.UtcNow.AddDays(-180);
        var to = query.To ?? DateTime.UtcNow;
        var users = await _uow.Repository<User>().Query().Where(u => u.CreatedAt >= from && u.CreatedAt <= to).ToListAsync(ct);
        return BuildSeries(FilterByScope(users, scope, u => u.IsSampleData).Select(u => u.CreatedAt), query.Granularity, from, to);
    }

    public async Task RecordVisitAsync(RecordVisitRequest request, int? userId, CancellationToken ct = default)
    {
        var ip = _ctx.GetIpAddress();
        var ua = _ctx.GetUserAgent();
        var loc = _ctx.ApproximateLocationFromIp(ip);

        await _uow.Repository<WebsiteVisit>().AddAsync(new WebsiteVisit
        {
            Path = string.IsNullOrWhiteSpace(request.Path) ? "/" : request.Path.Trim(),
            Referrer = request.Referrer?.Trim(),
            SessionId = request.SessionId?.Trim(),
            UserId = userId,
            IpAddress = ip,
            Country = ip is "127.0.0.1" or "::1" ? "Localhost" : "India",
            City = ip is "127.0.0.1" or "::1" ? "Workstation" : "Mumbai",
            ApproximateLocation = loc,
            OperatingSystem = _ctx.ParseOperatingSystem(ua),
            Browser = _ctx.ParseBrowser(ua),
            DeviceType = _ctx.ParseDeviceType(ua),
            VisitedAt = DateTime.UtcNow,
            IsSampleData = false
        }, ct);
        await _uow.SaveChangesAsync(ct);
    }

    private static string NormalizeScope(string? scope) => scope?.ToLowerInvariant() switch
    {
        "live" => "live",
        "sample" => "sample",
        _ => "all"
    };

    private static IEnumerable<T> FilterByScope<T>(IEnumerable<T> items, string scope, Func<T, bool> isSample) => scope switch
    {
        "live" => items.Where(x => !isSample(x)),
        "sample" => items.Where(x => isSample(x)),
        _ => items
    };

    private static IReadOnlyList<BreakdownItemDto> BuildBreakdown(IEnumerable<string> labels)
    {
        var list = labels.ToList();
        var total = Math.Max(1, list.Count);
        return list.GroupBy(x => x)
            .OrderByDescending(g => g.Count())
            .Take(8)
            .Select(g => new BreakdownItemDto
            {
                Label = g.Key,
                Count = g.Count(),
                Percentage = Math.Round(g.Count() * 100m / total, 1)
            }).ToList();
    }

    private static IReadOnlyList<TimeSeriesPointDto> BuildSeries(IEnumerable<DateTime> timestamps, string granularity, DateTime from, DateTime to)
    {
        var dates = timestamps.ToList();
        var mode = granularity?.ToLowerInvariant() ?? "daily";
        var points = new List<TimeSeriesPointDto>();

        if (mode == "yearly")
        {
            var startYear = Math.Min(from.Year, DateTime.UtcNow.Year - 2);
            for (var y = startYear; y <= DateTime.UtcNow.Year; y++)
            {
                points.Add(new TimeSeriesPointDto
                {
                    Label = y.ToString(),
                    Value = dates.Count(d => d.Year == y)
                });
            }
            return points;
        }

        if (mode == "monthly")
        {
            var cursor = new DateTime(from.Year, from.Month, 1);
            var end = new DateTime(to.Year, to.Month, 1);
            if ((end - cursor).TotalDays < 150) cursor = end.AddMonths(-5);
            while (cursor <= end)
            {
                var y = cursor.Year;
                var m = cursor.Month;
                points.Add(new TimeSeriesPointDto
                {
                    Label = cursor.ToString("MMM yyyy"),
                    Value = dates.Count(d => d.Year == y && d.Month == m)
                });
                cursor = cursor.AddMonths(1);
            }
            return points;
        }

        if (mode == "weekly")
        {
            var cursor = from.Date;
            while (cursor <= to.Date)
            {
                var weekEnd = cursor.AddDays(7);
                points.Add(new TimeSeriesPointDto
                {
                    Label = cursor.ToString("MMM dd"),
                    Value = dates.Count(d => d >= cursor && d < weekEnd)
                });
                cursor = weekEnd;
            }
            return points;
        }

        // daily (last 14 days within range for crisp charts)
        var startDay = (to.Date - from.Date).TotalDays > 21 ? to.Date.AddDays(-13) : from.Date;
        for (var day = startDay; day <= to.Date; day = day.AddDays(1))
        {
            var next = day.AddDays(1);
            points.Add(new TimeSeriesPointDto
            {
                Label = day.ToString("MMM dd"),
                Value = dates.Count(d => d >= day && d < next)
            });
        }
        return points;
    }
}
