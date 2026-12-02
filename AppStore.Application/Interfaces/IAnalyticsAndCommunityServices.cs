using AppStore.Application.DTOs;

namespace AppStore.Application.Interfaces;

public interface IAnalyticsService
{
    Task<DashboardAnalyticsDto> GetDashboardAsync(AnalyticsQuery query, CancellationToken ct = default);
    Task<IReadOnlyList<TimeSeriesPointDto>> GetVisitsSeriesAsync(AnalyticsQuery query, CancellationToken ct = default);
    Task<IReadOnlyList<TimeSeriesPointDto>> GetDownloadsSeriesAsync(AnalyticsQuery query, CancellationToken ct = default);
    Task<IReadOnlyList<RankedAppDto>> GetMostDownloadedAsync(int limit = 10, string dataScope = "all", CancellationToken ct = default);
    Task<IReadOnlyList<TimeSeriesPointDto>> GetRegistrationsSeriesAsync(AnalyticsQuery query, CancellationToken ct = default);
    Task RecordVisitAsync(RecordVisitRequest request, int? userId, CancellationToken ct = default);
}

public interface IReportService
{
    Task<ReportDataDto> GenerateReportAsync(ReportFilterQuery query, CancellationToken ct = default);
    Task<ExportFileResult> ExportReportAsync(ReportFilterQuery query, CancellationToken ct = default);
}

public interface ICoffeeService
{
    Task<CoffeeSettingsDto> GetSettingsAsync(CancellationToken ct = default);
    Task<CoffeeSettingsDto> UpdateSettingsAsync(UpdateCoffeeSettingsRequest request, int adminUserId, CancellationToken ct = default);
    Task<IReadOnlyList<CoffeeDonationDto>> GetDonationsAsync(CancellationToken ct = default);
    Task<CoffeeDonationDto> SubmitDonationAsync(SubmitCoffeeDonationRequest request, int? userId, CancellationToken ct = default);
    Task<CoffeeDonationDto> VerifyDonationAsync(int id, VerifyCoffeeDonationRequest request, int adminUserId, CancellationToken ct = default);
}

public interface INotificationService
{
    Task<IReadOnlyList<NotificationDto>> GetAdminNotificationsAsync(CancellationToken ct = default);
    Task<IReadOnlyList<NotificationDto>> GetUserNotificationsAsync(int userId, CancellationToken ct = default);
    Task MarkAsReadAsync(int notificationId, CancellationToken ct = default);
    Task CreateNotificationAsync(string title, string message, string type, string? targetRole = "Admin", int? userId = null, string? actionUrl = null, CancellationToken ct = default);
}

public interface ISettingsService
{
    Task<PlatformSettingsDto> GetPlatformSettingsAsync(CancellationToken ct = default);
    Task<PlatformSettingsDto> UpdatePlatformSettingsAsync(UpdatePlatformSettingsRequest request, int adminUserId, CancellationToken ct = default);
    Task<AdminAuthSmtpSettingsDto> GetAdminAuthSmtpSettingsAsync(CancellationToken ct = default);
    Task<AdminAuthSmtpSettingsDto> UpdateAdminAuthSmtpSettingsAsync(UpdateAdminAuthSmtpSettingsRequest request, int adminUserId, CancellationToken ct = default);
    Task<bool> IsAdminOtpEnabledAsync(CancellationToken ct = default);
}
