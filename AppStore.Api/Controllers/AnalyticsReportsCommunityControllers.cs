using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppStore.Api.Controllers;

[ApiController]
[Route("api/analytics")]
public class AnalyticsController : ControllerBase
{
    private readonly IAnalyticsService _analytics;
    private readonly IRequestContextService _ctx;

    public AnalyticsController(IAnalyticsService analytics, IRequestContextService ctx)
    {
        _analytics = analytics;
        _ctx = ctx;
    }

    [HttpGet("dashboard")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<DashboardAnalyticsDto>>> GetDashboard([FromQuery] AnalyticsQuery query, CancellationToken ct)
    {
        return Ok(ApiResponse<DashboardAnalyticsDto>.Ok(await _analytics.GetDashboardAsync(query, ct)));
    }

    [HttpGet("visits")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<TimeSeriesPointDto>>>> GetVisits([FromQuery] AnalyticsQuery query, CancellationToken ct)
    {
        return Ok(ApiResponse<IReadOnlyList<TimeSeriesPointDto>>.Ok(await _analytics.GetVisitsSeriesAsync(query, ct)));
    }

    [HttpGet("downloads")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<TimeSeriesPointDto>>>> GetDownloads([FromQuery] AnalyticsQuery query, CancellationToken ct)
    {
        return Ok(ApiResponse<IReadOnlyList<TimeSeriesPointDto>>.Ok(await _analytics.GetDownloadsSeriesAsync(query, ct)));
    }

    [HttpGet("most-downloaded")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<RankedAppDto>>>> GetMostDownloaded([FromQuery] int limit = 10, [FromQuery] string dataScope = "all", CancellationToken ct = default)
    {
        return Ok(ApiResponse<IReadOnlyList<RankedAppDto>>.Ok(await _analytics.GetMostDownloadedAsync(limit, dataScope, ct)));
    }

    [HttpGet("registrations")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<TimeSeriesPointDto>>>> GetRegistrations([FromQuery] AnalyticsQuery query, CancellationToken ct)
    {
        return Ok(ApiResponse<IReadOnlyList<TimeSeriesPointDto>>.Ok(await _analytics.GetRegistrationsSeriesAsync(query, ct)));
    }

    [HttpPost("track-visit")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<object>>> TrackVisit([FromBody] RecordVisitRequest request, CancellationToken ct)
    {
        await _analytics.RecordVisitAsync(request, _ctx.GetCurrentUserId(), ct);
        return Ok(ApiResponse<object>.Ok(new { recorded = true }));
    }
}

[ApiController]
[Route("api/reports")]
[Authorize(Roles = "Admin")]
public class ReportsController : ControllerBase
{
    private readonly IReportService _reports;

    public ReportsController(IReportService reports)
    {
        _reports = reports;
    }

    [HttpGet("preview")]
    public async Task<ActionResult<ApiResponse<ReportDataDto>>> Preview([FromQuery] ReportFilterQuery query, CancellationToken ct)
        => Ok(ApiResponse<ReportDataDto>.Ok(await _reports.GenerateReportAsync(query, ct)));

    [HttpGet("users")]
    public async Task<ActionResult<ApiResponse<ReportDataDto>>> Users([FromQuery] ReportFilterQuery query, CancellationToken ct)
    {
        query.ReportType = "users";
        return Ok(ApiResponse<ReportDataDto>.Ok(await _reports.GenerateReportAsync(query, ct)));
    }

    [HttpGet("downloads")]
    public async Task<ActionResult<ApiResponse<ReportDataDto>>> Downloads([FromQuery] ReportFilterQuery query, CancellationToken ct)
    {
        query.ReportType = "downloads";
        return Ok(ApiResponse<ReportDataDto>.Ok(await _reports.GenerateReportAsync(query, ct)));
    }

    [HttpGet("visits")]
    public async Task<ActionResult<ApiResponse<ReportDataDto>>> Visits([FromQuery] ReportFilterQuery query, CancellationToken ct)
    {
        query.ReportType = "visits";
        return Ok(ApiResponse<ReportDataDto>.Ok(await _reports.GenerateReportAsync(query, ct)));
    }

    [HttpGet("export")]
    public async Task<IActionResult> Export([FromQuery] ReportFilterQuery query, CancellationToken ct)
    {
        var file = await _reports.ExportReportAsync(query, ct);
        return File(file.Content, file.ContentType, file.FileName);
    }
}

[ApiController]
[Route("api")]
public class CommunityAndSettingsController : ControllerBase
{
    private readonly ICoffeeService _coffee;
    private readonly INotificationService _notifications;
    private readonly ISettingsService _settings;
    private readonly IFileStorageService _storage;
    private readonly IEmailSender _emailSender;
    private readonly IRequestContextService _ctx;

    public CommunityAndSettingsController(
        ICoffeeService coffee,
        INotificationService notifications,
        ISettingsService settings,
        IFileStorageService storage,
        IEmailSender emailSender,
        IRequestContextService ctx)
    {
        _coffee = coffee;
        _notifications = notifications;
        _settings = settings;
        _storage = storage;
        _emailSender = emailSender;
        _ctx = ctx;
    }

    [HttpGet("coffee")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<CoffeeSettingsDto>>> GetCoffeeSettings(CancellationToken ct)
        => Ok(ApiResponse<CoffeeSettingsDto>.Ok(await _coffee.GetSettingsAsync(ct)));

    [HttpPut("coffee")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<CoffeeSettingsDto>>> UpdateCoffeeSettings([FromBody] UpdateCoffeeSettingsRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        return Ok(ApiResponse<CoffeeSettingsDto>.Ok(await _coffee.UpdateSettingsAsync(request, adminId, ct), "UPI coffee settings saved."));
    }

    [HttpGet("coffee/donations")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<CoffeeDonationDto>>>> GetDonations(CancellationToken ct)
        => Ok(ApiResponse<IReadOnlyList<CoffeeDonationDto>>.Ok(await _coffee.GetDonationsAsync(ct)));

    [HttpPost("coffee/donations")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<CoffeeDonationDto>>> SubmitDonation([FromBody] SubmitCoffeeDonationRequest request, CancellationToken ct)
    {
        var created = await _coffee.SubmitDonationAsync(request, _ctx.GetCurrentUserId(), ct);
        return Ok(ApiResponse<CoffeeDonationDto>.Ok(created, "Submitted for manual verification. Payment is pending review."));
    }

    [HttpPut("coffee/donations/{id:int}/verify")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<CoffeeDonationDto>>> VerifyDonation(int id, [FromBody] VerifyCoffeeDonationRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        return Ok(ApiResponse<CoffeeDonationDto>.Ok(await _coffee.VerifyDonationAsync(id, request, adminId, ct), "Donation verification status updated."));
    }

    [HttpGet("notifications")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<NotificationDto>>>> GetNotifications(CancellationToken ct)
    {
        if (_ctx.IsAdmin())
            return Ok(ApiResponse<IReadOnlyList<NotificationDto>>.Ok(await _notifications.GetAdminNotificationsAsync(ct)));

        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        return Ok(ApiResponse<IReadOnlyList<NotificationDto>>.Ok(await _notifications.GetUserNotificationsAsync(userId, ct)));
    }

    [HttpPut("notifications/{id:int}/read")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<object>>> MarkRead(int id, CancellationToken ct)
    {
        await _notifications.MarkAsReadAsync(id, ct);
        return Ok(ApiResponse<object>.Ok(new { read = true }));
    }

    [HttpGet("settings")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<PlatformSettingsDto>>> GetSettings(CancellationToken ct)
        => Ok(ApiResponse<PlatformSettingsDto>.Ok(await _settings.GetPlatformSettingsAsync(ct)));

    [HttpPut("settings")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<PlatformSettingsDto>>> UpdateSettings([FromBody] UpdatePlatformSettingsRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        return Ok(ApiResponse<PlatformSettingsDto>.Ok(await _settings.UpdatePlatformSettingsAsync(request, adminId, ct), "Platform settings saved."));
    }

    [HttpGet("settings/admin/auth-smtp")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<AdminAuthSmtpSettingsDto>>> GetAuthSmtpSettings(CancellationToken ct)
        => Ok(ApiResponse<AdminAuthSmtpSettingsDto>.Ok(await _settings.GetAdminAuthSmtpSettingsAsync(ct)));

    [HttpPut("settings/admin/auth-smtp")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<AdminAuthSmtpSettingsDto>>> UpdateAuthSmtpSettings([FromBody] UpdateAdminAuthSmtpSettingsRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var updated = await _settings.UpdateAdminAuthSmtpSettingsAsync(request, adminId, ct);
        return Ok(ApiResponse<AdminAuthSmtpSettingsDto>.Ok(updated, "Admin OTP and SMTP settings saved."));
    }

    [HttpPost("settings/admin/test-smtp")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<TestSmtpResultDto>>> TestSmtp([FromBody] TestSmtpRequest request, CancellationToken ct)
    {
        var (sent, diagnostic) = await _emailSender.SendDetailedEmailAsync(
            request.RecipientEmail.Trim(),
            "SolidBuilds SMTP Configuration Test",
            $"This is a verification email from SolidBuilds Administrator Settings at {DateTime.UtcNow:u}.",
            ct);
        return Ok(ApiResponse<TestSmtpResultDto>.Ok(new TestSmtpResultDto { Sent = sent, Message = diagnostic }, diagnostic));
    }

    [HttpPost("media/upload")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> UploadMedia(IFormFile file, [FromQuery] string folder = "logos", CancellationToken ct = default)
    {
        if (file is null || file.Length == 0)
            throw new BadRequestException("Please select an image file.");

        await using var stream = file.OpenReadStream();
        var url = await _storage.SaveMediaFileAsync(stream, file.FileName, folder, ct);
        return Ok(ApiResponse<object>.Ok(new { url, fileName = file.FileName }, "Media uploaded."));
    }

    [HttpPost("media/extract-apk-logo")]
    [Authorize(Roles = "Admin")]
    [RequestSizeLimit(260L * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 260L * 1024 * 1024)]
    public async Task<ActionResult<ApiResponse<object>>> ExtractApkLogo(IFormFile file, CancellationToken ct = default)
    {
        if (file is null || file.Length == 0)
            throw new BadRequestException("Please select an APK file.");

        await using var stream = file.OpenReadStream();
        var url = await _storage.ExtractLogoFromApkAsync(stream, file.FileName, ct);
        var message = url is not null
            ? "Extracted application icon from APK."
            : "No raster launcher icon found in APK; using current logo.";
        return Ok(ApiResponse<object>.Ok(new { url }, message));
    }
}
