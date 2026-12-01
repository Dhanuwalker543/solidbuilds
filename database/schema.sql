IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
CREATE TABLE [ApplicationCategories] (
    [Id] int NOT NULL IDENTITY,
    [Name] nvarchar(100) NOT NULL,
    [Slug] nvarchar(120) NOT NULL,
    [Description] nvarchar(500) NOT NULL,
    [Icon] nvarchar(100) NOT NULL,
    [ImageUrl] nvarchar(500) NULL,
    [DisplayOrder] int NOT NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_ApplicationCategories] PRIMARY KEY ([Id])
);

CREATE TABLE [PlatformSettings] (
    [Id] int NOT NULL IDENTITY,
    [SettingKey] nvarchar(120) NOT NULL,
    [SettingValue] nvarchar(max) NOT NULL,
    [Category] nvarchar(60) NOT NULL,
    [Description] nvarchar(300) NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_PlatformSettings] PRIMARY KEY ([Id])
);

CREATE TABLE [Roles] (
    [Id] int NOT NULL IDENTITY,
    [Name] nvarchar(50) NOT NULL,
    [Description] nvarchar(250) NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_Roles] PRIMARY KEY ([Id])
);

CREATE TABLE [Users] (
    [Id] int NOT NULL IDENTITY,
    [FullName] nvarchar(120) NOT NULL,
    [Email] nvarchar(180) NOT NULL,
    [PasswordHash] nvarchar(255) NOT NULL,
    [DateOfBirth] datetime2 NOT NULL,
    [Age] int NOT NULL,
    [PhoneNumber] nvarchar(30) NOT NULL,
    [Country] nvarchar(100) NOT NULL,
    [State] nvarchar(100) NOT NULL,
    [City] nvarchar(100) NOT NULL,
    [ProfilePictureUrl] nvarchar(500) NULL,
    [IsEmailVerified] bit NOT NULL,
    [EmailVerificationToken] nvarchar(max) NULL,
    [EmailVerificationExpiresAt] datetime2 NULL,
    [PasswordResetToken] nvarchar(max) NULL,
    [PasswordResetExpiresAt] datetime2 NULL,
    [RegistrationIp] nvarchar(64) NULL,
    [LastLoginIp] nvarchar(64) NULL,
    [LastLoginAt] datetime2 NULL,
    [LastLoginLocation] nvarchar(max) NULL,
    [LastLoginDevice] nvarchar(max) NULL,
    [LastLoginBrowser] nvarchar(max) NULL,
    [LastLoginOs] nvarchar(max) NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_Users] PRIMARY KEY ([Id])
);

CREATE TABLE [AdminActivityLogs] (
    [Id] int NOT NULL IDENTITY,
    [AdminUserId] int NULL,
    [AdminName] nvarchar(120) NOT NULL,
    [Action] nvarchar(100) NOT NULL,
    [EntityType] nvarchar(80) NOT NULL,
    [EntityId] nvarchar(80) NOT NULL,
    [Details] nvarchar(1000) NOT NULL,
    [IpAddress] nvarchar(64) NOT NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_AdminActivityLogs] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_AdminActivityLogs_Users_AdminUserId] FOREIGN KEY ([AdminUserId]) REFERENCES [Users] ([Id]) ON DELETE SET NULL
);

CREATE TABLE [Applications] (
    [Id] int NOT NULL IDENTITY,
    [Name] nvarchar(150) NOT NULL,
    [Slug] nvarchar(180) NOT NULL,
    [LogoUrl] nvarchar(500) NOT NULL,
    [BannerUrl] nvarchar(500) NULL,
    [ShortDescription] nvarchar(300) NOT NULL,
    [FullDescription] nvarchar(max) NOT NULL,
    [CategoryId] int NOT NULL,
    [CurrentVersion] nvarchar(50) NOT NULL,
    [ReleaseDate] datetime2 NOT NULL,
    [ApplicationSize] nvarchar(50) NOT NULL,
    [SizeBytes] bigint NOT NULL,
    [MinimumRequirements] nvarchar(1000) NOT NULL,
    [SupportedPlatforms] nvarchar(300) NOT NULL,
    [DeveloperName] nvarchar(150) NOT NULL,
    [ApplicationWebsite] nvarchar(500) NULL,
    [PrivacyPolicyUrl] nvarchar(500) NULL,
    [PublishMethod] nvarchar(30) NOT NULL,
    [ExternalDownloadUrl] nvarchar(1000) NULL,
    [Status] nvarchar(30) NOT NULL,
    [IsFeatured] bit NOT NULL,
    [IsTrending] bit NOT NULL,
    [IsRecommended] bit NOT NULL,
    [TotalDownloads] bigint NOT NULL,
    [AverageRating] decimal(3,2) NOT NULL,
    [ReviewCount] int NOT NULL,
    [CreatedByUserId] int NULL,
    [ApprovedByUserId] int NULL,
    [ApprovedAt] datetime2 NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_Applications] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_Applications_ApplicationCategories_CategoryId] FOREIGN KEY ([CategoryId]) REFERENCES [ApplicationCategories] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Applications_Users_ApprovedByUserId] FOREIGN KEY ([ApprovedByUserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Applications_Users_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
);

CREATE TABLE [CoffeeDonations] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NULL,
    [DonorName] nvarchar(120) NOT NULL,
    [DonorEmail] nvarchar(180) NULL,
    [AmountInr] decimal(10,2) NOT NULL,
    [UpiIdUsed] nvarchar(150) NOT NULL,
    [UpiTransactionRef] nvarchar(120) NULL,
    [Message] nvarchar(500) NULL,
    [VerificationStatus] nvarchar(30) NOT NULL,
    [VerifiedByUserId] int NULL,
    [VerifiedAt] datetime2 NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_CoffeeDonations] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_CoffeeDonations_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE SET NULL
);

CREATE TABLE [Notifications] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NULL,
    [TargetRole] nvarchar(30) NULL,
    [Title] nvarchar(200) NOT NULL,
    [Message] nvarchar(1000) NOT NULL,
    [Type] nvarchar(40) NOT NULL,
    [ActionUrl] nvarchar(300) NULL,
    [IsRead] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_Notifications] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_Notifications_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
);

CREATE TABLE [UserLoginHistory] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [LoginType] nvarchar(20) NOT NULL,
    [IpAddress] nvarchar(64) NOT NULL,
    [Browser] nvarchar(100) NOT NULL,
    [OperatingSystem] nvarchar(100) NOT NULL,
    [Device] nvarchar(100) NOT NULL,
    [ApproximateLocation] nvarchar(200) NOT NULL,
    [Success] bit NOT NULL,
    [FailureReason] nvarchar(200) NULL,
    [LoggedInAt] datetime2 NOT NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_UserLoginHistory] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_UserLoginHistory_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
);

CREATE TABLE [UserRoles] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [RoleId] int NOT NULL,
    [AssignedAt] datetime2 NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_UserRoles] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_UserRoles_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE CASCADE,
    CONSTRAINT [FK_UserRoles_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
);

CREATE TABLE [WebsiteVisits] (
    [Id] int NOT NULL IDENTITY,
    [Path] nvarchar(300) NOT NULL,
    [Referrer] nvarchar(500) NULL,
    [UserId] int NULL,
    [SessionId] nvarchar(100) NULL,
    [IpAddress] nvarchar(64) NOT NULL,
    [Country] nvarchar(100) NOT NULL,
    [City] nvarchar(100) NULL,
    [ApproximateLocation] nvarchar(200) NULL,
    [OperatingSystem] nvarchar(100) NOT NULL,
    [Browser] nvarchar(100) NOT NULL,
    [DeviceType] nvarchar(50) NOT NULL,
    [VisitedAt] datetime2 NOT NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_WebsiteVisits] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_WebsiteVisits_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE SET NULL
);

CREATE TABLE [ApplicationFiles] (
    [Id] int NOT NULL IDENTITY,
    [ApplicationId] int NOT NULL,
    [OriginalFileName] nvarchar(255) NOT NULL,
    [StoredFileName] nvarchar(255) NOT NULL,
    [RelativePath] nvarchar(500) NOT NULL,
    [ContentType] nvarchar(150) NOT NULL,
    [FileExtension] nvarchar(20) NOT NULL,
    [FileSizeBytes] bigint NOT NULL,
    [Sha256Hash] nvarchar(128) NOT NULL,
    [UploadedByUserId] int NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_ApplicationFiles] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_ApplicationFiles_Applications_ApplicationId] FOREIGN KEY ([ApplicationId]) REFERENCES [Applications] ([Id]) ON DELETE CASCADE
);

CREATE TABLE [ApplicationReviews] (
    [Id] int NOT NULL IDENTITY,
    [ApplicationId] int NOT NULL,
    [UserId] int NOT NULL,
    [Rating] int NOT NULL,
    [Title] nvarchar(150) NULL,
    [Content] nvarchar(2000) NOT NULL,
    [Status] nvarchar(30) NOT NULL,
    [IsReported] bit NOT NULL,
    [ReportCount] int NOT NULL,
    [ReportReason] nvarchar(500) NULL,
    [ModerationNotes] nvarchar(500) NULL,
    [ModeratedByUserId] int NULL,
    [ModeratedAt] datetime2 NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_ApplicationReviews] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_ApplicationReviews_Applications_ApplicationId] FOREIGN KEY ([ApplicationId]) REFERENCES [Applications] ([Id]) ON DELETE CASCADE,
    CONSTRAINT [FK_ApplicationReviews_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
);

CREATE TABLE [ApplicationScreenshots] (
    [Id] int NOT NULL IDENTITY,
    [ApplicationId] int NOT NULL,
    [ImageUrl] nvarchar(500) NOT NULL,
    [Caption] nvarchar(200) NULL,
    [DisplayOrder] int NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_ApplicationScreenshots] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_ApplicationScreenshots_Applications_ApplicationId] FOREIGN KEY ([ApplicationId]) REFERENCES [Applications] ([Id]) ON DELETE CASCADE
);

CREATE TABLE [SupportTickets] (
    [Id] int NOT NULL IDENTITY,
    [TicketNumber] nvarchar(30) NOT NULL,
    [UserId] int NULL,
    [Email] nvarchar(180) NOT NULL,
    [Subject] nvarchar(200) NOT NULL,
    [Category] nvarchar(60) NOT NULL,
    [Description] nvarchar(max) NOT NULL,
    [ApplicationId] int NULL,
    [AttachmentUrl] nvarchar(500) NULL,
    [AttachmentName] nvarchar(255) NULL,
    [Status] nvarchar(30) NOT NULL,
    [Priority] nvarchar(20) NOT NULL,
    [AssignedToUserId] int NULL,
    [ResolvedAt] datetime2 NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_SupportTickets] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_SupportTickets_Applications_ApplicationId] FOREIGN KEY ([ApplicationId]) REFERENCES [Applications] ([Id]) ON DELETE SET NULL,
    CONSTRAINT [FK_SupportTickets_Users_AssignedToUserId] FOREIGN KEY ([AssignedToUserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_SupportTickets_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE SET NULL
);

CREATE TABLE [ApplicationVersions] (
    [Id] int NOT NULL IDENTITY,
    [ApplicationId] int NOT NULL,
    [VersionNumber] nvarchar(50) NOT NULL,
    [ReleaseNotes] nvarchar(max) NOT NULL,
    [ReleaseDate] datetime2 NOT NULL,
    [ApplicationSize] nvarchar(50) NOT NULL,
    [ExternalDownloadUrl] nvarchar(1000) NULL,
    [ApplicationFileId] int NULL,
    [IsCurrent] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_ApplicationVersions] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_ApplicationVersions_ApplicationFiles_ApplicationFileId] FOREIGN KEY ([ApplicationFileId]) REFERENCES [ApplicationFiles] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ApplicationVersions_Applications_ApplicationId] FOREIGN KEY ([ApplicationId]) REFERENCES [Applications] ([Id]) ON DELETE CASCADE
);

CREATE TABLE [SupportTicketReplies] (
    [Id] int NOT NULL IDENTITY,
    [SupportTicketId] int NOT NULL,
    [AuthorUserId] int NULL,
    [AuthorName] nvarchar(120) NOT NULL,
    [AuthorRole] nvarchar(30) NOT NULL,
    [Message] nvarchar(max) NOT NULL,
    [IsInternalNote] bit NOT NULL,
    [AttachmentUrl] nvarchar(500) NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_SupportTicketReplies] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_SupportTicketReplies_SupportTickets_SupportTicketId] FOREIGN KEY ([SupportTicketId]) REFERENCES [SupportTickets] ([Id]) ON DELETE CASCADE,
    CONSTRAINT [FK_SupportTicketReplies_Users_AuthorUserId] FOREIGN KEY ([AuthorUserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
);

CREATE TABLE [ApplicationDownloads] (
    [Id] int NOT NULL IDENTITY,
    [ApplicationId] int NOT NULL,
    [ApplicationVersionId] int NULL,
    [UserId] int NULL,
    [IpAddress] nvarchar(64) NOT NULL,
    [Country] nvarchar(100) NULL,
    [City] nvarchar(100) NULL,
    [Platform] nvarchar(50) NULL,
    [Browser] nvarchar(100) NULL,
    [OperatingSystem] nvarchar(100) NULL,
    [DeviceType] nvarchar(50) NULL,
    [DownloadedAt] datetime2 NOT NULL,
    [IsSampleData] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    [IsActive] bit NOT NULL,
    CONSTRAINT [PK_ApplicationDownloads] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_ApplicationDownloads_ApplicationVersions_ApplicationVersionId] FOREIGN KEY ([ApplicationVersionId]) REFERENCES [ApplicationVersions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ApplicationDownloads_Applications_ApplicationId] FOREIGN KEY ([ApplicationId]) REFERENCES [Applications] ([Id]) ON DELETE CASCADE,
    CONSTRAINT [FK_ApplicationDownloads_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE SET NULL
);

CREATE INDEX [IX_AdminActivityLogs_AdminUserId] ON [AdminActivityLogs] ([AdminUserId]);

CREATE INDEX [IX_AdminActivityLogs_CreatedAt] ON [AdminActivityLogs] ([CreatedAt]);

CREATE INDEX [IX_ApplicationCategories_DisplayOrder] ON [ApplicationCategories] ([DisplayOrder]);

CREATE UNIQUE INDEX [IX_ApplicationCategories_Name] ON [ApplicationCategories] ([Name]);

CREATE UNIQUE INDEX [IX_ApplicationCategories_Slug] ON [ApplicationCategories] ([Slug]);

CREATE INDEX [IX_ApplicationDownloads_ApplicationId_DownloadedAt] ON [ApplicationDownloads] ([ApplicationId], [DownloadedAt]);

CREATE INDEX [IX_ApplicationDownloads_ApplicationVersionId] ON [ApplicationDownloads] ([ApplicationVersionId]);

CREATE INDEX [IX_ApplicationDownloads_DownloadedAt] ON [ApplicationDownloads] ([DownloadedAt]);

CREATE INDEX [IX_ApplicationDownloads_UserId] ON [ApplicationDownloads] ([UserId]);

CREATE INDEX [IX_ApplicationFiles_ApplicationId] ON [ApplicationFiles] ([ApplicationId]);

CREATE INDEX [IX_ApplicationReviews_ApplicationId_Status] ON [ApplicationReviews] ([ApplicationId], [Status]);

CREATE INDEX [IX_ApplicationReviews_Status] ON [ApplicationReviews] ([Status]);

CREATE INDEX [IX_ApplicationReviews_UserId] ON [ApplicationReviews] ([UserId]);

CREATE INDEX [IX_Applications_ApprovedByUserId] ON [Applications] ([ApprovedByUserId]);

CREATE INDEX [IX_Applications_CategoryId] ON [Applications] ([CategoryId]);

CREATE INDEX [IX_Applications_CreatedByUserId] ON [Applications] ([CreatedByUserId]);

CREATE INDEX [IX_Applications_Name] ON [Applications] ([Name]);

CREATE UNIQUE INDEX [IX_Applications_Slug] ON [Applications] ([Slug]);

CREATE INDEX [IX_Applications_Status] ON [Applications] ([Status]);

CREATE INDEX [IX_Applications_TotalDownloads] ON [Applications] ([TotalDownloads]);

CREATE INDEX [IX_ApplicationScreenshots_ApplicationId] ON [ApplicationScreenshots] ([ApplicationId]);

CREATE INDEX [IX_ApplicationVersions_ApplicationFileId] ON [ApplicationVersions] ([ApplicationFileId]);

CREATE INDEX [IX_ApplicationVersions_ApplicationId] ON [ApplicationVersions] ([ApplicationId]);

CREATE INDEX [IX_CoffeeDonations_UserId] ON [CoffeeDonations] ([UserId]);

CREATE INDEX [IX_Notifications_UserId] ON [Notifications] ([UserId]);

CREATE UNIQUE INDEX [IX_PlatformSettings_SettingKey] ON [PlatformSettings] ([SettingKey]);

CREATE UNIQUE INDEX [IX_Roles_Name] ON [Roles] ([Name]);

CREATE INDEX [IX_SupportTicketReplies_AuthorUserId] ON [SupportTicketReplies] ([AuthorUserId]);

CREATE INDEX [IX_SupportTicketReplies_SupportTicketId] ON [SupportTicketReplies] ([SupportTicketId]);

CREATE INDEX [IX_SupportTickets_ApplicationId] ON [SupportTickets] ([ApplicationId]);

CREATE INDEX [IX_SupportTickets_AssignedToUserId] ON [SupportTickets] ([AssignedToUserId]);

CREATE INDEX [IX_SupportTickets_Status] ON [SupportTickets] ([Status]);

CREATE UNIQUE INDEX [IX_SupportTickets_TicketNumber] ON [SupportTickets] ([TicketNumber]);

CREATE INDEX [IX_SupportTickets_UserId] ON [SupportTickets] ([UserId]);

CREATE INDEX [IX_UserLoginHistory_LoggedInAt] ON [UserLoginHistory] ([LoggedInAt]);

CREATE INDEX [IX_UserLoginHistory_UserId] ON [UserLoginHistory] ([UserId]);

CREATE INDEX [IX_UserRoles_RoleId] ON [UserRoles] ([RoleId]);

CREATE UNIQUE INDEX [IX_UserRoles_UserId_RoleId] ON [UserRoles] ([UserId], [RoleId]);

CREATE INDEX [IX_Users_CreatedAt] ON [Users] ([CreatedAt]);

CREATE UNIQUE INDEX [IX_Users_Email] ON [Users] ([Email]);

CREATE INDEX [IX_Users_IsActive] ON [Users] ([IsActive]);

CREATE INDEX [IX_WebsiteVisits_Country] ON [WebsiteVisits] ([Country]);

CREATE INDEX [IX_WebsiteVisits_UserId] ON [WebsiteVisits] ([UserId]);

CREATE INDEX [IX_WebsiteVisits_VisitedAt] ON [WebsiteVisits] ([VisitedAt]);

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261126103120_InitialCreate', N'10.0.15');

COMMIT;
GO

BEGIN TRANSACTION;
ALTER TABLE [Users] ADD [AdminOtpAttempts] int NOT NULL DEFAULT 0;

ALTER TABLE [Users] ADD [AdminOtpCode] nvarchar(max) NULL;

ALTER TABLE [Users] ADD [AdminOtpExpiresAt] datetime2 NULL;

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261128091834_AddAdminOtpColumns', N'10.0.15');

COMMIT;
GO

