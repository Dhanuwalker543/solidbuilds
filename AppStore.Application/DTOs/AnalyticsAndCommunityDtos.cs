using System.ComponentModel.DataAnnotations;

namespace AppStore.Application.DTOs;

public class KpiMetricDto
{
    public string Key { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public long Value { get; set; }
    public decimal GrowthPercent { get; set; }
    public string TrendDirection { get; set; } = "up";
    public string Subtitle { get; set; } = string.Empty;
}

public class TimeSeriesPointDto
{
    public string Label { get; set; } = string.Empty;
    public long Value { get; set; }
    public long SecondaryValue { get; set; }
}

public class CategoryDownloadStatDto
{
    public int CategoryId { get; set; }
    public string CategoryName { get; set; } = string.Empty;
    public int AppCount { get; set; }
    public long TotalDownloads { get; set; }
    public decimal SharePercent { get; set; }
}

public class RankedAppDto
{
    public int Rank { get; set; }
    public int ApplicationId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string LogoUrl { get; set; } = string.Empty;
    public string CategoryName { get; set; } = string.Empty;
    public string Version { get; set; } = string.Empty;
    public long TotalDownloads { get; set; }
    public decimal AverageRating { get; set; }
    public decimal DownloadTrendPercent { get; set; }
}

public class BreakdownItemDto
{
    public string Label { get; set; } = string.Empty;
    public long Count { get; set; }
    public decimal Percentage { get; set; }
}

public class TrafficAnalyticsDto
{
    public IReadOnlyList<BreakdownItemDto> Countries { get; set; } = Array.Empty<BreakdownItemDto>();
    public IReadOnlyList<BreakdownItemDto> Cities { get; set; } = Array.Empty<BreakdownItemDto>();
    public IReadOnlyList<BreakdownItemDto> OperatingSystems { get; set; } = Array.Empty<BreakdownItemDto>();
    public IReadOnlyList<BreakdownItemDto> Browsers { get; set; } = Array.Empty<BreakdownItemDto>();
    public IReadOnlyList<BreakdownItemDto> Devices { get; set; } = Array.Empty<BreakdownItemDto>();
    public IReadOnlyList<BreakdownItemDto> ApproximateLocations { get; set; } = Array.Empty<BreakdownItemDto>();
}

public class ActivityFeedItemDto
{
    public string Type { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Actor { get; set; } = string.Empty;
    public DateTime OccurredAt { get; set; }
    public bool IsSampleData { get; set; }
}

public class DashboardAnalyticsDto
{
    public string DataScope { get; set; } = "all";
    public int SampleRecordCount { get; set; }
    public int LiveRecordCount { get; set; }
    public IReadOnlyList<KpiMetricDto> Kpis { get; set; } = Array.Empty<KpiMetricDto>();
    public IReadOnlyList<TimeSeriesPointDto> VisitSeries { get; set; } = Array.Empty<TimeSeriesPointDto>();
    public IReadOnlyList<TimeSeriesPointDto> DownloadSeries { get; set; } = Array.Empty<TimeSeriesPointDto>();
    public IReadOnlyList<TimeSeriesPointDto> RegistrationSeries { get; set; } = Array.Empty<TimeSeriesPointDto>();
    public IReadOnlyList<CategoryDownloadStatDto> CategoryDownloads { get; set; } = Array.Empty<CategoryDownloadStatDto>();
    public IReadOnlyList<RankedAppDto> MostDownloaded { get; set; } = Array.Empty<RankedAppDto>();
    public IReadOnlyList<RankedAppDto> LeastDownloaded { get; set; } = Array.Empty<RankedAppDto>();
    public int ActiveUsersCount { get; set; }
    public int InactiveUsersCount { get; set; }
    public TrafficAnalyticsDto Traffic { get; set; } = new();
    public IReadOnlyList<ActivityFeedItemDto> RecentActivities { get; set; } = Array.Empty<ActivityFeedItemDto>();
}

public class AnalyticsQuery
{
    public string Granularity { get; set; } = "daily"; // daily, weekly, monthly, yearly
    public DateTime? From { get; set; }
    public DateTime? To { get; set; }
    public string DataScope { get; set; } = "all"; // all, live, sample
}

public class RecordVisitRequest
{
    [MaxLength(300)]
    public string Path { get; set; } = "/";

    [MaxLength(500)]
    public string? Referrer { get; set; }

    [MaxLength(100)]
    public string? SessionId { get; set; }
}

public class ReportFilterQuery
{
    public string ReportType { get; set; } = "downloads";
    public string Granularity { get; set; } = "monthly";
    public DateTime? From { get; set; }
    public DateTime? To { get; set; }
    public string Format { get; set; } = "json"; // json, csv, excel, pdf
    public string DataScope { get; set; } = "all";
}

public class ReportColumnDto
{
    public string Key { get; set; } = string.Empty;
    public string Header { get; set; } = string.Empty;
}

public class ReportDataDto
{
    public string ReportType { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Subtitle { get; set; } = string.Empty;
    public DateTime GeneratedAt { get; set; } = DateTime.UtcNow;
    public IReadOnlyList<ReportColumnDto> Columns { get; set; } = Array.Empty<ReportColumnDto>();
    public IReadOnlyList<Dictionary<string, object?>> Rows { get; set; } = Array.Empty<Dictionary<string, object?>>();
    public IReadOnlyList<TimeSeriesPointDto> ChartSeries { get; set; } = Array.Empty<TimeSeriesPointDto>();
}

public class ExportFileResult
{
    public byte[] Content { get; set; } = Array.Empty<byte>();
    public string ContentType { get; set; } = "application/octet-stream";
    public string FileName { get; set; } = "report";
}

public class CoffeeSettingsDto
{
    public string UpiId { get; set; } = string.Empty;
    public string PayeeName { get; set; } = string.Empty;
    public string? QrCodeImageUrl { get; set; }
    public List<decimal> SuggestedAmounts { get; set; } = new() { 99, 199, 499, 999 };
    public string PaymentInstructions { get; set; } = string.Empty;
    public string ThankYouMessage { get; set; } = string.Empty;
}

public class UpdateCoffeeSettingsRequest
{
    [Required, MaxLength(150)]
    public string UpiId { get; set; } = string.Empty;

    [Required, MaxLength(150)]
    public string PayeeName { get; set; } = string.Empty;

    public string? QrCodeImageUrl { get; set; }
    public List<decimal> SuggestedAmounts { get; set; } = new() { 99, 199, 499, 999 };

    [Required, MaxLength(1000)]
    public string PaymentInstructions { get; set; } = string.Empty;

    [Required, MaxLength(500)]
    public string ThankYouMessage { get; set; } = string.Empty;
}

public class CoffeeDonationDto
{
    public int Id { get; set; }
    public string DonorName { get; set; } = string.Empty;
    public string? DonorEmail { get; set; }
    public decimal AmountInr { get; set; }
    public string UpiIdUsed { get; set; } = string.Empty;
    public string? UpiTransactionRef { get; set; }
    public string? Message { get; set; }
    public string VerificationStatus { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public bool IsSampleData { get; set; }
}

public class SubmitCoffeeDonationRequest : IHoneypotRequest
{
    [Required, MaxLength(120)]
    public string DonorName { get; set; } = "Supporter";

    [EmailAddress, MaxLength(180)]
    public string? DonorEmail { get; set; }

    [Range(1, 100000)]
    public decimal AmountInr { get; set; }

    [Required, MaxLength(120)]
    public string UpiTransactionRef { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Message { get; set; }

    [MaxLength(200)]
    public string? HpWebsite { get; set; }
}

public class VerifyCoffeeDonationRequest
{
    [Required]
    public string VerificationStatus { get; set; } = "Verified";
}

public class NotificationDto
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public string? ActionUrl { get; set; }
    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class PlatformSettingsDto
{
    public string PlatformName { get; set; } = "SolidBuilds";
    public string Tagline { get; set; } = "Your destination for discovering exceptional applications.";
    public string SupportEmail { get; set; } = "dhanusubramanir@gmail.com";
    public string PrivacyDisclosure { get; set; } = string.Empty;
    public bool RequireReviewApproval { get; set; }
    public bool AllowPublicRegistration { get; set; } = true;
}

public class UpdatePlatformSettingsRequest : PlatformSettingsDto { }

public class AdminAuthSmtpSettingsDto
{
    public bool AdminOtpEnabled { get; set; }
    public string SmtpHost { get; set; } = string.Empty;
    public int SmtpPort { get; set; } = 587;
    public bool SmtpEnableSsl { get; set; } = true;
    public string SmtpUsername { get; set; } = string.Empty;
    public string SmtpFromEmail { get; set; } = string.Empty;
    public string SmtpFromName { get; set; } = "SolidBuilds";
    public bool HasSmtpPassword { get; set; }
}

public class UpdateAdminAuthSmtpSettingsRequest
{
    public bool AdminOtpEnabled { get; set; }

    [MaxLength(200)]
    public string SmtpHost { get; set; } = string.Empty;

    [Range(1, 65535)]
    public int SmtpPort { get; set; } = 587;

    public bool SmtpEnableSsl { get; set; } = true;

    [MaxLength(200)]
    public string SmtpUsername { get; set; } = string.Empty;

    [MaxLength(200)]
    public string? SmtpPassword { get; set; }

    [MaxLength(200)]
    public string SmtpFromEmail { get; set; } = string.Empty;

    [MaxLength(120)]
    public string SmtpFromName { get; set; } = "SolidBuilds";
}

public class TestSmtpRequest
{
    [Required, EmailAddress, MaxLength(180)]
    public string RecipientEmail { get; set; } = string.Empty;
}

public class TestSmtpResultDto
{
    public bool Sent { get; set; }
    public string Message { get; set; } = string.Empty;
}
