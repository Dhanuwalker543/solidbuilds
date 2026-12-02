using System.Text.Json;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public class CoffeeService : ICoffeeService
{
    private readonly IUnitOfWork _uow;

    public CoffeeService(IUnitOfWork uow)
    {
        _uow = uow;
    }

    public async Task<CoffeeSettingsDto> GetSettingsAsync(CancellationToken ct = default)
    {
        var items = await _uow.Repository<PlatformSetting>().Query()
            .Where(s => s.Category == "Coffee")
            .ToDictionaryAsync(s => s.SettingKey, s => s.SettingValue, ct);

        var amounts = new List<decimal> { 99, 199, 499, 999 };
        if (items.TryGetValue("Coffee.SuggestedAmounts", out var amtJson) && !string.IsNullOrWhiteSpace(amtJson))
        {
            try { amounts = JsonSerializer.Deserialize<List<decimal>>(amtJson) ?? amounts; } catch { }
        }

        return new CoffeeSettingsDto
        {
            UpiId = items.GetValueOrDefault("Coffee.UpiId", "solidbuilds@okicici"),
            PayeeName = items.GetValueOrDefault("Coffee.PayeeName", "SolidBuilds Studio"),
            QrCodeImageUrl = string.IsNullOrWhiteSpace(items.GetValueOrDefault("Coffee.QrCodeImageUrl")) ? null : items["Coffee.QrCodeImageUrl"],
            SuggestedAmounts = amounts,
            PaymentInstructions = items.GetValueOrDefault("Coffee.PaymentInstructions", "Scan the UPI QR code or use your preferred Indian UPI app."),
            ThankYouMessage = items.GetValueOrDefault("Coffee.ThankYouMessage", "Submitted for verification.")
        };
    }

    public async Task<CoffeeSettingsDto> UpdateSettingsAsync(UpdateCoffeeSettingsRequest request, int adminUserId, CancellationToken ct = default)
    {
        await UpsertSettingAsync("Coffee.UpiId", request.UpiId.Trim(), "Coffee", ct);
        await UpsertSettingAsync("Coffee.PayeeName", request.PayeeName.Trim(), "Coffee", ct);
        await UpsertSettingAsync("Coffee.QrCodeImageUrl", request.QrCodeImageUrl?.Trim() ?? "", "Coffee", ct);
        await UpsertSettingAsync("Coffee.SuggestedAmounts", JsonSerializer.Serialize(request.SuggestedAmounts.Where(a => a > 0).Distinct().OrderBy(a => a).ToList()), "Coffee", ct);
        await UpsertSettingAsync("Coffee.PaymentInstructions", request.PaymentInstructions.Trim(), "Coffee", ct);
        await UpsertSettingAsync("Coffee.ThankYouMessage", request.ThankYouMessage.Trim(), "Coffee", ct);
        await _uow.SaveChangesAsync(ct);

        return await GetSettingsAsync(ct);
    }

    public async Task<IReadOnlyList<CoffeeDonationDto>> GetDonationsAsync(CancellationToken ct = default)
    {
        return await _uow.Repository<CoffeeDonation>().Query()
            .OrderByDescending(d => d.CreatedAt)
            .Take(100)
            .Select(d => new CoffeeDonationDto
            {
                Id = d.Id,
                DonorName = d.DonorName,
                DonorEmail = d.DonorEmail,
                AmountInr = d.AmountInr,
                UpiIdUsed = d.UpiIdUsed,
                UpiTransactionRef = d.UpiTransactionRef,
                Message = d.Message,
                VerificationStatus = d.VerificationStatus,
                CreatedAt = d.CreatedAt,
                VerifiedAt = d.VerifiedAt,
                IsSampleData = d.IsSampleData
            })
            .ToListAsync(ct);
    }

    public async Task<CoffeeDonationDto> SubmitDonationAsync(SubmitCoffeeDonationRequest request, int? userId, CancellationToken ct = default)
    {
        var settings = await GetSettingsAsync(ct);
        var entity = new CoffeeDonation
        {
            UserId = userId,
            DonorName = request.DonorName.Trim(),
            DonorEmail = request.DonorEmail?.Trim(),
            AmountInr = request.AmountInr,
            UpiIdUsed = settings.UpiId,
            UpiTransactionRef = request.UpiTransactionRef.Trim(),
            Message = request.Message?.Trim(),
            VerificationStatus = "PendingVerification",
            CreatedAt = DateTime.UtcNow,
            IsSampleData = false
        };

        await _uow.Repository<CoffeeDonation>().AddAsync(entity, ct);
        await _uow.SaveChangesAsync(ct);

        return new CoffeeDonationDto
        {
            Id = entity.Id,
            DonorName = entity.DonorName,
            DonorEmail = entity.DonorEmail,
            AmountInr = entity.AmountInr,
            UpiIdUsed = entity.UpiIdUsed,
            UpiTransactionRef = entity.UpiTransactionRef,
            Message = entity.Message,
            VerificationStatus = entity.VerificationStatus,
            CreatedAt = entity.CreatedAt,
            IsSampleData = false
        };
    }

    public async Task<CoffeeDonationDto> VerifyDonationAsync(int id, VerifyCoffeeDonationRequest request, int adminUserId, CancellationToken ct = default)
    {
        if (request.VerificationStatus is not ("Verified" or "Rejected" or "PendingVerification"))
            throw new BadRequestException("Invalid verification status.");

        var repo = _uow.Repository<CoffeeDonation>();
        var entity = await repo.Query(false).FirstOrDefaultAsync(d => d.Id == id, ct)
            ?? throw new NotFoundException($"Donation #{id} not found.");

        entity.VerificationStatus = request.VerificationStatus;
        entity.VerifiedByUserId = adminUserId;
        entity.VerifiedAt = request.VerificationStatus == "Verified" ? DateTime.UtcNow : null;
        repo.Update(entity);
        await _uow.SaveChangesAsync(ct);

        return new CoffeeDonationDto
        {
            Id = entity.Id,
            DonorName = entity.DonorName,
            DonorEmail = entity.DonorEmail,
            AmountInr = entity.AmountInr,
            UpiIdUsed = entity.UpiIdUsed,
            UpiTransactionRef = entity.UpiTransactionRef,
            Message = entity.Message,
            VerificationStatus = entity.VerificationStatus,
            CreatedAt = entity.CreatedAt,
            VerifiedAt = entity.VerifiedAt,
            IsSampleData = entity.IsSampleData
        };
    }

    private async Task UpsertSettingAsync(string key, string value, string category, CancellationToken ct)
    {
        var repo = _uow.Repository<PlatformSetting>();
        var existing = await repo.Query(false).FirstOrDefaultAsync(s => s.SettingKey == key, ct);
        if (existing is null)
        {
            await repo.AddAsync(new PlatformSetting { SettingKey = key, SettingValue = value, Category = category }, ct);
        }
        else
        {
            existing.SettingValue = value;
            repo.Update(existing);
        }
    }
}

public class NotificationService : INotificationService
{
    private readonly IUnitOfWork _uow;

    public NotificationService(IUnitOfWork uow)
    {
        _uow = uow;
    }

    public async Task<IReadOnlyList<NotificationDto>> GetAdminNotificationsAsync(CancellationToken ct = default)
    {
        return await _uow.Repository<Notification>().Query()
            .Where(n => n.TargetRole == "Admin")
            .OrderByDescending(n => n.CreatedAt)
            .Take(20)
            .Select(n => new NotificationDto
            {
                Id = n.Id,
                Title = n.Title,
                Message = n.Message,
                Type = n.Type,
                ActionUrl = n.ActionUrl,
                IsRead = n.IsRead,
                CreatedAt = n.CreatedAt
            })
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<NotificationDto>> GetUserNotificationsAsync(int userId, CancellationToken ct = default)
    {
        return await _uow.Repository<Notification>().Query()
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.CreatedAt)
            .Take(20)
            .Select(n => new NotificationDto
            {
                Id = n.Id,
                Title = n.Title,
                Message = n.Message,
                Type = n.Type,
                ActionUrl = n.ActionUrl,
                IsRead = n.IsRead,
                CreatedAt = n.CreatedAt
            })
            .ToListAsync(ct);
    }

    public async Task MarkAsReadAsync(int notificationId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<Notification>();
        var n = await repo.Query(false).FirstOrDefaultAsync(x => x.Id == notificationId, ct);
        if (n is null) return;
        n.IsRead = true;
        repo.Update(n);
        await _uow.SaveChangesAsync(ct);
    }

    public async Task CreateNotificationAsync(string title, string message, string type, string? targetRole = "Admin", int? userId = null, string? actionUrl = null, CancellationToken ct = default)
    {
        await _uow.Repository<Notification>().AddAsync(new Notification
        {
            Title = title,
            Message = message,
            Type = type,
            TargetRole = targetRole,
            UserId = userId,
            ActionUrl = actionUrl,
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        }, ct);
        await _uow.SaveChangesAsync(ct);
    }
}

public class SettingsService : ISettingsService
{
    private readonly IUnitOfWork _uow;
    private readonly Microsoft.Extensions.Configuration.IConfiguration _config;

    public SettingsService(IUnitOfWork uow, Microsoft.Extensions.Configuration.IConfiguration config)
    {
        _uow = uow;
        _config = config;
    }

    public async Task<PlatformSettingsDto> GetPlatformSettingsAsync(CancellationToken ct = default)
    {
        var map = await _uow.Repository<PlatformSetting>().Query()
            .Where(s => s.Category != "Coffee" && s.Category != "Smtp")
            .ToDictionaryAsync(s => s.SettingKey, s => s.SettingValue, ct);

        return new PlatformSettingsDto
        {
            PlatformName = map.GetValueOrDefault("Platform.Name", "SolidBuilds"),
            Tagline = map.GetValueOrDefault("Platform.Tagline", "Your destination for discovering exceptional applications."),
            SupportEmail = map.GetValueOrDefault("Platform.SupportEmail", "dhanusubramanir@gmail.com"),
            PrivacyDisclosure = map.GetValueOrDefault("Platform.PrivacyDisclosure", ""),
            RequireReviewApproval = string.Equals(map.GetValueOrDefault("Platform.RequireReviewApproval"), "true", StringComparison.OrdinalIgnoreCase),
            AllowPublicRegistration = !string.Equals(map.GetValueOrDefault("Platform.AllowPublicRegistration"), "false", StringComparison.OrdinalIgnoreCase)
        };
    }

    public async Task<PlatformSettingsDto> UpdatePlatformSettingsAsync(UpdatePlatformSettingsRequest request, int adminUserId, CancellationToken ct = default)
    {
        await Upsert("Platform.Name", request.PlatformName.Trim(), "General", ct);
        await Upsert("Platform.Tagline", request.Tagline.Trim(), "General", ct);
        await Upsert("Platform.SupportEmail", request.SupportEmail.Trim(), "General", ct);
        await Upsert("Platform.PrivacyDisclosure", request.PrivacyDisclosure.Trim(), "Privacy", ct);
        await Upsert("Platform.RequireReviewApproval", request.RequireReviewApproval.ToString().ToLowerInvariant(), "Moderation", ct);
        await Upsert("Platform.AllowPublicRegistration", request.AllowPublicRegistration.ToString().ToLowerInvariant(), "Auth", ct);
        await _uow.SaveChangesAsync(ct);

        return await GetPlatformSettingsAsync(ct);
    }

    public async Task<bool> IsAdminOtpEnabledAsync(CancellationToken ct = default)
    {
        var setting = await _uow.Repository<PlatformSetting>().Query()
            .FirstOrDefaultAsync(s => s.SettingKey == "Auth.AdminOtpEnabled", ct);
        return setting is not null && string.Equals(setting.SettingValue, "true", StringComparison.OrdinalIgnoreCase);
    }

    public async Task<AdminAuthSmtpSettingsDto> GetAdminAuthSmtpSettingsAsync(CancellationToken ct = default)
    {
        var map = await _uow.Repository<PlatformSetting>().Query()
            .Where(s => s.SettingKey == "Auth.AdminOtpEnabled" || s.SettingKey.StartsWith("Smtp."))
            .ToDictionaryAsync(s => s.SettingKey, s => s.SettingValue, ct);

        var portStr = map.GetValueOrDefault("Smtp.Port") ?? _config["Smtp:Port"];
        var port = int.TryParse(portStr, out var parsedPort) && parsedPort > 0 ? parsedPort : 587;
        var hasDbPass = !string.IsNullOrWhiteSpace(map.GetValueOrDefault("Smtp.Password"));
        var hasCfgPass = !string.IsNullOrWhiteSpace(_config["Smtp:Password"]);

        return new AdminAuthSmtpSettingsDto
        {
            AdminOtpEnabled = string.Equals(map.GetValueOrDefault("Auth.AdminOtpEnabled"), "true", StringComparison.OrdinalIgnoreCase),
            SmtpHost = map.GetValueOrDefault("Smtp.Host") ?? _config["Smtp:Host"] ?? string.Empty,
            SmtpPort = port,
            SmtpEnableSsl = !string.Equals(map.GetValueOrDefault("Smtp.EnableSsl") ?? _config["Smtp:EnableSsl"], "false", StringComparison.OrdinalIgnoreCase),
            SmtpUsername = map.GetValueOrDefault("Smtp.Username") ?? _config["Smtp:Username"] ?? string.Empty,
            SmtpFromEmail = map.GetValueOrDefault("Smtp.FromEmail") ?? _config["Smtp:FromEmail"] ?? string.Empty,
            SmtpFromName = map.GetValueOrDefault("Smtp.FromName") ?? "SolidBuilds",
            HasSmtpPassword = hasDbPass || hasCfgPass
        };
    }

    public async Task<AdminAuthSmtpSettingsDto> UpdateAdminAuthSmtpSettingsAsync(UpdateAdminAuthSmtpSettingsRequest request, int adminUserId, CancellationToken ct = default)
    {
        await Upsert("Auth.AdminOtpEnabled", request.AdminOtpEnabled ? "true" : "false", "Auth", ct);
        await Upsert("Smtp.Host", request.SmtpHost.Trim(), "Smtp", ct);
        await Upsert("Smtp.Port", request.SmtpPort.ToString(), "Smtp", ct);
        await Upsert("Smtp.EnableSsl", request.SmtpEnableSsl ? "true" : "false", "Smtp", ct);
        await Upsert("Smtp.Username", request.SmtpUsername.Trim(), "Smtp", ct);
        await Upsert("Smtp.FromEmail", request.SmtpFromEmail.Trim(), "Smtp", ct);
        await Upsert("Smtp.FromName", string.IsNullOrWhiteSpace(request.SmtpFromName) ? "SolidBuilds" : request.SmtpFromName.Trim(), "Smtp", ct);
        if (!string.IsNullOrWhiteSpace(request.SmtpPassword))
        {
            await Upsert("Smtp.Password", request.SmtpPassword, "Smtp", ct);
        }
        await _uow.SaveChangesAsync(ct);

        return await GetAdminAuthSmtpSettingsAsync(ct);
    }

    private async Task Upsert(string key, string value, string category, CancellationToken ct)
    {
        var repo = _uow.Repository<PlatformSetting>();
        var existing = await repo.Query(false).FirstOrDefaultAsync(s => s.SettingKey == key, ct);
        if (existing is null)
            await repo.AddAsync(new PlatformSetting { SettingKey = key, SettingValue = value, Category = category }, ct);
        else
        {
            existing.SettingValue = value;
            repo.Update(existing);
        }
    }
}
