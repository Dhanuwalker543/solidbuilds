using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace AppStore.Infrastructure.Persistence;

public class AppStoreDbContext : DbContext
{
    public AppStoreDbContext(DbContextOptions<AppStoreDbContext> options) : base(options) { }

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<UtcNullableDateTimeConverter>();
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<ApplicationCategory> ApplicationCategories => Set<ApplicationCategory>();
    public DbSet<Domain.Entities.Application> Applications => Set<Domain.Entities.Application>();
    public DbSet<ApplicationVersion> ApplicationVersions => Set<ApplicationVersion>();
    public DbSet<ApplicationFile> ApplicationFiles => Set<ApplicationFile>();
    public DbSet<ApplicationScreenshot> ApplicationScreenshots => Set<ApplicationScreenshot>();
    public DbSet<ApplicationDownload> ApplicationDownloads => Set<ApplicationDownload>();
    public DbSet<ApplicationReview> ApplicationReviews => Set<ApplicationReview>();
    public DbSet<WebsiteVisit> WebsiteVisits => Set<WebsiteVisit>();
    public DbSet<UserLoginHistory> UserLoginHistory => Set<UserLoginHistory>();
    public DbSet<SupportTicket> SupportTickets => Set<SupportTicket>();
    public DbSet<SupportTicketReply> SupportTicketReplies => Set<SupportTicketReply>();
    public DbSet<CoffeeDonation> CoffeeDonations => Set<CoffeeDonation>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<AdminActivityLog> AdminActivityLogs => Set<AdminActivityLog>();
    public DbSet<PlatformSetting> PlatformSettings => Set<PlatformSetting>();
    public DbSet<SecurityEvent> SecurityEvents => Set<SecurityEvent>();
    public DbSet<BlockedIpRule> BlockedIpRules => Set<BlockedIpRule>();
    public DbSet<StoredAsset> StoredAssets => Set<StoredAsset>();
    public DbSet<TelegramSourceFile> TelegramSourceFiles => Set<TelegramSourceFile>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Users
        modelBuilder.Entity<User>(e =>
        {
            e.ToTable("Users");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.Email).IsUnique();
            e.HasIndex(x => x.IsActive);
            e.HasIndex(x => x.CreatedAt);
            e.Property(x => x.FullName).HasMaxLength(120).IsRequired();
            e.Property(x => x.Email).HasMaxLength(180).IsRequired();
            e.Property(x => x.PasswordHash).HasMaxLength(255).IsRequired();
            e.Property(x => x.PhoneNumber).HasMaxLength(30).IsRequired();
            e.Property(x => x.Country).HasMaxLength(100).IsRequired();
            e.Property(x => x.State).HasMaxLength(100).IsRequired();
            e.Property(x => x.City).HasMaxLength(100).IsRequired();
            e.Property(x => x.ProfilePictureUrl).HasMaxLength(500);
            e.Property(x => x.RegistrationIp).HasMaxLength(64);
            e.Property(x => x.LastLoginIp).HasMaxLength(64);
        });

        // Roles
        modelBuilder.Entity<Role>(e =>
        {
            e.ToTable("Roles");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.Name).IsUnique();
            e.Property(x => x.Name).HasMaxLength(50).IsRequired();
            e.Property(x => x.Description).HasMaxLength(250);
        });

        // UserRoles
        modelBuilder.Entity<UserRole>(e =>
        {
            e.ToTable("UserRoles");
            e.HasKey(x => x.Id);
            e.HasIndex(x => new { x.UserId, x.RoleId }).IsUnique();
            e.HasOne(x => x.User).WithMany(u => u.UserRoles).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Role).WithMany(r => r.UserRoles).HasForeignKey(x => x.RoleId).OnDelete(DeleteBehavior.Cascade);
        });

        // ApplicationCategories
        modelBuilder.Entity<ApplicationCategory>(e =>
        {
            e.ToTable("ApplicationCategories");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.Name).IsUnique();
            e.HasIndex(x => x.Slug).IsUnique();
            e.HasIndex(x => x.DisplayOrder);
            e.Property(x => x.Name).HasMaxLength(100).IsRequired();
            e.Property(x => x.Slug).HasMaxLength(120).IsRequired();
            e.Property(x => x.Description).HasMaxLength(500);
            e.Property(x => x.Icon).HasMaxLength(100);
            e.Property(x => x.ImageUrl).HasMaxLength(500);
        });

        // Applications
        modelBuilder.Entity<Domain.Entities.Application>(e =>
        {
            e.ToTable("Applications");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.Name);
            e.HasIndex(x => x.Slug).IsUnique();
            e.HasIndex(x => x.Status);
            e.HasIndex(x => x.CategoryId);
            e.HasIndex(x => x.TotalDownloads);
            e.Property(x => x.Name).HasMaxLength(150).IsRequired();
            e.Property(x => x.Slug).HasMaxLength(180).IsRequired();
            e.Property(x => x.LogoUrl).HasMaxLength(500).IsRequired();
            e.Property(x => x.BannerUrl).HasMaxLength(500);
            e.Property(x => x.ShortDescription).HasMaxLength(300).IsRequired();
            e.Property(x => x.CurrentVersion).HasMaxLength(50).IsRequired();
            e.Property(x => x.ApplicationSize).HasMaxLength(50).IsRequired();
            e.Property(x => x.MinimumRequirements).HasMaxLength(1000);
            e.Property(x => x.SupportedPlatforms).HasMaxLength(300).IsRequired();
            e.Property(x => x.DeveloperName).HasMaxLength(150).IsRequired();
            e.Property(x => x.ApplicationWebsite).HasMaxLength(500);
            e.Property(x => x.PrivacyPolicyUrl).HasMaxLength(500);
            e.Property(x => x.PublishMethod).HasMaxLength(30).IsRequired();
            e.Property(x => x.ExternalDownloadUrl).HasMaxLength(1000);
            e.Property(x => x.ModTag).HasMaxLength(80);
            e.Property(x => x.ModDescription).HasMaxLength(2000);
            e.Property(x => x.Status).HasMaxLength(30).IsRequired();
            e.Property(x => x.AverageRating).HasPrecision(3, 2);

            e.HasOne(x => x.Category).WithMany(c => c.Applications).HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.CreatedByUser).WithMany().HasForeignKey(x => x.CreatedByUserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.ApprovedByUser).WithMany().HasForeignKey(x => x.ApprovedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        // ApplicationFiles
        modelBuilder.Entity<ApplicationFile>(e =>
        {
            e.ToTable("ApplicationFiles");
            e.HasKey(x => x.Id);
            e.Property(x => x.OriginalFileName).HasMaxLength(255).IsRequired();
            e.Property(x => x.StoredFileName).HasMaxLength(255).IsRequired();
            e.Property(x => x.RelativePath).HasMaxLength(500).IsRequired();
            e.Property(x => x.ContentType).HasMaxLength(150).IsRequired();
            e.Property(x => x.FileExtension).HasMaxLength(20).IsRequired();
            e.Property(x => x.Sha256Hash).HasMaxLength(128).IsRequired();
            e.HasOne(x => x.Application).WithMany(a => a.Files).HasForeignKey(x => x.ApplicationId).OnDelete(DeleteBehavior.Cascade);
        });

        // ApplicationVersions
        modelBuilder.Entity<ApplicationVersion>(e =>
        {
            e.ToTable("ApplicationVersions");
            e.HasKey(x => x.Id);
            e.Property(x => x.VersionNumber).HasMaxLength(50).IsRequired();
            e.Property(x => x.ApplicationSize).HasMaxLength(50).IsRequired();
            e.Property(x => x.ExternalDownloadUrl).HasMaxLength(1000);
            e.HasOne(x => x.Application).WithMany(a => a.Versions).HasForeignKey(x => x.ApplicationId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.ApplicationFile).WithMany().HasForeignKey(x => x.ApplicationFileId).OnDelete(DeleteBehavior.Restrict);
        });

        // ApplicationScreenshots
        modelBuilder.Entity<ApplicationScreenshot>(e =>
        {
            e.ToTable("ApplicationScreenshots");
            e.HasKey(x => x.Id);
            e.Property(x => x.ImageUrl).HasMaxLength(500).IsRequired();
            e.Property(x => x.Caption).HasMaxLength(200);
            e.HasOne(x => x.Application).WithMany(a => a.Screenshots).HasForeignKey(x => x.ApplicationId).OnDelete(DeleteBehavior.Cascade);
        });

        // ApplicationDownloads
        modelBuilder.Entity<ApplicationDownload>(e =>
        {
            e.ToTable("ApplicationDownloads");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.DownloadedAt);
            e.HasIndex(x => new { x.ApplicationId, x.DownloadedAt });
            e.Property(x => x.IpAddress).HasMaxLength(64).IsRequired();
            e.Property(x => x.Country).HasMaxLength(100);
            e.Property(x => x.City).HasMaxLength(100);
            e.Property(x => x.Platform).HasMaxLength(50);
            e.Property(x => x.Browser).HasMaxLength(100);
            e.Property(x => x.OperatingSystem).HasMaxLength(100);
            e.Property(x => x.DeviceType).HasMaxLength(50);

            e.HasOne(x => x.Application).WithMany(a => a.Downloads).HasForeignKey(x => x.ApplicationId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.ApplicationVersion).WithMany().HasForeignKey(x => x.ApplicationVersionId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.User).WithMany(u => u.Downloads).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.SetNull);
        });

        // ApplicationReviews
        modelBuilder.Entity<ApplicationReview>(e =>
        {
            e.ToTable("ApplicationReviews");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.Status);
            e.HasIndex(x => new { x.ApplicationId, x.Status });
            e.Property(x => x.Title).HasMaxLength(150);
            e.Property(x => x.Content).HasMaxLength(2000).IsRequired();
            e.Property(x => x.Status).HasMaxLength(30).IsRequired();
            e.Property(x => x.ReportReason).HasMaxLength(500);
            e.Property(x => x.ModerationNotes).HasMaxLength(500);

            e.HasOne(x => x.Application).WithMany(a => a.Reviews).HasForeignKey(x => x.ApplicationId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.User).WithMany(u => u.Reviews).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        // WebsiteVisits
        modelBuilder.Entity<WebsiteVisit>(e =>
        {
            e.ToTable("WebsiteVisits");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.VisitedAt);
            e.HasIndex(x => x.Country);
            e.Property(x => x.Path).HasMaxLength(300).IsRequired();
            e.Property(x => x.Referrer).HasMaxLength(500);
            e.Property(x => x.SessionId).HasMaxLength(100);
            e.Property(x => x.IpAddress).HasMaxLength(64).IsRequired();
            e.Property(x => x.Country).HasMaxLength(100).IsRequired();
            e.Property(x => x.City).HasMaxLength(100);
            e.Property(x => x.ApproximateLocation).HasMaxLength(200);
            e.Property(x => x.OperatingSystem).HasMaxLength(100).IsRequired();
            e.Property(x => x.Browser).HasMaxLength(100).IsRequired();
            e.Property(x => x.DeviceType).HasMaxLength(50).IsRequired();
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.SetNull);
        });

        // UserLoginHistory
        modelBuilder.Entity<UserLoginHistory>(e =>
        {
            e.ToTable("UserLoginHistory");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.LoggedInAt);
            e.Property(x => x.LoginType).HasMaxLength(20).IsRequired();
            e.Property(x => x.IpAddress).HasMaxLength(64).IsRequired();
            e.Property(x => x.Browser).HasMaxLength(100).IsRequired();
            e.Property(x => x.OperatingSystem).HasMaxLength(100).IsRequired();
            e.Property(x => x.Device).HasMaxLength(100).IsRequired();
            e.Property(x => x.ApproximateLocation).HasMaxLength(200).IsRequired();
            e.Property(x => x.FailureReason).HasMaxLength(200);
            e.HasOne(x => x.User).WithMany(u => u.LoginHistories).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        // SupportTickets
        modelBuilder.Entity<SupportTicket>(e =>
        {
            e.ToTable("SupportTickets");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.TicketNumber).IsUnique();
            e.HasIndex(x => x.Status);
            e.Property(x => x.TicketNumber).HasMaxLength(30).IsRequired();
            e.Property(x => x.Email).HasMaxLength(180).IsRequired();
            e.Property(x => x.Subject).HasMaxLength(200).IsRequired();
            e.Property(x => x.Category).HasMaxLength(60).IsRequired();
            e.Property(x => x.AttachmentUrl).HasMaxLength(500);
            e.Property(x => x.AttachmentName).HasMaxLength(255);
            e.Property(x => x.Status).HasMaxLength(30).IsRequired();
            e.Property(x => x.Priority).HasMaxLength(20).IsRequired();

            e.HasOne(x => x.User).WithMany(u => u.SupportTickets).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.Application).WithMany().HasForeignKey(x => x.ApplicationId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.AssignedToUser).WithMany().HasForeignKey(x => x.AssignedToUserId).OnDelete(DeleteBehavior.Restrict);
        });

        // SupportTicketReplies
        modelBuilder.Entity<SupportTicketReply>(e =>
        {
            e.ToTable("SupportTicketReplies");
            e.HasKey(x => x.Id);
            e.Property(x => x.AuthorName).HasMaxLength(120).IsRequired();
            e.Property(x => x.AuthorRole).HasMaxLength(30).IsRequired();
            e.Property(x => x.AttachmentUrl).HasMaxLength(500);
            e.HasOne(x => x.SupportTicket).WithMany(t => t.Replies).HasForeignKey(x => x.SupportTicketId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.AuthorUser).WithMany().HasForeignKey(x => x.AuthorUserId).OnDelete(DeleteBehavior.Restrict);
        });

        // CoffeeDonations
        modelBuilder.Entity<CoffeeDonation>(e =>
        {
            e.ToTable("CoffeeDonations");
            e.HasKey(x => x.Id);
            e.Property(x => x.DonorName).HasMaxLength(120).IsRequired();
            e.Property(x => x.DonorEmail).HasMaxLength(180);
            e.Property(x => x.AmountInr).HasPrecision(10, 2);
            e.Property(x => x.UpiIdUsed).HasMaxLength(150).IsRequired();
            e.Property(x => x.UpiTransactionRef).HasMaxLength(120);
            e.Property(x => x.Message).HasMaxLength(500);
            e.Property(x => x.VerificationStatus).HasMaxLength(30).IsRequired();
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.SetNull);
        });

        // Notifications
        modelBuilder.Entity<Notification>(e =>
        {
            e.ToTable("Notifications");
            e.HasKey(x => x.Id);
            e.Property(x => x.TargetRole).HasMaxLength(30);
            e.Property(x => x.Title).HasMaxLength(200).IsRequired();
            e.Property(x => x.Message).HasMaxLength(1000).IsRequired();
            e.Property(x => x.Type).HasMaxLength(40).IsRequired();
            e.Property(x => x.ActionUrl).HasMaxLength(300);
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        // AdminActivityLogs
        modelBuilder.Entity<AdminActivityLog>(e =>
        {
            e.ToTable("AdminActivityLogs");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.CreatedAt);
            e.Property(x => x.AdminName).HasMaxLength(120).IsRequired();
            e.Property(x => x.Action).HasMaxLength(100).IsRequired();
            e.Property(x => x.EntityType).HasMaxLength(80).IsRequired();
            e.Property(x => x.EntityId).HasMaxLength(80).IsRequired();
            e.Property(x => x.Details).HasMaxLength(1000).IsRequired();
            e.Property(x => x.IpAddress).HasMaxLength(64).IsRequired();
            e.HasOne(x => x.AdminUser).WithMany().HasForeignKey(x => x.AdminUserId).OnDelete(DeleteBehavior.SetNull);
        });

        // PlatformSettings
        modelBuilder.Entity<PlatformSetting>(e =>
        {
            e.ToTable("PlatformSettings");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.SettingKey).IsUnique();
            e.Property(x => x.SettingKey).HasMaxLength(120).IsRequired();
            e.Property(x => x.Category).HasMaxLength(60).IsRequired();
            e.Property(x => x.Description).HasMaxLength(300);
        });

        // SecurityEvents
        modelBuilder.Entity<SecurityEvent>(e =>
        {
            e.ToTable("SecurityEvents");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.DetectedAt);
            e.HasIndex(x => x.Severity);
            e.HasIndex(x => x.Status);
            e.HasIndex(x => x.IpAddress);
            e.Property(x => x.EventType).HasMaxLength(60).IsRequired();
            e.Property(x => x.Severity).HasMaxLength(20).IsRequired();
            e.Property(x => x.ActionTaken).HasMaxLength(30).IsRequired();
            e.Property(x => x.IpAddress).HasMaxLength(64).IsRequired();
            e.Property(x => x.Location).HasMaxLength(120).IsRequired();
            e.Property(x => x.UserAgent).HasMaxLength(500).IsRequired();
            e.Property(x => x.RequestMethod).HasMaxLength(16).IsRequired();
            e.Property(x => x.RequestPath).HasMaxLength(300).IsRequired();
            e.Property(x => x.TargetEmail).HasMaxLength(180);
            e.Property(x => x.Details).HasMaxLength(1000).IsRequired();
            e.Property(x => x.Status).HasMaxLength(30).IsRequired();
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.SetNull);
        });

        // BlockedIpRules
        modelBuilder.Entity<BlockedIpRule>(e =>
        {
            e.ToTable("BlockedIpRules");
            e.HasKey(x => x.Id);
            e.HasIndex(x => new { x.IpAddress, x.IsActive });
            e.Property(x => x.IpAddress).HasMaxLength(64).IsRequired();
            e.Property(x => x.Reason).HasMaxLength(300).IsRequired();
            e.Property(x => x.Severity).HasMaxLength(20).IsRequired();
        });

        // StoredAssets (DB persistence for uploaded media & packages across ephemeral container restarts)
        modelBuilder.Entity<StoredAsset>(e =>
        {
            e.ToTable("StoredAssets");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.StoragePath).IsUnique();
            e.Property(x => x.StoragePath).HasMaxLength(500).IsRequired();
            e.Property(x => x.ContentType).HasMaxLength(150).IsRequired();
            e.Property(x => x.Data).IsRequired();
        });

        // TelegramSourceFiles (Telegram bot vault files uploaded to source group with encrypted start links)
        modelBuilder.Entity<TelegramSourceFile>(e =>
        {
            e.ToTable("TelegramSourceFiles");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.EncryptedToken).IsUnique();
            e.HasIndex(x => x.TelegramFileUniqueId);
            e.HasIndex(x => new { x.TelegramChatId, x.TelegramMessageId });
            e.Property(x => x.TelegramFileId).HasMaxLength(500).IsRequired();
            e.Property(x => x.TelegramFileUniqueId).HasMaxLength(200).IsRequired();
            e.Property(x => x.FileName).HasMaxLength(300).IsRequired();
            e.Property(x => x.MimeType).HasMaxLength(150);
            e.Property(x => x.Caption).HasMaxLength(1000);
            e.Property(x => x.UploadedBy).HasMaxLength(160);
            e.Property(x => x.EncryptedToken).HasMaxLength(128).IsRequired();
            e.Property(x => x.BotDeepLink).HasMaxLength(500).IsRequired();
            e.Property(x => x.ThumbnailFileId).HasMaxLength(500);
            e.Property(x => x.IconUrl).HasMaxLength(500);
            e.HasOne(x => x.Application).WithMany().HasForeignKey(x => x.ApplicationId).OnDelete(DeleteBehavior.SetNull);
        });
    }

    private sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
        v => v.Kind == DateTimeKind.Utc ? v : DateTime.SpecifyKind(v.Kind == DateTimeKind.Local ? v.ToUniversalTime() : v, DateTimeKind.Utc),
        v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    private sealed class UtcNullableDateTimeConverter() : ValueConverter<DateTime?, DateTime?>(
        v => v.HasValue
            ? (v.Value.Kind == DateTimeKind.Utc ? v.Value : DateTime.SpecifyKind(v.Value.Kind == DateTimeKind.Local ? v.Value.ToUniversalTime() : v.Value, DateTimeKind.Utc))
            : null,
        v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : null);
}
