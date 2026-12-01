using System.Text;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace AppStore.Infrastructure.Services;

public class ReportService : IReportService
{
    private readonly IUnitOfWork _uow;

    static ReportService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public ReportService(IUnitOfWork uow)
    {
        _uow = uow;
    }

    public async Task<ReportDataDto> GenerateReportAsync(ReportFilterQuery query, CancellationToken ct = default)
    {
        var from = query.From ?? DateTime.UtcNow.AddDays(-30);
        var to = query.To ?? DateTime.UtcNow;
        var scope = query.DataScope?.ToLowerInvariant() ?? "all";

        return (query.ReportType?.ToLowerInvariant()) switch
        {
            "visits" => await BuildVisitsReportAsync(from, to, scope, ct),
            "downloads" => await BuildDownloadsReportAsync(from, to, scope, ct),
            "most-downloaded" => await BuildMostDownloadedReportAsync(scope, ct),
            "users" => await BuildUsersReportAsync(from, to, scope, ct),
            "user-activity" => await BuildUserActivityReportAsync(from, to, scope, ct),
            "reviews" => await BuildReviewsReportAsync(from, to, scope, ct),
            "support" => await BuildSupportReportAsync(from, to, scope, ct),
            "categories" => await BuildCategoryPerformanceReportAsync(scope, ct),
            _ => throw new BadRequestException($"Unknown report type '{query.ReportType}'.")
        };
    }

    public async Task<ExportFileResult> ExportReportAsync(ReportFilterQuery query, CancellationToken ct = default)
    {
        var report = await GenerateReportAsync(query, ct);
        var format = query.Format?.ToLowerInvariant() ?? "csv";
        var stamp = DateTime.UtcNow.ToString("yyyyMMdd-HHmm");

        return format switch
        {
            "csv" => new ExportFileResult
            {
                Content = BuildCsv(report),
                ContentType = "text/csv",
                FileName = $"{report.ReportType}-{stamp}.csv"
            },
            "excel" or "xlsx" => new ExportFileResult
            {
                Content = BuildExcel(report),
                ContentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                FileName = $"{report.ReportType}-{stamp}.xlsx"
            },
            "pdf" => new ExportFileResult
            {
                Content = BuildPdf(report),
                ContentType = "application/pdf",
                FileName = $"{report.ReportType}-{stamp}.pdf"
            },
            _ => throw new BadRequestException("Unsupported export format. Use csv, excel, or pdf.")
        };
    }

    private async Task<ReportDataDto> BuildVisitsReportAsync(DateTime from, DateTime to, string scope, CancellationToken ct)
    {
        var data = await _uow.Repository<WebsiteVisit>().Query()
            .Where(v => v.VisitedAt >= from && v.VisitedAt <= to)
            .OrderByDescending(v => v.VisitedAt)
            .Take(250)
            .ToListAsync(ct);

        var filtered = ApplyScope(data, scope, x => x.IsSampleData).ToList();
        return new ReportDataDto
        {
            ReportType = "visits",
            Title = "Website Visits Report",
            Subtitle = $"{from:yyyy-MM-dd} to {to:yyyy-MM-dd} · {filtered.Count} records ({scope})",
            Columns = new[]
            {
                new ReportColumnDto { Key = "VisitedAt", Header = "Timestamp (UTC)" },
                new ReportColumnDto { Key = "Path", Header = "Route" },
                new ReportColumnDto { Key = "Country", Header = "Country" },
                new ReportColumnDto { Key = "City", Header = "City" },
                new ReportColumnDto { Key = "OperatingSystem", Header = "OS" },
                new ReportColumnDto { Key = "Browser", Header = "Browser" },
                new ReportColumnDto { Key = "DeviceType", Header = "Device" },
                new ReportColumnDto { Key = "Origin", Header = "Data Origin" }
            },
            Rows = filtered.Select(v => new Dictionary<string, object?>
            {
                ["VisitedAt"] = v.VisitedAt.ToString("yyyy-MM-dd HH:mm"),
                ["Path"] = v.Path,
                ["Country"] = v.Country,
                ["City"] = v.City ?? "—",
                ["OperatingSystem"] = v.OperatingSystem,
                ["Browser"] = v.Browser,
                ["DeviceType"] = v.DeviceType,
                ["Origin"] = v.IsSampleData ? "Sample" : "Live"
            }).ToList(),
            ChartSeries = filtered.GroupBy(v => v.Country).OrderByDescending(g => g.Count()).Take(8)
                .Select(g => new TimeSeriesPointDto { Label = g.Key, Value = g.Count() }).ToList()
        };
    }

    private async Task<ReportDataDto> BuildDownloadsReportAsync(DateTime from, DateTime to, string scope, CancellationToken ct)
    {
        var data = await _uow.Repository<ApplicationDownload>().Query()
            .Include(d => d.Application)
            .Include(d => d.User)
            .Where(d => d.DownloadedAt >= from && d.DownloadedAt <= to)
            .OrderByDescending(d => d.DownloadedAt)
            .Take(250)
            .ToListAsync(ct);

        var filtered = ApplyScope(data, scope, x => x.IsSampleData).ToList();
        return new ReportDataDto
        {
            ReportType = "downloads",
            Title = "Application Downloads Report",
            Subtitle = $"{from:yyyy-MM-dd} to {to:yyyy-MM-dd} · {filtered.Count} events",
            Columns = new[]
            {
                new ReportColumnDto { Key = "DownloadedAt", Header = "Downloaded At" },
                new ReportColumnDto { Key = "Application", Header = "Application" },
                new ReportColumnDto { Key = "User", Header = "User" },
                new ReportColumnDto { Key = "Platform", Header = "Platform" },
                new ReportColumnDto { Key = "Country", Header = "Country" },
                new ReportColumnDto { Key = "Browser", Header = "Browser" },
                new ReportColumnDto { Key = "Origin", Header = "Data Origin" }
            },
            Rows = filtered.Select(d => new Dictionary<string, object?>
            {
                ["DownloadedAt"] = d.DownloadedAt.ToString("yyyy-MM-dd HH:mm"),
                ["Application"] = d.Application.Name,
                ["User"] = d.User?.Email ?? "Guest",
                ["Platform"] = d.Platform ?? d.OperatingSystem ?? "Desktop",
                ["Country"] = d.Country ?? "—",
                ["Browser"] = d.Browser ?? "—",
                ["Origin"] = d.IsSampleData ? "Sample" : "Live"
            }).ToList(),
            ChartSeries = filtered.GroupBy(d => d.Application.Name).OrderByDescending(g => g.Count()).Take(8)
                .Select(g => new TimeSeriesPointDto { Label = g.Key, Value = g.Count() }).ToList()
        };
    }

    private async Task<ReportDataDto> BuildMostDownloadedReportAsync(string scope, CancellationToken ct)
    {
        var apps = await _uow.Repository<Domain.Entities.Application>().Query()
            .Include(a => a.Category)
            .OrderByDescending(a => a.TotalDownloads)
            .ToListAsync(ct);

        var filtered = ApplyScope(apps, scope, x => x.IsSampleData).ToList();
        return new ReportDataDto
        {
            ReportType = "most-downloaded",
            Title = "Most Downloaded Applications Report",
            Subtitle = $"Catalog Ranking · {filtered.Count} applications",
            Columns = new[]
            {
                new ReportColumnDto { Key = "Rank", Header = "Rank" },
                new ReportColumnDto { Key = "Name", Header = "Application" },
                new ReportColumnDto { Key = "Category", Header = "Category" },
                new ReportColumnDto { Key = "Version", Header = "Version" },
                new ReportColumnDto { Key = "TotalDownloads", Header = "Downloads" },
                new ReportColumnDto { Key = "AverageRating", Header = "Rating" },
                new ReportColumnDto { Key = "Status", Header = "Status" }
            },
            Rows = filtered.Select((a, idx) => new Dictionary<string, object?>
            {
                ["Rank"] = idx + 1,
                ["Name"] = a.Name,
                ["Category"] = a.Category.Name,
                ["Version"] = a.CurrentVersion,
                ["TotalDownloads"] = a.TotalDownloads,
                ["AverageRating"] = a.AverageRating,
                ["Status"] = a.Status
            }).ToList(),
            ChartSeries = filtered.Take(8).Select(a => new TimeSeriesPointDto { Label = a.Name, Value = a.TotalDownloads }).ToList()
        };
    }

    private async Task<ReportDataDto> BuildUsersReportAsync(DateTime from, DateTime to, string scope, CancellationToken ct)
    {
        var users = await _uow.Repository<User>().Query()
            .Include(u => u.Downloads)
            .Include(u => u.Reviews)
            .OrderByDescending(u => u.CreatedAt)
            .ToListAsync(ct);

        var filtered = ApplyScope(users, scope, x => x.IsSampleData).ToList();
        return new ReportDataDto
        {
            ReportType = "users",
            Title = "Registered Users Report",
            Subtitle = $"Total accounts: {filtered.Count} ({filtered.Count(u => u.IsActive)} active)",
            Columns = new[]
            {
                new ReportColumnDto { Key = "Id", Header = "User ID" },
                new ReportColumnDto { Key = "FullName", Header = "Full Name" },
                new ReportColumnDto { Key = "Email", Header = "Email" },
                new ReportColumnDto { Key = "Country", Header = "Country" },
                new ReportColumnDto { Key = "City", Header = "City" },
                new ReportColumnDto { Key = "Age", Header = "Age" },
                new ReportColumnDto { Key = "Status", Header = "Status" },
                new ReportColumnDto { Key = "CreatedAt", Header = "Registered At" }
            },
            Rows = filtered.Select(u => new Dictionary<string, object?>
            {
                ["Id"] = u.Id,
                ["FullName"] = u.FullName,
                ["Email"] = u.Email,
                ["Country"] = u.Country,
                ["City"] = u.City,
                ["Age"] = u.Age,
                ["Status"] = u.IsActive ? "Active" : "Inactive",
                ["CreatedAt"] = u.CreatedAt.ToString("yyyy-MM-dd")
            }).ToList(),
            ChartSeries = filtered.GroupBy(u => u.Country).OrderByDescending(g => g.Count())
                .Select(g => new TimeSeriesPointDto { Label = g.Key, Value = g.Count() }).ToList()
        };
    }

    private async Task<ReportDataDto> BuildUserActivityReportAsync(DateTime from, DateTime to, string scope, CancellationToken ct)
    {
        var logins = await _uow.Repository<UserLoginHistory>().Query()
            .Include(l => l.User)
            .Where(l => l.LoggedInAt >= from && l.LoggedInAt <= to)
            .OrderByDescending(l => l.LoggedInAt)
            .Take(200)
            .ToListAsync(ct);

        var filtered = ApplyScope(logins, scope, x => x.IsSampleData).ToList();
        return new ReportDataDto
        {
            ReportType = "user-activity",
            Title = "User Activity & Session Report",
            Subtitle = $"{filtered.Count} authentication events",
            Columns = new[]
            {
                new ReportColumnDto { Key = "LoggedInAt", Header = "Timestamp" },
                new ReportColumnDto { Key = "User", Header = "Account" },
                new ReportColumnDto { Key = "LoginType", Header = "Portal" },
                new ReportColumnDto { Key = "Browser", Header = "Browser" },
                new ReportColumnDto { Key = "OS", Header = "OS" },
                new ReportColumnDto { Key = "Location", Header = "Approx. Location" },
                new ReportColumnDto { Key = "Outcome", Header = "Outcome" }
            },
            Rows = filtered.Select(l => new Dictionary<string, object?>
            {
                ["LoggedInAt"] = l.LoggedInAt.ToString("yyyy-MM-dd HH:mm"),
                ["User"] = l.User.Email,
                ["LoginType"] = l.LoginType,
                ["Browser"] = l.Browser,
                ["OS"] = l.OperatingSystem,
                ["Location"] = l.ApproximateLocation,
                ["Outcome"] = l.Success ? "Success" : $"Failed ({l.FailureReason})"
            }).ToList(),
            ChartSeries = filtered.GroupBy(l => l.Browser).Select(g => new TimeSeriesPointDto { Label = g.Key, Value = g.Count() }).ToList()
        };
    }

    private async Task<ReportDataDto> BuildReviewsReportAsync(DateTime from, DateTime to, string scope, CancellationToken ct)
    {
        var reviews = await _uow.Repository<ApplicationReview>().Query()
            .Include(r => r.Application)
            .Include(r => r.User)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync(ct);

        var filtered = ApplyScope(reviews, scope, x => x.IsSampleData).ToList();
        return new ReportDataDto
        {
            ReportType = "reviews",
            Title = "Reviews & Ratings Report",
            Subtitle = $"{filtered.Count} community reviews",
            Columns = new[]
            {
                new ReportColumnDto { Key = "CreatedAt", Header = "Date" },
                new ReportColumnDto { Key = "Application", Header = "Application" },
                new ReportColumnDto { Key = "User", Header = "Reviewer" },
                new ReportColumnDto { Key = "Rating", Header = "Stars" },
                new ReportColumnDto { Key = "Status", Header = "Moderation" },
                new ReportColumnDto { Key = "Content", Header = "Excerpt" }
            },
            Rows = filtered.Select(r => new Dictionary<string, object?>
            {
                ["CreatedAt"] = r.CreatedAt.ToString("yyyy-MM-dd"),
                ["Application"] = r.Application.Name,
                ["User"] = r.User.FullName,
                ["Rating"] = r.Rating,
                ["Status"] = r.Status,
                ["Content"] = r.Content.Length > 72 ? r.Content[..72] + "..." : r.Content
            }).ToList(),
            ChartSeries = Enumerable.Range(1, 5).Select(s => new TimeSeriesPointDto
            {
                Label = $"{s} Stars",
                Value = filtered.Count(r => r.Rating == s)
            }).ToList()
        };
    }

    private async Task<ReportDataDto> BuildSupportReportAsync(DateTime from, DateTime to, string scope, CancellationToken ct)
    {
        var tickets = await _uow.Repository<SupportTicket>().Query()
            .Include(t => t.Application)
            .OrderByDescending(t => t.CreatedAt)
            .ToListAsync(ct);

        var filtered = ApplyScope(tickets, scope, x => x.IsSampleData).ToList();
        return new ReportDataDto
        {
            ReportType = "support",
            Title = "Support Queries Report",
            Subtitle = $"{filtered.Count} support tickets",
            Columns = new[]
            {
                new ReportColumnDto { Key = "TicketNumber", Header = "Ticket #" },
                new ReportColumnDto { Key = "Subject", Header = "Subject" },
                new ReportColumnDto { Key = "Category", Header = "Category" },
                new ReportColumnDto { Key = "Priority", Header = "Priority" },
                new ReportColumnDto { Key = "Status", Header = "Status" },
                new ReportColumnDto { Key = "Email", Header = "Requester" },
                new ReportColumnDto { Key = "CreatedAt", Header = "Created" }
            },
            Rows = filtered.Select(t => new Dictionary<string, object?>
            {
                ["TicketNumber"] = t.TicketNumber,
                ["Subject"] = t.Subject,
                ["Category"] = t.Category,
                ["Priority"] = t.Priority,
                ["Status"] = t.Status,
                ["Email"] = t.Email,
                ["CreatedAt"] = t.CreatedAt.ToString("yyyy-MM-dd")
            }).ToList(),
            ChartSeries = filtered.GroupBy(t => t.Status).Select(g => new TimeSeriesPointDto { Label = g.Key, Value = g.Count() }).ToList()
        };
    }

    private async Task<ReportDataDto> BuildCategoryPerformanceReportAsync(string scope, CancellationToken ct)
    {
        var cats = await _uow.Repository<ApplicationCategory>().Query()
            .Include(c => c.Applications)
            .OrderBy(c => c.DisplayOrder)
            .ToListAsync(ct);

        return new ReportDataDto
        {
            ReportType = "categories",
            Title = "Category Performance Report",
            Subtitle = $"{cats.Count} categories analyzed",
            Columns = new[]
            {
                new ReportColumnDto { Key = "Name", Header = "Category" },
                new ReportColumnDto { Key = "Status", Header = "Status" },
                new ReportColumnDto { Key = "AppCount", Header = "Applications" },
                new ReportColumnDto { Key = "TotalDownloads", Header = "Total Downloads" },
                new ReportColumnDto { Key = "AvgRating", Header = "Avg Rating" }
            },
            Rows = cats.Select(c =>
            {
                var apps = ApplyScope(c.Applications, scope, a => a.IsSampleData).ToList();
                var rated = apps.Where(a => a.ReviewCount > 0).ToList();
                return new Dictionary<string, object?>
                {
                    ["Name"] = c.Name,
                    ["Status"] = c.IsActive ? "Active" : "Inactive",
                    ["AppCount"] = apps.Count,
                    ["TotalDownloads"] = apps.Sum(a => a.TotalDownloads),
                    ["AvgRating"] = rated.Count == 0 ? 0m : Math.Round(rated.Average(a => a.AverageRating), 2)
                };
            }).ToList(),
            ChartSeries = cats.Select(c => new TimeSeriesPointDto
            {
                Label = c.Name,
                Value = c.Applications.Sum(a => a.TotalDownloads)
            }).ToList()
        };
    }

    private static IEnumerable<T> ApplyScope<T>(IEnumerable<T> source, string scope, Func<T, bool> isSample) => scope switch
    {
        "live" => source.Where(x => !isSample(x)),
        "sample" => source.Where(x => isSample(x)),
        _ => source
    };

    private static byte[] BuildCsv(ReportDataDto report)
    {
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(",", report.Columns.Select(c => EscapeCsv(c.Header))));
        foreach (var row in report.Rows)
        {
            sb.AppendLine(string.Join(",", report.Columns.Select(c => EscapeCsv(row.TryGetValue(c.Key, out var val) ? val?.ToString() : ""))));
        }
        return Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
    }

    private static string EscapeCsv(string? val)
    {
        if (string.IsNullOrEmpty(val)) return "\"\"";
        return $"\"{val.Replace("\"", "\"\"")}\"";
    }

    private static byte[] BuildExcel(ReportDataDto report)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("Report");
        ws.Cell(1, 1).Value = report.Title;
        ws.Cell(1, 1).Style.Font.Bold = true;
        ws.Cell(1, 1).Style.Font.FontSize = 14;
        ws.Cell(2, 1).Value = report.Subtitle;
        ws.Cell(2, 1).Style.Font.FontColor = XLColor.DimGray;

        for (var c = 0; c < report.Columns.Count; c++)
        {
            var cell = ws.Cell(4, c + 1);
            cell.Value = report.Columns[c].Header;
            cell.Style.Font.Bold = true;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#252728");
            cell.Style.Font.FontColor = XLColor.FromHtml("#F4F4F1");
        }

        for (var r = 0; r < report.Rows.Count; r++)
        {
            var row = report.Rows[r];
            for (var c = 0; c < report.Columns.Count; c++)
            {
                var key = report.Columns[c].Key;
                row.TryGetValue(key, out var val);
                ws.Cell(r + 5, c + 1).Value = val?.ToString() ?? string.Empty;
            }
        }

        ws.Columns().AdjustToContents();
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    private static byte[] BuildPdf(ReportDataDto report)
    {
        var doc = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4.Landscape());
                page.Margin(28);
                page.PageColor("#F4F4F1");
                page.DefaultTextStyle(x => x.FontSize(9).FontColor("#252728"));

                page.Header().Column(col =>
                {
                    col.Item().Text("SOLIDBUILDS · ANALYTICS REPORT").FontSize(8).LetterSpacing(0.15f).FontColor("#454849");
                    col.Item().PaddingTop(2).Text(report.Title).FontSize(18).SemiBold().FontColor("#181A1B");
                    col.Item().PaddingBottom(10).Text(report.Subtitle).FontSize(10).FontColor("#454849");
                });

                page.Content().Table(table =>
                {
                    table.ColumnsDefinition(cols =>
                    {
                        foreach (var _ in report.Columns)
                            cols.RelativeColumn();
                    });

                    table.Header(header =>
                    {
                        foreach (var col in report.Columns)
                        {
                            header.Cell().Background("#252728").Padding(6)
                                .Text(col.Header).FontColor("#F4F4F1").SemiBold().FontSize(8);
                        }
                    });

                    var rowIdx = 0;
                    foreach (var row in report.Rows.Take(100))
                    {
                        var bg = rowIdx++ % 2 == 0 ? "#FFFFFF" : "#E8E9E7";
                        foreach (var col in report.Columns)
                        {
                            row.TryGetValue(col.Key, out var val);
                            table.Cell().Background(bg).BorderBottom(0.5f).BorderColor("#D9DADB").Padding(5)
                                .Text(val?.ToString() ?? "—").FontSize(8);
                        }
                    }
                });

                page.Footer().AlignRight().Text(txt =>
                {
                    txt.Span($"Generated {report.GeneratedAt:yyyy-MM-dd HH:mm} UTC · Page ").FontSize(8).FontColor("#454849");
                    txt.CurrentPageNumber().FontSize(8);
                });
            });
        });

        return doc.GeneratePdf();
    }
}
