using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace AppStore.Infrastructure.Persistence;

public static partial class DbInitializer
{
    private const string SchemaVersionStamp = "20261207_v3";

    public static async Task SeedAsync(
        AppStoreDbContext db,
        string storageRoot,
        string? defaultEdgeWebhookUrl = null,
        string? edgeCacheSecretSha256 = null)
    {
        Directory.CreateDirectory(Path.Combine(storageRoot, "Applications"));
        Directory.CreateDirectory(Path.Combine(storageRoot, "Media", "logos"));
        Directory.CreateDirectory(Path.Combine(storageRoot, "Media", "banners"));
        Directory.CreateDirectory(Path.Combine(storageRoot, "Media", "screenshots"));
        Directory.CreateDirectory(Path.Combine(storageRoot, "Media", "categories"));
        Directory.CreateDirectory(Path.Combine(storageRoot, "Media", "avatars"));
        Directory.CreateDirectory(Path.Combine(storageRoot, "Media", "coffee"));

        if (db.Database.IsNpgsql())
        {
            try
            {
                var fastPath = await db.PlatformSettings.AnyAsync(
                    s => s.SettingKey == "System.SchemaVersion" && s.SettingValue == SchemaVersionStamp);
                if (fastPath && await db.Roles.AnyAsync())
                    return;
            }
            catch
            {
                // Proceed with full setup on fresh database
            }
        }

        if (db.Database.IsSqlServer() && db.Database.GetMigrations().Any())
        {
            await db.Database.MigrateAsync();
        }
        else
        {
            await db.Database.EnsureCreatedAsync();
            if (db.Database.IsNpgsql() && !await PostgresTableExistsAsync(db, "Roles"))
            {
                if (await PostgresTableExistsAsync(db, "StoredAssets"))
                    await db.Database.ExecuteSqlRawAsync("""DROP TABLE IF EXISTS public."StoredAssets";""");

                var creator = db.GetService<IRelationalDatabaseCreator>();
                await creator.CreateTablesAsync();
            }
        }

        await EnsureStoredAssetsTableAsync(db);
        await EnsureTelegramSourceFilesTableAsync(db);
        await EnsureApplicationModColumnsAsync(db);
        await EnsurePostgresPublicSchemaHardenedAsync(db);
        await EnsureTelegramSeedAsync(db, defaultEdgeWebhookUrl, edgeCacheSecretSha256);
        await EnsureEdgeStorefrontFunctionsAsync(db);

        if (await db.Roles.AnyAsync())
        {
            await EnsureAdminAndBrandingAsync(db, storageRoot);
            await StampSchemaVersionAsync(db);
            return;
        }

        var now = DateTime.UtcNow;

        // 1. Roles
        var adminRole = new Role { Name = "Admin", Description = "Full marketplace administration and moderation authority", CreatedAt = now };
        var userRole = new Role { Name = "User", Description = "Registered marketplace explorer and reviewer", CreatedAt = now };
        var supportRole = new Role { Name = "SupportStaff", Description = "Support ticket triage and user resolution", CreatedAt = now };
        await db.Roles.AddRangeAsync(adminRole, userRole, supportRole);
        await db.SaveChangesAsync();

        // 2. Users (Admin + Staff + Demo Verified User + Sample Registered Users)
        var adminAvatar = SaveSvgMedia(storageRoot, "avatars", "admin-avatar.svg", CreateMonogramSvg("SB", "#252728", "#F4F4F1"));
        var userAvatar = SaveSvgMedia(storageRoot, "avatars", "alex-avatar.svg", CreateMonogramSvg("AM", "#454849", "#F4F4F1"));

        var admin = new User
        {
            FullName = "SolidBuilds Administrator",
            Email = "ops.admin@solidbuilds.io",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("SbAdmin#2026!94"),
            DateOfBirth = new DateTime(1990, 4, 18),
            Age = CalculateAge(new DateTime(1990, 4, 18)),
            PhoneNumber = "+91 98201 44010",
            Country = "India",
            State = "Maharashtra",
            City = "Mumbai",
            ProfilePictureUrl = adminAvatar,
            IsEmailVerified = true,
            IsActive = true,
            RegistrationIp = "103.21.58.12",
            LastLoginIp = "103.21.58.12",
            LastLoginAt = now.AddHours(-2),
            LastLoginLocation = "Mumbai, India",
            LastLoginBrowser = "Google Chrome",
            LastLoginOs = "Windows",
            LastLoginDevice = "Desktop",
            CreatedAt = now.AddMonths(-8),
            IsSampleData = false
        };

        var memberUser = new User
        {
            FullName = "SolidBuilds Member",
            Email = "member.one@solidbuilds.io",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("SbMember#2026!48"),
            DateOfBirth = new DateTime(1996, 8, 22),
            Age = CalculateAge(new DateTime(1996, 8, 22)),
            PhoneNumber = "+91 98201 55210",
            Country = "India",
            State = "Maharashtra",
            City = "Pune",
            ProfilePictureUrl = userAvatar,
            IsEmailVerified = true,
            IsActive = true,
            RegistrationIp = "103.21.58.18",
            LastLoginIp = "103.21.58.18",
            LastLoginAt = now.AddHours(-4),
            LastLoginLocation = "Pune, India",
            LastLoginBrowser = "Google Chrome",
            LastLoginOs = "Windows",
            LastLoginDevice = "Desktop",
            CreatedAt = now.AddMonths(-7),
            IsSampleData = false
        };

        var supportUser = new User
        {
            FullName = "Rohan Kapoor",
            Email = "support@appstore.io",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Support@12345"),
            DateOfBirth = new DateTime(1993, 9, 5),
            Age = CalculateAge(new DateTime(1993, 9, 5)),
            PhoneNumber = "+91 98450 22319",
            Country = "India",
            State = "Karnataka",
            City = "Bengaluru",
            ProfilePictureUrl = SaveSvgMedia(storageRoot, "avatars", "rohan-avatar.svg", CreateMonogramSvg("RK", "#454849", "#E8E9E7")),
            IsEmailVerified = true,
            IsActive = true,
            RegistrationIp = "49.36.112.44",
            LastLoginIp = "49.36.112.44",
            LastLoginAt = now.AddHours(-5),
            LastLoginLocation = "Bengaluru, India",
            LastLoginBrowser = "Apple Safari",
            LastLoginOs = "macOS",
            LastLoginDevice = "Desktop",
            CreatedAt = now.AddMonths(-6),
            IsSampleData = true
        };

        var demoUser = new User
        {
            FullName = "Alex Mercer",
            Email = "alex.mercer@solidbuilds.io",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("User@12345"),
            DateOfBirth = new DateTime(1995, 7, 12),
            Age = CalculateAge(new DateTime(1995, 7, 12)),
            PhoneNumber = "+1 415 890 4421",
            Country = "United States",
            State = "California",
            City = "San Francisco",
            ProfilePictureUrl = userAvatar,
            IsEmailVerified = true,
            IsActive = true,
            RegistrationIp = "172.58.14.89",
            LastLoginIp = "172.58.14.89",
            LastLoginAt = now.AddDays(-1),
            LastLoginLocation = "San Francisco, United States",
            LastLoginBrowser = "Apple Safari",
            LastLoginOs = "macOS",
            LastLoginDevice = "Desktop",
            CreatedAt = now.AddMonths(-5),
            IsSampleData = false
        };

        var sampleUserProfiles = new[]
        {
            ("Ananya Sharma", "ananya.sharma@example.com", new DateTime(1997, 2, 14), "+91 99104 51200", "India", "Delhi", "New Delhi", true, -110),
            ("Lukas Weber", "lukas.weber@example.com", new DateTime(1989, 11, 23), "+49 170 4829103", "Germany", "Bavaria", "Munich", true, -95),
            ("Maya Lin", "maya.lin@example.com", new DateTime(1998, 6, 3), "+65 8123 9044", "Singapore", "Central", "Singapore", true, -78),
            ("Oliver Bennett", "oliver.bennett@example.com", new DateTime(1992, 1, 29), "+44 7700 900412", "United Kingdom", "England", "London", true, -62),
            ("Sora Takahashi", "sora.takahashi@example.com", new DateTime(1994, 8, 19), "+81 90 3421 8810", "Japan", "Tokyo", "Tokyo", false, -41),
            ("Clara Moreau", "clara.moreau@example.com", new DateTime(1996, 3, 27), "+33 6 12 45 90 11", "France", "Ile-de-France", "Paris", true, -24),
            ("Vikram Patel", "vikram.patel@example.com", new DateTime(1991, 12, 10), "+91 97250 11904", "India", "Gujarat", "Ahmedabad", true, -10),
            ("Hannah Brooks", "hannah.brooks@example.com", new DateTime(1999, 5, 16), "+1 646 555 0149", "United States", "New York", "New York", true, -3)
        };

        var users = new List<User> { admin, memberUser, supportUser, demoUser };
        var idx = 0;
        foreach (var (fullName, email, dob, phone, country, state, city, active, daysAgo) in sampleUserProfiles)
        {
            idx++;
            var initials = string.Concat(fullName.Split(' ').Take(2).Select(s => s[0]));
            users.Add(new User
            {
                FullName = fullName,
                Email = email,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("SampleUser@123"),
                DateOfBirth = dob,
                Age = CalculateAge(dob),
                PhoneNumber = phone,
                Country = country,
                State = state,
                City = city,
                ProfilePictureUrl = SaveSvgMedia(storageRoot, "avatars", $"user-{idx}.svg", CreateMonogramSvg(initials, "#454849", "#F4F4F1")),
                IsEmailVerified = active,
                IsActive = active,
                RegistrationIp = $"198.51.100.{10 + idx}",
                LastLoginIp = $"198.51.100.{20 + idx}",
                LastLoginAt = active ? now.AddDays(daysAgo / 3) : now.AddDays(-50),
                LastLoginLocation = $"{city}, {country}",
                LastLoginBrowser = idx % 3 == 0 ? "Apple Safari" : idx % 2 == 0 ? "Mozilla Firefox" : "Google Chrome",
                LastLoginOs = idx % 3 == 0 ? "macOS" : idx % 2 == 0 ? "Linux" : "Windows",
                LastLoginDevice = idx % 4 == 0 ? "Mobile" : "Desktop",
                CreatedAt = now.AddDays(daysAgo),
                IsSampleData = true
            });
        }

        await db.Users.AddRangeAsync(users);
        await db.SaveChangesAsync();

        var userRoles = new List<UserRole>
        {
            new() { UserId = admin.Id, RoleId = adminRole.Id, AssignedAt = admin.CreatedAt },
            new() { UserId = memberUser.Id, RoleId = userRole.Id, AssignedAt = memberUser.CreatedAt },
            new() { UserId = supportUser.Id, RoleId = supportRole.Id, AssignedAt = supportUser.CreatedAt },
        };
        foreach (var u in users.Skip(3))
        {
            userRoles.Add(new UserRole { UserId = u.Id, RoleId = userRole.Id, AssignedAt = u.CreatedAt });
        }
        await db.UserRoles.AddRangeAsync(userRoles);
        await db.SaveChangesAsync();

        // 3. Categories (All 10 from specification)
        var categorySeeds = new[]
        {
            ("Productivity", "productivity", "Workspaces, Markdown notes, calendars, and focus tools.", "layers", 1),
            ("Development Tools", "development-tools", "Compilers, API inspectors, local sandboxes, and build automation suites.", "terminal", 2),
            ("Design", "design", "Vector drawing, image editing, and CAD modeling suites.", "compass", 3),
            ("Utilities", "utilities", "Lightweight system diagnostics, archive managers, and keyboard launchers.", "sliders", 4),
            ("Security", "security", "Zero-knowledge vaults, hardware key utilities, and network monitors.", "shield", 5),
            ("Multimedia", "multimedia", "Lossless audio mastering, color grading decks, and capture tools.", "aperture", 6),
            ("Business", "business", "Financial ledgers, structured client portals, and forecasting suites.", "briefcase", 7),
            ("Education", "education", "Interactive mathematical canvases, language labs, and research readers.", "book", 8),
            ("Entertainment", "entertainment", "Audio streaming, media players, and reading companions.", "disc", 9),
            ("Games", "games", "Logic puzzles, spatial challenges, and strategy titles.", "cube", 10),
        };

        var categories = new List<ApplicationCategory>();
        foreach (var (name, slug, desc, icon, order) in categorySeeds)
        {
            var catImg = SaveSvgMedia(storageRoot, "categories", $"{slug}.svg", CreateCategoryArtSvg(name, order));
            categories.Add(new ApplicationCategory
            {
                Name = name,
                Slug = slug,
                Description = desc,
                Icon = icon,
                ImageUrl = catImg,
                DisplayOrder = order,
                IsActive = true,
                CreatedAt = now.AddMonths(-6).AddDays(order),
                IsSampleData = true
            });
        }
        await db.ApplicationCategories.AddRangeAsync(categories);
        await db.SaveChangesAsync();

        // 4. Applications (12 Published + 2 Pending + 1 Draft)
        var appDefinitions = new[]
        {
            new AppSeed("Monolith Notes", "monolith-notes", "Productivity", "3.4.2", "42.6 MB",
                "Local-first markdown workspace with fast search and offline sync.",
                "Monolith Notes is built for writers, teams, and engineers who rely on plain markdown storage, instant keyboard navigation, bidirectional knowledge graphs, and encrypted snapshots.",
                "Windows,macOS,Linux", "8 GB RAM, 120 MB disk space, OS 64-bit", "Krono Softworks",
                "https://kronocraft.example.com", "https://kronocraft.example.com/privacy",
                "Published", true, true, true, 18420, 4.9m, 4, "FileUpload", null, -90),

            new AppSeed("Vespera API Studio", "vespera-api-studio", "Development Tools", "2.8.0", "68.4 MB",
                "Zero-telemetry HTTP, GraphQL, and gRPC workbench with git-friendly collections.",
                "Vespera API Studio streamlines backend inspection without cloud lock-in. Inspect TLS handshakes, execute automated schema assertions, mock OpenAPI endpoints locally, and share clean YAML workspaces in source control.",
                "Windows,macOS,Linux", "4 GB RAM, 200 MB storage", "SolidBuilds Lab",
                "https://vespera.example.com", "https://vespera.example.com/privacy",
                "Published", true, true, true, 24910, 4.8m, 5, "FileUpload", null, -82),

            new AppSeed("Kinetix Vector", "kinetix-vector", "Design", "4.1.0", "114.2 MB",
                "Precision Bezier drawing, kerning controls, and vector export.",
                "Built for technical illustration and vector editing, Kinetix Vector pairs GPU-accelerated canvas rendering with real-time SVG export, alignment guides, and reusable symbol libraries.",
                "macOS,Windows,Web", "Apple Silicon or x64 CPU, 8 GB RAM, Metal / Vulkan GPU", "Forma Digital GmbH",
                "https://formadigital.example.com", "https://formadigital.example.com/privacy",
                "Published", true, false, true, 14320, 4.7m, 3, "FileUpload", null, -75),

            new AppSeed("Aegis Vault", "aegis-vault", "Security", "5.0.1", "29.1 MB",
                "Post-quantum Argon2id secret vault with FIDO2 hardware key enforcement.",
                "Aegis Vault secures credentials, SSH identities, and recovery keys inside an auditable cryptographic envelope. Supports offline hardware keys, zero-knowledge audit logs, and biometric quick-unlock.",
                "Windows,macOS,Linux,iOS,Android", "64-bit OS, 50 MB disk space", "Aegis Cryptography",
                "https://aegisvault.example.com", "https://aegisvault.example.com/privacy",
                "Published", false, true, true, 21760, 4.9m, 4, "FileUpload", null, -68),

            new AppSeed("Solstice Audio Desk", "solstice-audio-desk", "Multimedia", "2.3.4", "96.0 MB",
                "32-bit floating-point mastering console with phase-linear room correction.",
                "Solstice Audio Desk delivers studio-grade acoustic calibration, LUFS loudness metering, and precision mixing controls in a focused workspace built for long mastering sessions.",
                "macOS,Windows", "CoreAudio or ASIO interface, 8 GB RAM", "Solstice Acoustics",
                "https://solstice.example.com", "https://solstice.example.com/privacy",
                "Published", true, false, false, 11890, 4.6m, 2, "ExternalUrl", "https://releases.example.com/solstice-2.3.4.dmg", -60),

            new AppSeed("Orbit Launcher", "orbit-launcher", "Utilities", "1.9.5", "18.4 MB",
                "Sub-millisecond command palette for files, calculations, and window tiling.",
                "Summon applications, calculate unit conversions, inspect clipboard history, and snap multi-monitor layouts in a single fast overlay with zero background CPU drain.",
                "Windows,macOS", "Windows 11 or macOS 14+", "Nordic Softworks",
                "https://orbitlauncher.example.com", "https://orbitlauncher.example.com/privacy",
                "Published", false, true, true, 31240, 4.8m, 4, "FileUpload", null, -54),

            new AppSeed("Meridian Ledger", "meridian-ledger", "Business", "3.0.0", "51.8 MB",
                "Double-entry treasury workspace with multi-currency reconciliation and GST exports.",
                "Built for lean teams and software companies, Meridian Ledger keeps cashflow statements, invoice schedules, and quarterly tax exports under your direct local custody.",
                "Windows,macOS,Web", "4 GB RAM, modern browser or desktop runtime", "Meridian Works",
                "https://meridian.example.com", "https://meridian.example.com/privacy",
                "Published", false, false, true, 9340, 4.5m, 2, "ExternalUrl", "https://releases.example.com/meridian-3.0.0-setup.exe", -45),

            new AppSeed("Euclid Canvas", "euclid-canvas", "Education", "2.1.2", "37.5 MB",
                "Interactive geometric proof studio and symbolic calculus notebook.",
                "Explore conic sections, differential fields, and matrix transformations with smooth interactive sliders and publication-ready LaTeX PDF export.",
                "Windows,macOS,Linux,iOS,Web", "2 GB RAM, 80 MB storage", "Euclid Academic Press",
                "https://euclid.example.com", "https://euclid.example.com/privacy",
                "Published", false, false, false, 7810, 4.7m, 2, "FileUpload", null, -35),

            new AppSeed("Nocturne Vinyl", "nocturne-vinyl", "Entertainment", "1.6.0", "24.3 MB",
                "Bit-perfect FLAC and DSD reference player with album metadata archive.",
                "Rediscover your lossless library with zero streaming clutter, gapless playback, replay-gain normalization, and responsive audio telemetry.",
                "macOS,Windows,Linux,Android", "Audio output device, 2 GB RAM", "Nocturne Audio",
                "https://nocturne.example.com", "https://nocturne.example.com/privacy",
                "Published", false, true, false, 13450, 4.6m, 2, "FileUpload", null, -25),

            new AppSeed("Quadrant Logic", "quadrant-logic", "Games", "1.4.1", "44.0 MB",
                "Spatial puzzle game built around light, shadow, and rotation.",
                "Solve 120 handcrafted kinetic geometry puzzles set within clean geometric levels. Features soothing procedural acoustics and offline cloud-free saves.",
                "Windows,macOS,iOS,Android", "OpenGL 3.3 / Metal, 2 GB RAM", "Quadrant Interactive",
                "https://quadrant.example.com", "https://quadrant.example.com/privacy",
                "Published", false, false, true, 16210, 4.8m, 3, "FileUpload", null, -14),

            new AppSeed("Pulse Profiler", "pulse-profiler", "Development Tools", "1.2.0", "31.0 MB",
                "Low-overhead .NET and native memory flamegraph inspector.",
                "Capture allocation call trees, GC pause timelines, and thread lock contention in real time with less than 1% runtime overhead.",
                "Windows,Linux,macOS", ".NET 8+ or native symbols", "SolidBuilds Lab",
                "https://pulse.example.com", "https://pulse.example.com/privacy",
                "Published", false, true, false, 6420, 4.7m, 1, "FileUpload", null, -7),

            new AppSeed("Chronicle Focus", "chronicle-focus", "Productivity", "1.1.0", "15.2 MB",
                "Focused time-blocking scheduler with session logs and calendar sync.",
                "Replace noisy notification feeds with a quiet time-blocking timer built for uninterrupted work.",
                "macOS,iOS,Web", "macOS 13+ or iOS 16+", "Krono Softworks",
                "https://chronicle.example.com", "https://chronicle.example.com/privacy",
                "Published", false, false, false, 4120, 4.4m, 1, "ExternalUrl", "https://releases.example.com/chronicle-1.1.0.pkg", -3),

            // Pending applications (for Admin Approval KPI & Workflow)
            new AppSeed("Lattice CAD Viewer", "lattice-cad-viewer", "Design", "0.9.4", "74.0 MB",
                "Lightweight STEP and IGES mechanical assembly viewer with section slicing.",
                "Inspect precision mechanical assemblies, measure tolerances, and export orthographic vector sheets directly from native CAD files.",
                "Windows,Linux", "Vulkan 1.2 GPU, 8 GB RAM", "Lattice Engineering",
                "https://lattice.example.com", "https://lattice.example.com/privacy",
                "Pending", false, false, false, 0, 0m, 0, "ExternalUrl", "https://releases.example.com/lattice-0.9.4.zip", -2),

            new AppSeed("Cipher Tunnel", "cipher-tunnel", "Security", "1.0.0-rc2", "22.5 MB",
                "Auditable WireGuard profile orchestrator with split-tunnel DNS rules.",
                "Manage encrypted mesh tunnels with deterministic kill-switch verification and per-application routing profiles.",
                "Windows,macOS,Linux", "Administrator privileges for TUN interface", "Aegis Cryptography",
                "https://ciphertunnel.example.com", "https://ciphertunnel.example.com/privacy",
                "Pending", false, false, false, 0, 0m, 0, "FileUpload", null, -1),

            // Draft application
            new AppSeed("Tactile Terminal", "tactile-terminal", "Development Tools", "0.8.0", "19.8 MB",
                "GPU-rendered multiplex terminal with split panes and session replay.",
                "Draft specification for Tactile Terminal ahead of internal QA validation.",
                "macOS,Linux,Windows", "OpenGL / Metal", "SolidBuilds Lab",
                "https://tactile.example.com", "https://tactile.example.com/privacy",
                "Draft", false, false, false, 0, 0m, 0, "FileUpload", null, -1),
        };

        var catMap = categories.ToDictionary(c => c.Name, c => c.Id);
        var createdApps = new List<Domain.Entities.Application>();

        for (var i = 0; i < appDefinitions.Length; i++)
        {
            var s = appDefinitions[i];
            var code = string.Concat(s.Name.Split(' ').Take(2).Select(w => char.ToUpperInvariant(w[0])));
            var logoUrl = SaveSvgMedia(storageRoot, "logos", $"{s.Slug}-logo.svg", CreateAppLogoSvg(code, s.Name, i));
            var bannerUrl = SaveSvgMedia(storageRoot, "banners", $"{s.Slug}-banner.svg", CreateAppBannerSvg(s.Name, s.CategoryName, s.Version));

            var app = new Domain.Entities.Application
            {
                Name = s.Name,
                Slug = s.Slug,
                LogoUrl = logoUrl,
                BannerUrl = bannerUrl,
                ShortDescription = s.ShortDescription,
                FullDescription = s.FullDescription,
                CategoryId = catMap[s.CategoryName],
                CurrentVersion = s.Version,
                ReleaseDate = now.AddDays(s.DaysAgo),
                ApplicationSize = s.SizeText,
                SizeBytes = ParseSizeBytes(s.SizeText),
                MinimumRequirements = s.Requirements,
                SupportedPlatforms = s.Platforms,
                DeveloperName = s.Developer,
                ApplicationWebsite = s.Website,
                PrivacyPolicyUrl = s.PrivacyUrl,
                PublishMethod = s.PublishMethod,
                ExternalDownloadUrl = s.ExternalUrl,
                Status = s.Status,
                IsFeatured = s.IsFeatured,
                IsTrending = s.IsTrending,
                IsRecommended = s.IsRecommended,
                TotalDownloads = s.Downloads,
                AverageRating = s.AvgRating,
                ReviewCount = s.ReviewCount,
                CreatedByUserId = admin.Id,
                ApprovedByUserId = s.Status == "Published" ? admin.Id : null,
                ApprovedAt = s.Status == "Published" ? now.AddDays(s.DaysAgo) : null,
                CreatedAt = now.AddDays(s.DaysAgo),
                IsActive = true,
                IsSampleData = true
            };
            createdApps.Add(app);
        }

        await db.Applications.AddRangeAsync(createdApps);
        await db.SaveChangesAsync();

        // Create files, versions, and screenshots for each app
        var filesToAdd = new List<ApplicationFile>();
        var versionsToAdd = new List<ApplicationVersion>();
        var screenshotsToAdd = new List<ApplicationScreenshot>();

        foreach (var app in createdApps)
        {
            // Two screenshots per app
            screenshotsToAdd.Add(new ApplicationScreenshot
            {
                ApplicationId = app.Id,
                ImageUrl = SaveSvgMedia(storageRoot, "screenshots", $"{app.Slug}-1.svg", CreateScreenshotSvg(app.Name, "Workspace Canvas", app.CurrentVersion, 1)),
                Caption = $"{app.Name} — Main Workspace",
                DisplayOrder = 1,
                CreatedAt = app.CreatedAt
            });
            screenshotsToAdd.Add(new ApplicationScreenshot
            {
                ApplicationId = app.Id,
                ImageUrl = SaveSvgMedia(storageRoot, "screenshots", $"{app.Slug}-2.svg", CreateScreenshotSvg(app.Name, "Inspector & Telemetry", app.CurrentVersion, 2)),
                Caption = $"{app.Name} — Inspector & Precision Controls",
                DisplayOrder = 2,
                CreatedAt = app.CreatedAt
            });

            if (app.PublishMethod == "FileUpload")
            {
                var (relPath, storedName, bytes, hash) = CreateSampleZipPackage(storageRoot, app.Slug, app.Name, app.CurrentVersion);
                var fileEntity = new ApplicationFile
                {
                    ApplicationId = app.Id,
                    OriginalFileName = $"{app.Slug}-v{app.CurrentVersion}.zip",
                    StoredFileName = storedName,
                    RelativePath = relPath,
                    ContentType = "application/zip",
                    FileExtension = ".zip",
                    FileSizeBytes = bytes,
                    Sha256Hash = hash,
                    UploadedByUserId = admin.Id,
                    CreatedAt = app.CreatedAt
                };
                filesToAdd.Add(fileEntity);
                await db.ApplicationFiles.AddAsync(fileEntity);
                await db.SaveChangesAsync();

                versionsToAdd.Add(new ApplicationVersion
                {
                    ApplicationId = app.Id,
                    VersionNumber = app.CurrentVersion,
                    ReleaseNotes = $"Initial verified release {app.CurrentVersion} with performance tuning, stability fixes, and native platform binaries.",
                    ReleaseDate = app.ReleaseDate,
                    ApplicationSize = app.ApplicationSize,
                    ApplicationFileId = fileEntity.Id,
                    IsCurrent = true,
                    CreatedAt = app.CreatedAt
                });
            }
            else
            {
                versionsToAdd.Add(new ApplicationVersion
                {
                    ApplicationId = app.Id,
                    VersionNumber = app.CurrentVersion,
                    ReleaseNotes = $"Release {app.CurrentVersion} distributed via verified external mirror.",
                    ReleaseDate = app.ReleaseDate,
                    ApplicationSize = app.ApplicationSize,
                    ExternalDownloadUrl = app.ExternalDownloadUrl,
                    IsCurrent = true,
                    CreatedAt = app.CreatedAt
                });
            }

            // Add one older version for rich version history on featured apps
            if (app.IsFeatured)
            {
                versionsToAdd.Add(new ApplicationVersion
                {
                    ApplicationId = app.Id,
                    VersionNumber = "1.0.0",
                    ReleaseNotes = "Foundational release establishing core local workspace and keyboard ergonomics.",
                    ReleaseDate = app.ReleaseDate.AddMonths(-3),
                    ApplicationSize = app.ApplicationSize,
                    ExternalDownloadUrl = app.ExternalDownloadUrl,
                    IsCurrent = false,
                    CreatedAt = app.CreatedAt.AddMonths(-3)
                });
            }
        }

        await db.ApplicationScreenshots.AddRangeAsync(screenshotsToAdd);
        await db.ApplicationVersions.AddRangeAsync(versionsToAdd);
        await db.SaveChangesAsync();

        // 5. Reviews (realistic 1-5 stars, including Pending and Flagged reviews)
        var reviewers = users.Skip(2).ToList();
        var reviewSeeds = new[]
        {
            (0, 0, 5, "Astonishingly calm writing environment", "Zero visual noise, instant search across 12,000 markdown notes, and rock-solid local encryption.", "Approved", false, 0, (string?)null, -20),
            (0, 1, 5, "Replaced three separate tools", "Reading and writing feels super responsive. Syncing over local git works effortlessly.", "Approved", false, 0, (string?)null, -15),
            (0, 2, 4, "Near perfection on macOS", "Would love Vim visual-block improvements, otherwise my daily driver for technical specs.", "Approved", false, 0, (string?)null, -8),
            (0, 3, 5, "Clean, durable software", "No forced cloud subscriptions. Just fast native performance.", "Approved", false, 0, (string?)null, -4),

            (1, 0, 5, "Finally an API workbench without bloat", "Startup takes less than a second and the YAML schema diffs are legible in code review.", "Approved", false, 0, (string?)null, -22),
            (1, 2, 5, "Essential for GraphQL and REST teams", "TLS inspection and environment vaults saved our backend squad hours.", "Approved", false, 0, (string?)null, -16),
            (1, 4, 4, "Solid Windows and Linux parity", "Keyboard shortcuts match across platforms. Minor latency on 10MB JSON payloads.", "Approved", false, 0, (string?)null, -9),
            (1, 5, 5, "Worth every kilobyte", "Clean high-readability layout makes debugging comfortable at night.", "Approved", false, 0, (string?)null, -3),
            (1, 6, 2, "Suspicious spam review text buy cheap links", "Visit random-unverified-link for discounts.", "Flagged", true, 3, "Promotional spam link reported by community", -2),

            (2, 1, 5, "Optical precision for vector work", "Bezier handle snapping and variable font axes feel responsive at 120Hz.", "Approved", false, 0, (string?)null, -18),
            (2, 3, 4, "Great SVG hygiene", "Exported SVG paths need zero manual cleanup before shipping in Angular.", "Approved", false, 0, (string?)null, -11),
            (2, 7, 5, "Cleanest interface in its category", "Everything stays out of the way of the artboard.", "Pending", false, 0, (string?)null, -1),

            (3, 0, 5, "FIDO2 support works seamlessly", "Tested with YubiKey 5C over USB-C and NFC; unlocking is instantaneous.", "Approved", false, 0, (string?)null, -14),
            (3, 2, 5, "Auditable and transparent", "Memory protection and Argon2id tuning inspire genuine confidence.", "Approved", false, 0, (string?)null, -10),
            (3, 4, 5, "Cross-platform consistency", "Vault sync between Linux workstation and iOS is frictionless.", "Approved", false, 0, (string?)null, -5),
            (3, 8, 4, "Rock solid", "CLI export utility is well documented.", "Approved", false, 0, (string?)null, -2),

            (5, 0, 5, "Instant command palette", "Replaces built-in search everywhere. Window tiling presets are super crisp.", "Approved", false, 0, (string?)null, -12),
            (5, 1, 5, "Zero lag", "Uses under 40 MB of RAM on Windows 11.", "Approved", false, 0, (string?)null, -6),
            (5, 6, 4, "Clean and predictable", "Plugin API is straightforward.", "Approved", false, 0, (string?)null, -3),
            (9, 3, 5, "Meditative spatial puzzles", "Sound design and brushed silver geometry are extraordinary.", "Approved", false, 0, (string?)null, -7),
        };

        var reviews = new List<ApplicationReview>();
        foreach (var (appIdx, revIdx, rating, title, content, status, reported, repCount, repReason, daysAgo) in reviewSeeds)
        {
            reviews.Add(new ApplicationReview
            {
                ApplicationId = createdApps[appIdx].Id,
                UserId = reviewers[revIdx % reviewers.Count].Id,
                Rating = rating,
                Title = title,
                Content = content,
                Status = status,
                IsReported = reported,
                ReportCount = repCount,
                ReportReason = repReason,
                ModeratedByUserId = status == "Approved" ? admin.Id : null,
                ModeratedAt = status == "Approved" ? now.AddDays(daysAgo) : null,
                CreatedAt = now.AddDays(daysAgo),
                IsSampleData = true
            });
        }
        await db.ApplicationReviews.AddRangeAsync(reviews);
        await db.SaveChangesAsync();

        // 6. WebsiteVisits & ApplicationDownloads & UserLoginHistory across 12 months/30 days (Sample Analytics)
        var countries = new[]
        {
            ("India", "Mumbai", "Mumbai, India"),
            ("India", "Bengaluru", "Bengaluru, India"),
            ("United States", "San Francisco", "San Francisco, United States"),
            ("United States", "New York", "New York, United States"),
            ("Germany", "Munich", "Munich, Germany"),
            ("United Kingdom", "London", "London, United Kingdom"),
            ("Singapore", "Singapore", "Singapore, Singapore"),
            ("Japan", "Tokyo", "Tokyo, Japan"),
            ("France", "Paris", "Paris, France")
        };
        var osList = new[] { "Windows", "macOS", "Linux", "iOS", "Android" };
        var browsers = new[] { "Google Chrome", "Apple Safari", "Mozilla Firefox", "Microsoft Edge" };
        var devices = new[] { "Desktop", "Desktop", "Desktop", "Mobile", "Tablet" };
        var paths = new[] { "/", "/applications", "/trending", "/categories", "/applications/1", "/applications/2", "/about" };

        var visits = new List<WebsiteVisit>();
        var downloads = new List<ApplicationDownload>();
        var loginHistories = new List<UserLoginHistory>();

        var rng = new Random(2026);
        for (int day = 0; day < 90; day++)
        {
            var visitCountForDay = day < 14 ? rng.Next(6, 12) : rng.Next(2, 5);
            for (int j = 0; j < visitCountForDay; j++)
            {
                var geo = countries[rng.Next(countries.Length)];
                visits.Add(new WebsiteVisit
                {
                    Path = paths[rng.Next(paths.Length)],
                    Referrer = j % 3 == 0 ? "https://news.ycombinator.com" : "direct",
                    UserId = j % 4 == 0 ? reviewers[rng.Next(reviewers.Count)].Id : null,
                    SessionId = $"seed-sess-{day}-{j}",
                    IpAddress = $"203.0.113.{rng.Next(1, 250)}",
                    Country = geo.Item1,
                    City = geo.Item2,
                    ApproximateLocation = geo.Item3,
                    OperatingSystem = osList[rng.Next(osList.Length)],
                    Browser = browsers[rng.Next(browsers.Length)],
                    DeviceType = devices[rng.Next(devices.Length)],
                    VisitedAt = now.AddDays(-day).AddHours(-rng.Next(0, 23)),
                    CreatedAt = now.AddDays(-day),
                    IsSampleData = true
                });
            }
        }

        // Also seed monthly baseline visits across past 11 months so yearly chart is full
        for (int month = 3; month <= 11; month++)
        {
            for (int k = 0; k < 15; k++)
            {
                var geo = countries[rng.Next(countries.Length)];
                visits.Add(new WebsiteVisit
                {
                    Path = paths[rng.Next(paths.Length)],
                    IpAddress = $"203.0.113.{rng.Next(1, 250)}",
                    Country = geo.Item1,
                    City = geo.Item2,
                    ApproximateLocation = geo.Item3,
                    OperatingSystem = osList[rng.Next(osList.Length)],
                    Browser = browsers[rng.Next(browsers.Length)],
                    DeviceType = devices[rng.Next(devices.Length)],
                    VisitedAt = now.AddMonths(-month).AddDays(rng.Next(-10, 10)),
                    CreatedAt = now.AddMonths(-month),
                    IsSampleData = true
                });
            }
        }

        for (int d = 0; d < 120; d++)
        {
            var app = createdApps[rng.Next(12)]; // published apps
            var geo = countries[rng.Next(countries.Length)];
            var user = reviewers[rng.Next(reviewers.Count)];
            var platforms = app.SupportedPlatforms.Split(',');
            downloads.Add(new ApplicationDownload
            {
                ApplicationId = app.Id,
                UserId = d % 5 == 0 ? null : user.Id,
                IpAddress = $"198.51.100.{rng.Next(1, 240)}",
                Country = geo.Item1,
                City = geo.Item2,
                Platform = platforms[rng.Next(platforms.Length)].Trim(),
                Browser = browsers[rng.Next(browsers.Length)],
                OperatingSystem = osList[rng.Next(osList.Length)],
                DeviceType = devices[rng.Next(devices.Length)],
                DownloadedAt = now.AddDays(-rng.Next(0, 90)).AddHours(-rng.Next(0, 23)),
                CreatedAt = now.AddDays(-rng.Next(0, 90)),
                IsSampleData = true
            });
        }

        foreach (var u in users)
        {
            loginHistories.Add(new UserLoginHistory
            {
                UserId = u.Id,
                LoginType = u.Id == admin.Id ? "Admin" : "User",
                IpAddress = u.LastLoginIp ?? "198.51.100.42",
                Browser = u.LastLoginBrowser ?? "Google Chrome",
                OperatingSystem = u.LastLoginOs ?? "Windows",
                Device = u.LastLoginDevice ?? "Desktop",
                ApproximateLocation = u.LastLoginLocation ?? $"{u.City}, {u.Country}",
                Success = true,
                LoggedInAt = u.LastLoginAt ?? u.CreatedAt,
                CreatedAt = u.LastLoginAt ?? u.CreatedAt,
                IsSampleData = u.IsSampleData
            });
        }

        await db.WebsiteVisits.AddRangeAsync(visits);
        await db.ApplicationDownloads.AddRangeAsync(downloads);
        await db.UserLoginHistory.AddRangeAsync(loginHistories);
        await db.SaveChangesAsync();

        // 7. Support Tickets & Replies
        var ticket1 = new SupportTicket
        {
            TicketNumber = "SUP-2026-0001",
            UserId = demoUser.Id,
            Email = demoUser.Email,
            Subject = "Checksum verification steps for macOS dmg release",
            Category = "Download Problem",
            Description = "Could you publish the SHA-256 verification command alongside the Solstice Audio Desk release notes?",
            ApplicationId = createdApps[4].Id,
            Status = "In Progress",
            Priority = "Medium",
            AssignedToUserId = supportUser.Id,
            CreatedAt = now.AddDays(-4),
            IsSampleData = true
        };
        var ticket2 = new SupportTicket
        {
            TicketNumber = "SUP-2026-0002",
            UserId = reviewers[1].Id,
            Email = reviewers[1].Email,
            Subject = "Feature request: ARM64 Linux AppImage builds",
            Category = "Feature Request",
            Description = "Would love native aarch64 builds for Vespera API Studio on Debian and Fedora workstations.",
            ApplicationId = createdApps[1].Id,
            Status = "Open",
            Priority = "High",
            CreatedAt = now.AddDays(-2),
            IsSampleData = true
        };
        var ticket3 = new SupportTicket
        {
            TicketNumber = "SUP-2026-0003",
            UserId = reviewers[2].Id,
            Email = reviewers[2].Email,
            Subject = "Request to list Chronos Spreadsheet",
            Category = "Application Request",
            Description = "Is it possible to review and list Chronos Spreadsheet in the Business category?",
            Status = "Resolved",
            Priority = "Low",
            AssignedToUserId = admin.Id,
            ResolvedAt = now.AddDays(-1),
            CreatedAt = now.AddDays(-9),
            IsSampleData = true
        };
        await db.SupportTickets.AddRangeAsync(ticket1, ticket2, ticket3);
        await db.SaveChangesAsync();

        await db.SupportTicketReplies.AddRangeAsync(
            new SupportTicketReply
            {
                SupportTicketId = ticket1.Id,
                AuthorUserId = supportUser.Id,
                AuthorName = supportUser.FullName,
                AuthorRole = "SupportStaff",
                Message = "Thank you for reaching out. We have forwarded this to Solstice Acoustics and are adding inline SHA-256 checksums to the release drawer.",
                IsInternalNote = false,
                CreatedAt = now.AddDays(-3)
            },
            new SupportTicketReply
            {
                SupportTicketId = ticket1.Id,
                AuthorUserId = supportUser.Id,
                AuthorName = supportUser.FullName,
                AuthorRole = "SupportStaff",
                Message = "Internal note: Verify mirrored checksum matches publisher PGP manifest before marking resolved.",
                IsInternalNote = true,
                CreatedAt = now.AddDays(-3).AddMinutes(12)
            },
            new SupportTicketReply
            {
                SupportTicketId = ticket3.Id,
                AuthorUserId = admin.Id,
                AuthorName = admin.FullName,
                AuthorRole = "Admin",
                Message = "We have initiated onboarding review with the Chronos developer team. Thank you for the suggestion.",
                IsInternalNote = false,
                CreatedAt = now.AddDays(-1)
            }
        );

        // 8. Coffee Settings & Donations + Platform Settings
        var defaultCoffeeQr = SaveSvgMedia(storageRoot, "coffee", "default-upi-qr-notice.svg", CreateMonogramSvg("UPI", "#252728", "#F4F4F1"));
        var settings = new List<PlatformSetting>
        {
            new() { SettingKey = "Coffee.UpiId", SettingValue = "solidbuilds@okicici", Category = "Coffee", Description = "Configured Indian UPI VPA" },
            new() { SettingKey = "Coffee.PayeeName", SettingValue = "SolidBuilds Studio", Category = "Coffee", Description = "UPI Payee Display Name" },
            new() { SettingKey = "Coffee.QrCodeImageUrl", SettingValue = "", Category = "Coffee", Description = "Optional uploaded UPI QR image (dynamic scannable QR renders automatically)" },
            new() { SettingKey = "Coffee.SuggestedAmounts", SettingValue = JsonSerializer.Serialize(new[] { 99, 199, 499, 999 }), Category = "Coffee", Description = "Suggested INR amounts" },
            new() { SettingKey = "Coffee.PaymentInstructions", SettingValue = "Scan the UPI QR code or tap Open UPI App with your preferred Indian UPI app (BHIM, GPay, PhonePe, Paytm). After transferring, enter your 12-digit UTR / Transaction Reference ID below so our team can verify your contribution.", Category = "Coffee", Description = "Donor payment instructions" },
            new() { SettingKey = "Coffee.ThankYouMessage", SettingValue = "Thank you for supporting independent software curation. Your UTR reference has been queued for manual payment verification.", Category = "Coffee", Description = "Post-submission acknowledgement" },

            new() { SettingKey = "Platform.Name", SettingValue = "SolidBuilds", Category = "General", Description = "Marketplace display name" },
            new() { SettingKey = "Platform.Tagline", SettingValue = "Your destination for discovering exceptional applications.", Category = "General", Description = "Primary storefront tagline" },
            new() { SettingKey = "Platform.SupportEmail", SettingValue = "dhanusubramanir@gmail.com", Category = "General", Description = "Public contact email" },
            new() { SettingKey = "Platform.PrivacyDisclosure", SettingValue = "We collect minimal IP-derived region, browser, and device diagnostics strictly to verify downloads, protect account integrity, and aggregate anonymized store telemetry. No third-party ad trackers are ever embedded.", Category = "Privacy", Description = "User privacy disclosure" },
            new() { SettingKey = "Platform.RequireReviewApproval", SettingValue = "false", Category = "Moderation", Description = "Hold new user reviews for admin approval before listing" },
            new() { SettingKey = "Platform.AllowPublicRegistration", SettingValue = "true", Category = "Auth", Description = "Allow new user registrations on /register" },
            new() { SettingKey = "Auth.AdminOtpEnabled", SettingValue = "false", Category = "Auth", Description = "Require 6-digit email OTP verification during administrator sign-in" }
        };
        await db.PlatformSettings.AddRangeAsync(settings);

        await db.CoffeeDonations.AddRangeAsync(
            new CoffeeDonation
            {
                UserId = demoUser.Id,
                DonorName = "Alex Mercer",
                DonorEmail = demoUser.Email,
                AmountInr = 499m,
                UpiIdUsed = "solidbuilds@okicici",
                UpiTransactionRef = "431982041192",
                Message = "Grateful for the zero-bloat curation standards.",
                VerificationStatus = "Verified",
                VerifiedByUserId = admin.Id,
                VerifiedAt = now.AddDays(-5),
                CreatedAt = now.AddDays(-6),
                IsSampleData = true
            },
            new CoffeeDonation
            {
                UserId = reviewers[0].Id,
                DonorName = "Ananya Sharma",
                DonorEmail = "ananya.sharma@example.com",
                AmountInr = 199m,
                UpiIdUsed = "solidbuilds@okicici",
                UpiTransactionRef = "612049182304",
                Message = "Keep up the craft!",
                VerificationStatus = "PendingVerification",
                CreatedAt = now.AddHours(-14),
                IsSampleData = true
            }
        );

        // 9. Notifications & Admin Activity Logs
        await db.Notifications.AddRangeAsync(
            new Notification
            {
                TargetRole = "Admin",
                Title = "2 applications awaiting release approval",
                Message = "Lattice CAD Viewer and Cipher Tunnel have been submitted for publication inspection.",
                Type = "Application",
                ActionUrl = "/admin/applications",
                IsRead = false,
                CreatedAt = now.AddHours(-3)
            },
            new Notification
            {
                TargetRole = "Admin",
                Title = "Flagged community review",
                Message = "A review on Vespera API Studio received 3 community flags and awaits moderation.",
                Type = "Review",
                ActionUrl = "/admin/reviews",
                IsRead = false,
                CreatedAt = now.AddHours(-6)
            },
            new Notification
            {
                TargetRole = "Admin",
                Title = "UPI contribution awaiting verification",
                Message = "Reference #612049182304 (INR 199) submitted for manual settlement check.",
                Type = "System",
                ActionUrl = "/admin/coffee",
                IsRead = false,
                CreatedAt = now.AddHours(-14)
            }
        );

        await db.AdminActivityLogs.AddRangeAsync(
            new AdminActivityLog
            {
                AdminUserId = admin.Id,
                AdminName = admin.FullName,
                Action = "Application.Approved",
                EntityType = "Application",
                EntityId = createdApps[11].Id.ToString(),
                Details = "Published Chronicle Focus v1.1.0 to public catalog",
                IpAddress = "103.21.58.12",
                CreatedAt = now.AddDays(-3),
                IsSampleData = true
            },
            new AdminActivityLog
            {
                AdminUserId = supportUser.Id,
                AdminName = supportUser.FullName,
                Action = "SupportTicket.Replied",
                EntityType = "SupportTicket",
                EntityId = ticket1.TicketNumber,
                Details = "Responded to checksum inquiry on Solstice Audio Desk",
                IpAddress = "49.36.112.44",
                CreatedAt = now.AddDays(-3),
                IsSampleData = true
            }
        );

        await db.SaveChangesAsync();
        await EnsureSecuritySeedAsync(db);
        await StampSchemaVersionAsync(db);
        _ = defaultCoffeeQr;
    }

    private static async Task EnsureAdminAndBrandingAsync(AppStoreDbContext db, string? storageRoot = null)
    {
        var changed = false;

        var adminRole = await db.Roles.FirstOrDefaultAsync(r => r.Name == "Admin");
        var userRole = await db.Roles.FirstOrDefaultAsync(r => r.Name == "User");

        const string targetAdminEmail = "ops.admin@solidbuilds.io";
        var singleAdmin = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == targetAdminEmail);
        if (singleAdmin is null)
        {
            var legacyAdmin = await db.Users.FirstOrDefaultAsync(u =>
                u.Email.ToLower() == "dhanusubramanir@gmail.com" || u.Email.ToLower() == "admin@appstore.io");
            if (legacyAdmin is not null)
            {
                legacyAdmin.Email = targetAdminEmail;
                legacyAdmin.FullName = "SolidBuilds Administrator";
                legacyAdmin.PasswordHash = BCrypt.Net.BCrypt.HashPassword("SbAdmin#2026!94");
                legacyAdmin.IsEmailVerified = true;
                legacyAdmin.IsActive = true;
                singleAdmin = legacyAdmin;
                changed = true;
            }
            else
            {
                var now = DateTime.UtcNow;
                singleAdmin = new User
                {
                    FullName = "SolidBuilds Administrator",
                    Email = targetAdminEmail,
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("SbAdmin#2026!94"),
                    DateOfBirth = new DateTime(1990, 4, 18),
                    Age = CalculateAge(new DateTime(1990, 4, 18)),
                    PhoneNumber = "+91 98201 44010",
                    Country = "India",
                    State = "Maharashtra",
                    City = "Mumbai",
                    IsEmailVerified = true,
                    IsActive = true,
                    CreatedAt = now,
                    IsSampleData = false
                };
                await db.Users.AddAsync(singleAdmin);
                await db.SaveChangesAsync();
                changed = true;
            }
        }

        if (adminRole is not null)
        {
            var extraAdminRoles = await db.UserRoles
                .Where(ur => ur.RoleId == adminRole.Id && ur.UserId != singleAdmin.Id)
                .ToListAsync();
            if (extraAdminRoles.Count > 0)
            {
                db.UserRoles.RemoveRange(extraAdminRoles);
                changed = true;
            }

            var hasAdminRole = await db.UserRoles.AnyAsync(ur => ur.RoleId == adminRole.Id && ur.UserId == singleAdmin.Id);
            if (!hasAdminRole)
            {
                await db.UserRoles.AddAsync(new UserRole { UserId = singleAdmin.Id, RoleId = adminRole.Id, AssignedAt = DateTime.UtcNow });
                changed = true;
            }
        }

        const string targetMemberEmail = "member.one@solidbuilds.io";
        var dedicatedMember = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == targetMemberEmail);
        if (dedicatedMember is null)
        {
            dedicatedMember = new User
            {
                FullName = "SolidBuilds Member",
                Email = targetMemberEmail,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("SbMember#2026!48"),
                DateOfBirth = new DateTime(1996, 8, 22),
                Age = CalculateAge(new DateTime(1996, 8, 22)),
                PhoneNumber = "+91 98201 55210",
                Country = "India",
                State = "Maharashtra",
                City = "Pune",
                IsEmailVerified = true,
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                IsSampleData = false
            };
            await db.Users.AddAsync(dedicatedMember);
            await db.SaveChangesAsync();
            if (userRole is not null)
            {
                await db.UserRoles.AddAsync(new UserRole { UserId = dedicatedMember.Id, RoleId = userRole.Id, AssignedAt = DateTime.UtcNow });
            }
            changed = true;
        }

        if (!await db.PlatformSettings.AnyAsync(s => s.SettingKey == "Auth.AdminOtpEnabled"))
        {
            await db.PlatformSettings.AddAsync(new PlatformSetting
            {
                SettingKey = "Auth.AdminOtpEnabled",
                SettingValue = "false",
                Category = "Auth",
                Description = "Require 6-digit email OTP verification during administrator sign-in"
            });
            changed = true;
        }

        var hasNewDemoUser = await db.Users.AnyAsync(u => u.Email.ToLower() == "alex.mercer@solidbuilds.io");
        if (!hasNewDemoUser)
        {
            var oldDemoUser = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == "alex.mercer@atelier.io");
            if (oldDemoUser is not null)
            {
                oldDemoUser.Email = "alex.mercer@solidbuilds.io";
                changed = true;
            }
        }

        var settingUpdates = new Dictionary<string, (string OldVal, string NewVal)>
        {
            ["Platform.Name"] = ("Atelier AppStore", "SolidBuilds"),
            ["Platform.SupportEmail"] = ("concierge@atelier-appstore.io", "dhanusubramanir@gmail.com"),
            ["Coffee.PayeeName"] = ("Atelier AppStore Studio", "SolidBuilds Studio"),
            ["Coffee.UpiId"] = ("atelier.appstore@okicici", "solidbuilds@okicici"),
        };

        var existingSettings = await db.PlatformSettings
            .Where(s => settingUpdates.Keys.Contains(s.SettingKey))
            .ToListAsync();
        foreach (var s in existingSettings)
        {
            if (settingUpdates.TryGetValue(s.SettingKey, out var pair) &&
                (string.Equals(s.SettingValue, pair.OldVal, StringComparison.OrdinalIgnoreCase) || s.SettingKey == "Platform.SupportEmail"))
            {
                if (s.SettingValue != pair.NewVal)
                {
                    s.SettingValue = pair.NewVal;
                    changed = true;
                }
            }
        }

        var oldDonations = await db.CoffeeDonations
            .Where(d => d.UpiIdUsed == "atelier.appstore@okicici")
            .ToListAsync();
        foreach (var donation in oldDonations)
        {
            donation.UpiIdUsed = "solidbuilds@okicici";
            changed = true;
        }

        var cleanCategoryDescriptions = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["productivity"] = "Workspaces, Markdown notes, calendars, and focus tools.",
            ["design"] = "Vector drawing, image editing, and CAD modeling suites.",
            ["multimedia"] = "Lossless audio mastering, color grading decks, and capture tools.",
            ["business"] = "Financial ledgers, structured client portals, and forecasting suites.",
            ["entertainment"] = "Audio streaming, media players, and reading companions.",
            ["games"] = "Logic puzzles, spatial challenges, and strategy titles.",
        };
        var sampleCategories = await db.ApplicationCategories.Where(c => c.IsSampleData).ToListAsync();
        foreach (var cat in sampleCategories)
        {
            if (cleanCategoryDescriptions.TryGetValue(cat.Slug, out var cleanDesc) && cat.Description != cleanDesc)
            {
                cat.Description = cleanDesc;
                changed = true;
            }
        }

        var cleanAppCopy = new Dictionary<string, (string Dev, string ShortDesc, string FullDesc)>(StringComparer.OrdinalIgnoreCase)
        {
            ["monolith-notes"] = (
                "Krono Softworks",
                "Local-first markdown workspace with fast search and offline sync.",
                "Monolith Notes is built for writers, teams, and engineers who rely on plain markdown storage, instant keyboard navigation, bidirectional knowledge graphs, and encrypted snapshots."),
            ["vespera-api-studio"] = (
                "SolidBuilds Lab",
                "Zero-telemetry HTTP, GraphQL, and gRPC workbench with git-friendly collections.",
                "Vespera API Studio streamlines backend inspection without cloud lock-in. Inspect TLS handshakes, execute automated schema assertions, mock OpenAPI endpoints locally, and share clean YAML workspaces in source control."),
            ["kinetix-vector"] = (
                "Forma Digital GmbH",
                "Precision Bezier drawing, kerning controls, and vector export.",
                "Built for technical illustration and vector editing, Kinetix Vector pairs GPU-accelerated canvas rendering with real-time SVG export, alignment guides, and reusable symbol libraries."),
            ["solstice-audio-desk"] = (
                "Solstice Acoustics",
                "32-bit floating-point mastering console with phase-linear room correction.",
                "Solstice Audio Desk delivers studio-grade acoustic calibration, LUFS loudness metering, and precision mixing controls in a focused workspace built for long mastering sessions."),
            ["orbit-launcher"] = (
                "Nordic Softworks",
                "Sub-millisecond command palette for files, calculations, and window tiling.",
                "Summon applications, calculate unit conversions, inspect clipboard history, and snap multi-monitor layouts in a single fast overlay with zero background CPU drain."),
            ["meridian-ledger"] = (
                "Meridian Works",
                "Double-entry treasury workspace with multi-currency reconciliation and GST exports.",
                "Built for lean teams and software companies, Meridian Ledger keeps cashflow statements, invoice schedules, and quarterly tax exports under your direct local custody."),
            ["euclid-canvas"] = (
                "Euclid Academic Press",
                "Interactive geometric proof studio and symbolic calculus notebook.",
                "Explore conic sections, differential fields, and matrix transformations with smooth interactive sliders and publication-ready LaTeX PDF export."),
            ["nocturne-vinyl"] = (
                "Nocturne Audio",
                "Bit-perfect FLAC and DSD reference player with album metadata archive.",
                "Rediscover your lossless library with zero streaming clutter, gapless playback, replay-gain normalization, and responsive audio telemetry."),
            ["quadrant-logic"] = (
                "Quadrant Interactive",
                "Spatial puzzle game built around light, shadow, and rotation.",
                "Solve 120 handcrafted kinetic geometry puzzles set within clean geometric levels. Features soothing procedural acoustics and offline cloud-free saves."),
            ["pulse-profiler"] = (
                "SolidBuilds Lab",
                "Low-overhead .NET and native memory flamegraph inspector.",
                "Capture allocation call trees, GC pause timelines, and thread lock contention in real time with less than 1% runtime overhead."),
            ["chronicle-focus"] = (
                "Krono Softworks",
                "Focused time-blocking scheduler with session logs and calendar sync.",
                "Replace noisy notification feeds with a quiet time-blocking timer built for uninterrupted work."),
            ["tactile-terminal"] = (
                "SolidBuilds Lab",
                "GPU-rendered multiplex terminal with split panes and session replay.",
                "Draft specification for Tactile Terminal ahead of internal QA validation."),
        };
        var sampleApps = await db.Applications.Where(a => a.IsSampleData).ToListAsync();
        foreach (var app in sampleApps)
        {
            if (cleanAppCopy.TryGetValue(app.Slug, out var copy))
            {
                if (app.DeveloperName != copy.Dev || app.ShortDescription != copy.ShortDesc || app.FullDescription != copy.FullDesc)
                {
                    app.DeveloperName = copy.Dev;
                    app.ShortDescription = copy.ShortDesc;
                    app.FullDescription = copy.FullDesc;
                    changed = true;
                }
            }
        }

        var oldScreenshots = await db.ApplicationScreenshots
            .Where(s => s.Caption != null && s.Caption.Contains("Primary Architectural Workspace"))
            .ToListAsync();
        foreach (var shot in oldScreenshots)
        {
            shot.Caption = shot.Caption!.Replace("Primary Architectural Workspace", "Main Workspace");
            changed = true;
        }

        var oldVersions = await db.ApplicationVersions
            .Where(v => v.ReleaseNotes != null && v.ReleaseNotes.Contains("refined surface contrast"))
            .ToListAsync();
        foreach (var ver in oldVersions)
        {
            ver.ReleaseNotes = ver.ReleaseNotes!.Replace("refined surface contrast", "stability fixes");
            changed = true;
        }

        var oldReviews = await db.ApplicationReviews
            .Where(r => r.Content.Contains("Typography feels like") || r.Content.Contains("silver/graphite aesthetic"))
            .ToListAsync();
        foreach (var rev in oldReviews)
        {
            if (rev.Content.Contains("Typography feels like"))
                rev.Content = "Reading and writing feels super responsive. Syncing over local git works effortlessly.";
            if (rev.Content.Contains("silver/graphite aesthetic"))
                rev.Content = "Clean high-readability layout makes debugging comfortable at night.";
            changed = true;
        }

        if (changed)
            await db.SaveChangesAsync();

        await EnsureSecuritySeedAsync(db);
        await EnsureSampleStorageAssetsAsync(db, storageRoot ?? string.Empty);

        if (!string.IsNullOrWhiteSpace(storageRoot))
        {
            var bannerDir = Path.Combine(storageRoot, "Media", "banners");
            if (Directory.Exists(bannerDir))
            {
                foreach (var svgPath in Directory.EnumerateFiles(bannerDir, "*.svg"))
                {
                    var content = File.ReadAllText(svgPath, Encoding.UTF8);
                    var updated = content
                        .Replace("Verified binary architecture · Atelier Marketplace", "Verified Release · SolidBuilds Marketplace")
                        .Replace("Verified binary architecture · SolidBuilds Marketplace", "Verified Release · SolidBuilds Marketplace");
                    if (!string.Equals(content, updated, StringComparison.Ordinal))
                        File.WriteAllText(svgPath, updated, Encoding.UTF8);
                }
            }
        }
    }

    private static async Task EnsureSampleStorageAssetsAsync(AppStoreDbContext db, string storageRoot)
    {
        if (string.IsNullOrWhiteSpace(storageRoot))
            return;

        EnsureSvgIfMissing(storageRoot, "avatars", "admin-avatar.svg", () => CreateMonogramSvg("SB", "#252728", "#F4F4F1"));
        EnsureSvgIfMissing(storageRoot, "avatars", "alex-avatar.svg", () => CreateMonogramSvg("AM", "#454849", "#F4F4F1"));
        EnsureSvgIfMissing(storageRoot, "avatars", "rohan-avatar.svg", () => CreateMonogramSvg("RK", "#454849", "#E8E9E7"));
        EnsureSvgIfMissing(storageRoot, "coffee", "default-upi-qr-notice.svg", () => CreateMonogramSvg("UPI", "#252728", "#F4F4F1"));

        var sampleUsers = await db.Users
            .Where(u => u.IsSampleData && u.ProfilePictureUrl != null && u.ProfilePictureUrl.StartsWith("/storage/Media/avatars/") && u.ProfilePictureUrl.EndsWith(".svg"))
            .ToListAsync();
        foreach (var user in sampleUsers)
        {
            var fileName = Path.GetFileName(user.ProfilePictureUrl!);
            var initials = string.Concat(user.FullName.Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(s => char.ToUpperInvariant(s[0])));
            if (string.IsNullOrEmpty(initials)) initials = "SB";
            EnsureSvgIfMissing(storageRoot, "avatars", fileName, () => CreateMonogramSvg(initials, "#454849", "#F4F4F1"));
        }

        var sampleCategories = await db.ApplicationCategories
            .Where(c => c.IsSampleData && c.ImageUrl != null && c.ImageUrl.StartsWith("/storage/Media/categories/") && c.ImageUrl.EndsWith(".svg"))
            .OrderBy(c => c.DisplayOrder)
            .ToListAsync();
        foreach (var cat in sampleCategories)
        {
            var fileName = Path.GetFileName(cat.ImageUrl!);
            EnsureSvgIfMissing(storageRoot, "categories", fileName, () => CreateCategoryArtSvg(cat.Name, cat.DisplayOrder));
        }

        var sampleApps = await db.Applications
            .Include(a => a.Category)
            .Include(a => a.Screenshots)
            .Include(a => a.Files)
            .Where(a => a.IsSampleData)
            .OrderBy(a => a.Id)
            .ToListAsync();

        for (var i = 0; i < sampleApps.Count; i++)
        {
            var app = sampleApps[i];
            var code = string.Concat(app.Name.Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(w => char.ToUpperInvariant(w[0])));
            if (string.IsNullOrEmpty(code)) code = "SB";

            if (!string.IsNullOrWhiteSpace(app.LogoUrl) &&
                app.LogoUrl.StartsWith("/storage/Media/logos/", StringComparison.OrdinalIgnoreCase) &&
                app.LogoUrl.EndsWith(".svg", StringComparison.OrdinalIgnoreCase))
            {
                var logoFile = Path.GetFileName(app.LogoUrl);
                var idx = i;
                EnsureSvgIfMissing(storageRoot, "logos", logoFile, () => CreateAppLogoSvg(code, app.Name, idx));
            }

            if (!string.IsNullOrWhiteSpace(app.BannerUrl) &&
                app.BannerUrl.StartsWith("/storage/Media/banners/", StringComparison.OrdinalIgnoreCase) &&
                app.BannerUrl.EndsWith(".svg", StringComparison.OrdinalIgnoreCase))
            {
                var bannerFile = Path.GetFileName(app.BannerUrl);
                var catName = app.Category?.Name ?? "Utilities";
                EnsureSvgIfMissing(storageRoot, "banners", bannerFile, () => CreateAppBannerSvg(app.Name, catName, app.CurrentVersion));
            }

            var variant = 0;
            foreach (var shot in app.Screenshots.OrderBy(s => s.DisplayOrder).ThenBy(s => s.Id))
            {
                variant++;
                if (shot.ImageUrl.StartsWith("/storage/Media/screenshots/", StringComparison.OrdinalIgnoreCase) &&
                    shot.ImageUrl.EndsWith(".svg", StringComparison.OrdinalIgnoreCase))
                {
                    var shotFile = Path.GetFileName(shot.ImageUrl);
                    var v = variant;
                    var viewTitle = v == 1 ? "Workspace Canvas" : "Inspector & Telemetry";
                    EnsureSvgIfMissing(storageRoot, "screenshots", shotFile, () => CreateScreenshotSvg(app.Name, viewTitle, app.CurrentVersion, v));
                }
            }

            foreach (var file in app.Files)
            {
                if (file.RelativePath.StartsWith("Applications/", StringComparison.OrdinalIgnoreCase) &&
                    file.RelativePath.EndsWith(".zip", StringComparison.OrdinalIgnoreCase))
                {
                    var safeRelative = file.RelativePath.Replace('/', Path.DirectorySeparatorChar);
                    var fullPath = Path.Combine(storageRoot, safeRelative);
                    if (!File.Exists(fullPath))
                    {
                        var dir = Path.GetDirectoryName(fullPath);
                        if (!string.IsNullOrWhiteSpace(dir))
                            Directory.CreateDirectory(dir);
                        WriteSampleZipArchive(fullPath, app.Slug, app.Name, app.CurrentVersion);
                    }
                }
            }
        }
    }

    private static async Task EnsureSecuritySeedAsync(AppStoreDbContext db)
    {
        var securityDefaults = new Dictionary<string, (string Val, string Desc)>
        {
            ["Security.BotDetectorEnabled"] = ("true", "Enable automated bot and suspicious traffic detection"),
            ["Security.AutoBlockOnCritical"] = ("true", "Automatically block external IPs on critical threats"),
            ["Security.ChallengeEnabled"] = ("true", "Issue human verification challenges on rate/timing anomalies"),
            ["Security.FailedLoginThreshold"] = ("5", "Maximum failed logins in 2 minutes before challenge"),
            ["Security.MaxRequestsPerMinute"] = ("120", "Maximum API requests per minute per IP")
        };

        var existingKeys = await db.PlatformSettings
            .Where(s => securityDefaults.Keys.Contains(s.SettingKey))
            .Select(s => s.SettingKey)
            .ToListAsync();

        var addedSettings = false;
        foreach (var kv in securityDefaults)
        {
            if (!existingKeys.Contains(kv.Key))
            {
                await db.PlatformSettings.AddAsync(new PlatformSetting
                {
                    SettingKey = kv.Key,
                    SettingValue = kv.Value.Val,
                    Category = "Security",
                    Description = kv.Value.Desc
                });
                addedSettings = true;
            }
        }
        if (addedSettings)
            await db.SaveChangesAsync();

        if (await db.SecurityEvents.AnyAsync())
            return;

        var now = DateTime.UtcNow;
        await db.SecurityEvents.AddRangeAsync(
            new SecurityEvent
            {
                EventType = "ExploitProbe",
                Severity = "Critical",
                RiskScore = 94,
                ActionTaken = "Blocked",
                IpAddress = "185.220.101.47",
                Location = "Approximate Region via IP",
                UserAgent = "python-requests/2.31.0",
                RequestMethod = "GET",
                RequestPath = "/.env",
                SignalsJson = JsonSerializer.Serialize(new[] { "Scanner probe path matched (/.env)", "Automated HTTP client (python-requests)" }),
                Details = "Blocked environment file probe against root path.",
                Status = "Resolved",
                DetectedAt = now.AddDays(-2),
                ResolvedAt = now.AddDays(-2).AddHours(1),
                IsSampleData = true
            },
            new SecurityEvent
            {
                EventType = "BruteForceLogin",
                Severity = "High",
                RiskScore = 84,
                ActionTaken = "RateLimited",
                IpAddress = "91.132.147.88",
                Location = "Approximate Region via IP",
                UserAgent = "Mozilla/5.0 (compatible; AuthSpray/1.2)",
                RequestMethod = "POST",
                RequestPath = "/api/auth/login",
                TargetEmail = "alex.mercer@solidbuilds.io",
                SignalsJson = JsonSerializer.Serialize(new[] { "7 failed auth attempts within 2 minutes (threshold: 5)" }),
                Details = "Repeated credential attempts rate-limited on user login endpoint.",
                Status = "Open",
                DetectedAt = now.AddHours(-16),
                IsSampleData = true
            },
            new SecurityEvent
            {
                EventType = "HoneypotTriggered",
                Severity = "Critical",
                RiskScore = 95,
                ActionTaken = "Blocked",
                IpAddress = "45.95.147.204",
                Location = "Approximate Region via IP",
                UserAgent = "HeadlessChrome/122.0.0.0",
                RequestMethod = "POST",
                RequestPath = "/api/support",
                TargetEmail = "spammer@botnet.example",
                SignalsJson = JsonSerializer.Serialize(new[] { "Hidden honeypot field populated automatically", "Captured payload: \"https://promo-links.example\"" }),
                Details = "Automated form-filling script tripped hidden field trap on support form.",
                Status = "Resolved",
                DetectedAt = now.AddDays(-1),
                ResolvedAt = now.AddHours(-20),
                IsSampleData = true
            },
            new SecurityEvent
            {
                EventType = "RateLimitExceeded",
                Severity = "High",
                RiskScore = 76,
                ActionTaken = "Challenged",
                IpAddress = "178.128.44.19",
                Location = "Approximate Region via IP",
                UserAgent = "Go-http-client/2.0",
                RequestMethod = "GET",
                RequestPath = "/api/applications",
                SignalsJson = JsonSerializer.Serialize(new[] { "Global request burst: 138/120 rpm" }),
                Details = "High request velocity triggered automated verification challenge.",
                Status = "Open",
                DetectedAt = now.AddHours(-5),
                IsSampleData = true
            }
        );

        await db.BlockedIpRules.AddAsync(new BlockedIpRule
        {
            IpAddress = "185.220.101.47",
            Reason = "Repeated /.env and wp-login vulnerability scanning",
            Severity = "Critical",
            BlockedAt = now.AddDays(-2),
            ExpiresAt = now.AddDays(28),
            IsActive = true,
            HitCount = 14,
            LastHitAt = now.AddHours(-3)
        });

        await db.SaveChangesAsync();
    }

    private static async Task<bool> PostgresTableExistsAsync(AppStoreDbContext db, string tableName)
    {
        var conn = db.Database.GetDbConnection();
        var shouldClose = conn.State != System.Data.ConnectionState.Open;
        if (shouldClose) await conn.OpenAsync();
        try
        {
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = @t)";
            var param = cmd.CreateParameter();
            param.ParameterName = "@t";
            param.Value = tableName;
            cmd.Parameters.Add(param);
            var scalar = await cmd.ExecuteScalarAsync();
            return scalar is bool b && b;
        }
        finally
        {
            if (shouldClose) await conn.CloseAsync();
        }
    }

    private static async Task EnsureStoredAssetsTableAsync(AppStoreDbContext db)
    {
        if (!db.Database.IsRelational()) return;

        try
        {
            if (db.Database.IsSqlite())
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE IF NOT EXISTS "StoredAssets" (
                        "Id" INTEGER NOT NULL CONSTRAINT "PK_StoredAssets" PRIMARY KEY AUTOINCREMENT,
                        "StoragePath" TEXT NOT NULL,
                        "ContentType" TEXT NOT NULL,
                        "SizeBytes" INTEGER NOT NULL,
                        "Data" BLOB NOT NULL,
                        "CreatedAt" TEXT NOT NULL,
                        "UpdatedAt" TEXT NULL,
                        "IsActive" INTEGER NOT NULL
                    );
                    CREATE UNIQUE INDEX IF NOT EXISTS "IX_StoredAssets_StoragePath" ON "StoredAssets" ("StoragePath");
                    """);
            }
            else if (db.Database.IsNpgsql())
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE IF NOT EXISTS "StoredAssets" (
                        "Id" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                        "StoragePath" character varying(500) NOT NULL,
                        "ContentType" character varying(150) NOT NULL,
                        "SizeBytes" bigint NOT NULL,
                        "Data" bytea NOT NULL,
                        "CreatedAt" timestamp with time zone NOT NULL,
                        "UpdatedAt" timestamp with time zone NULL,
                        "IsActive" boolean NOT NULL
                    );
                    CREATE UNIQUE INDEX IF NOT EXISTS "IX_StoredAssets_StoragePath" ON "StoredAssets" ("StoragePath");
                    """);
            }
        }
        catch
        {
            // EnsureCreatedAsync already handles fresh schemas cleanly
        }
    }

    private static async Task EnsureTelegramSourceFilesTableAsync(AppStoreDbContext db)
    {
        if (!db.Database.IsRelational()) return;

        try
        {
            if (db.Database.IsSqlite())
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE IF NOT EXISTS "TelegramSourceFiles" (
                        "Id" INTEGER NOT NULL CONSTRAINT "PK_TelegramSourceFiles" PRIMARY KEY AUTOINCREMENT,
                        "TelegramChatId" INTEGER NOT NULL,
                        "TelegramMessageId" INTEGER NOT NULL,
                        "TelegramFileId" TEXT NOT NULL,
                        "TelegramFileUniqueId" TEXT NOT NULL,
                        "FileName" TEXT NOT NULL,
                        "MimeType" TEXT NULL,
                        "FileSizeBytes" INTEGER NOT NULL,
                        "Caption" TEXT NULL,
                        "UploadedBy" TEXT NULL,
                        "ApplicationId" INTEGER NULL CONSTRAINT "FK_TelegramSourceFiles_Applications_ApplicationId" REFERENCES "Applications" ("Id") ON DELETE SET NULL,
                        "EncryptedToken" TEXT NOT NULL,
                        "BotDeepLink" TEXT NOT NULL,
                        "ThumbnailFileId" TEXT NULL,
                        "IconUrl" TEXT NULL,
                        "DownloadCount" INTEGER NOT NULL,
                        "LastDownloadedAt" TEXT NULL,
                        "CreatedAt" TEXT NOT NULL,
                        "UpdatedAt" TEXT NULL,
                        "IsActive" INTEGER NOT NULL
                    );
                    CREATE UNIQUE INDEX IF NOT EXISTS "IX_TelegramSourceFiles_EncryptedToken" ON "TelegramSourceFiles" ("EncryptedToken");
                    CREATE INDEX IF NOT EXISTS "IX_TelegramSourceFiles_TelegramFileUniqueId" ON "TelegramSourceFiles" ("TelegramFileUniqueId");
                    CREATE INDEX IF NOT EXISTS "IX_TelegramSourceFiles_TelegramChatId_TelegramMessageId" ON "TelegramSourceFiles" ("TelegramChatId", "TelegramMessageId");
                    CREATE INDEX IF NOT EXISTS "IX_TelegramSourceFiles_ApplicationId" ON "TelegramSourceFiles" ("ApplicationId");
                    """);
                try { await db.Database.ExecuteSqlRawAsync("""ALTER TABLE "TelegramSourceFiles" ADD COLUMN "ThumbnailFileId" TEXT NULL;"""); } catch { }
                try { await db.Database.ExecuteSqlRawAsync("""ALTER TABLE "TelegramSourceFiles" ADD COLUMN "IconUrl" TEXT NULL;"""); } catch { }
            }
            else if (db.Database.IsNpgsql())
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE IF NOT EXISTS "TelegramSourceFiles" (
                        "Id" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                        "TelegramChatId" bigint NOT NULL,
                        "TelegramMessageId" integer NOT NULL,
                        "TelegramFileId" character varying(500) NOT NULL,
                        "TelegramFileUniqueId" character varying(200) NOT NULL,
                        "FileName" character varying(300) NOT NULL,
                        "MimeType" character varying(150) NULL,
                        "FileSizeBytes" bigint NOT NULL,
                        "Caption" character varying(1000) NULL,
                        "UploadedBy" character varying(160) NULL,
                        "ApplicationId" integer NULL REFERENCES "Applications" ("Id") ON DELETE SET NULL,
                        "EncryptedToken" character varying(128) NOT NULL,
                        "BotDeepLink" character varying(500) NOT NULL,
                        "ThumbnailFileId" character varying(500) NULL,
                        "IconUrl" character varying(500) NULL,
                        "DownloadCount" bigint NOT NULL,
                        "LastDownloadedAt" timestamp with time zone NULL,
                        "CreatedAt" timestamp with time zone NOT NULL,
                        "UpdatedAt" timestamp with time zone NULL,
                        "IsActive" boolean NOT NULL
                    );
                    ALTER TABLE "TelegramSourceFiles" ADD COLUMN IF NOT EXISTS "ThumbnailFileId" character varying(500) NULL;
                    ALTER TABLE "TelegramSourceFiles" ADD COLUMN IF NOT EXISTS "IconUrl" character varying(500) NULL;
                    CREATE UNIQUE INDEX IF NOT EXISTS "IX_TelegramSourceFiles_EncryptedToken" ON "TelegramSourceFiles" ("EncryptedToken");
                    CREATE INDEX IF NOT EXISTS "IX_TelegramSourceFiles_TelegramFileUniqueId" ON "TelegramSourceFiles" ("TelegramFileUniqueId");
                    CREATE INDEX IF NOT EXISTS "IX_TelegramSourceFiles_TelegramChatId_TelegramMessageId" ON "TelegramSourceFiles" ("TelegramChatId", "TelegramMessageId");
                    CREATE INDEX IF NOT EXISTS "IX_TelegramSourceFiles_ApplicationId" ON "TelegramSourceFiles" ("ApplicationId");
                    """);
            }
            else
            {
                await db.Database.ExecuteSqlRawAsync("""
                    IF OBJECT_ID('dbo.TelegramSourceFiles', 'U') IS NULL
                    BEGIN
                        CREATE TABLE TelegramSourceFiles (
                            Id int IDENTITY(1,1) NOT NULL PRIMARY KEY,
                            TelegramChatId bigint NOT NULL,
                            TelegramMessageId int NOT NULL,
                            TelegramFileId nvarchar(500) NOT NULL,
                            TelegramFileUniqueId nvarchar(200) NOT NULL,
                            FileName nvarchar(300) NOT NULL,
                            MimeType nvarchar(150) NULL,
                            FileSizeBytes bigint NOT NULL,
                            Caption nvarchar(1000) NULL,
                            UploadedBy nvarchar(160) NULL,
                            ApplicationId int NULL FOREIGN KEY REFERENCES Applications(Id) ON DELETE SET NULL,
                            EncryptedToken nvarchar(128) NOT NULL,
                            BotDeepLink nvarchar(500) NOT NULL,
                            ThumbnailFileId nvarchar(500) NULL,
                            IconUrl nvarchar(500) NULL,
                            DownloadCount bigint NOT NULL,
                            LastDownloadedAt datetime2 NULL,
                            CreatedAt datetime2 NOT NULL,
                            UpdatedAt datetime2 NULL,
                            IsActive bit NOT NULL
                        );
                        CREATE UNIQUE INDEX IX_TelegramSourceFiles_EncryptedToken ON TelegramSourceFiles (EncryptedToken);
                    END
                    IF COL_LENGTH('TelegramSourceFiles', 'ThumbnailFileId') IS NULL ALTER TABLE TelegramSourceFiles ADD ThumbnailFileId nvarchar(500) NULL;
                    IF COL_LENGTH('TelegramSourceFiles', 'IconUrl') IS NULL ALTER TABLE TelegramSourceFiles ADD IconUrl nvarchar(500) NULL;
                    """);
            }
        }
        catch
        {
            // EnsureCreatedAsync already handles fresh schemas cleanly
        }
    }

    private static async Task EnsureApplicationModColumnsAsync(AppStoreDbContext db)
    {
        if (!db.Database.IsRelational()) return;

        try
        {
            if (db.Database.IsSqlite())
            {
                try { await db.Database.ExecuteSqlRawAsync("""ALTER TABLE "Applications" ADD COLUMN "ModTag" TEXT NULL;"""); } catch { }
                try { await db.Database.ExecuteSqlRawAsync("""ALTER TABLE "Applications" ADD COLUMN "ModDescription" TEXT NULL;"""); } catch { }
            }
            else if (db.Database.IsNpgsql())
            {
                await db.Database.ExecuteSqlRawAsync("""
                    ALTER TABLE "Applications" ADD COLUMN IF NOT EXISTS "ModTag" character varying(80) NULL;
                    ALTER TABLE "Applications" ADD COLUMN IF NOT EXISTS "ModDescription" character varying(2000) NULL;
                    """);
            }
            else
            {
                await db.Database.ExecuteSqlRawAsync("""
                    IF COL_LENGTH('Applications', 'ModTag') IS NULL ALTER TABLE Applications ADD ModTag nvarchar(80) NULL;
                    IF COL_LENGTH('Applications', 'ModDescription') IS NULL ALTER TABLE Applications ADD ModDescription nvarchar(2000) NULL;
                    """);
            }
        }
        catch
        {
            // EnsureCreatedAsync already includes new columns on fresh schemas
        }
    }

    private static async Task EnsurePostgresPublicSchemaHardenedAsync(AppStoreDbContext db)
    {
        if (!db.Database.IsNpgsql()) return;

        try
        {
            await db.Database.ExecuteSqlRawAsync("""
                DO $$
                DECLARE
                    r RECORD;
                    has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
                    has_auth boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
                BEGIN
                    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
                    LOOP
                        IF has_anon THEN
                            EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', r.tablename);
                        END IF;
                        IF has_auth THEN
                            EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', r.tablename);
                        END IF;
                        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
                    END LOOP;
                END $$;
                """);
        }
        catch
        {
            // Ignore cleanly if current role lacks ALTER privileges on pre-existing tables
        }
    }

    private static async Task EnsureTelegramSeedAsync(
        AppStoreDbContext db,
        string? defaultEdgeWebhookUrl = null,
        string? edgeCacheSecretSha256 = null)
    {
        if (db.Database.IsNpgsql())
        {
            try
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE IF NOT EXISTS public."EdgeHttpCache" (
                        "CacheKey" character varying(500) PRIMARY KEY,
                        "StatusCode" integer NOT NULL,
                        "ContentType" character varying(150) NOT NULL,
                        "BodyText" text NOT NULL,
                        "UpdatedAt" timestamp with time zone NOT NULL DEFAULT now()
                    );
                    ALTER TABLE public."EdgeHttpCache" ENABLE ROW LEVEL SECURITY;

                    CREATE OR REPLACE FUNCTION public.edge_assert_auth(p_auth text)
                    RETURNS void
                    LANGUAGE plpgsql
                    SECURITY DEFINER
                    SET search_path = public, pg_catalog, pg_temp
                    AS $edge_fn$
                    DECLARE
                        v_expected text;
                        v_provided text;
                    BEGIN
                        SELECT "SettingValue" INTO v_expected
                        FROM public."PlatformSettings"
                        WHERE "SettingKey" = 'EdgeCache.SecretSha256'
                        LIMIT 1;

                        v_provided := encode(sha256(convert_to(COALESCE(p_auth, ''), 'UTF8')), 'hex');
                        IF v_expected IS NULL OR v_expected = '' OR v_provided IS DISTINCT FROM v_expected THEN
                            RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
                        END IF;
                    END;
                    $edge_fn$;

                    CREATE OR REPLACE FUNCTION public.edge_cache_get(p_auth text, p_key text)
                    RETURNS jsonb
                    LANGUAGE plpgsql
                    SECURITY DEFINER
                    SET search_path = public, pg_catalog, pg_temp
                    AS $edge_fn$
                    DECLARE
                        v_row record;
                    BEGIN
                        PERFORM public.edge_assert_auth(p_auth);

                        SELECT "CacheKey", "StatusCode", "ContentType", "BodyText", "UpdatedAt"
                        INTO v_row
                        FROM public."EdgeHttpCache"
                        WHERE "CacheKey" = LEFT(COALESCE(p_key, ''), 500)
                        LIMIT 1;

                        IF v_row."CacheKey" IS NULL THEN
                            RETURN jsonb_build_object('found', false);
                        END IF;

                        RETURN jsonb_build_object(
                            'found', true,
                            'statusCode', v_row."StatusCode",
                            'contentType', v_row."ContentType",
                            'bodyText', v_row."BodyText",
                            'updatedAt', v_row."UpdatedAt"
                        );
                    END;
                    $edge_fn$;

                    CREATE OR REPLACE FUNCTION public.edge_cache_set(p_auth text, p_key text, p_status integer, p_content_type text, p_body text)
                    RETURNS void
                    LANGUAGE plpgsql
                    SECURITY DEFINER
                    SET search_path = public, pg_catalog, pg_temp
                    AS $edge_fn$
                    BEGIN
                        PERFORM public.edge_assert_auth(p_auth);

                        INSERT INTO public."EdgeHttpCache" ("CacheKey", "StatusCode", "ContentType", "BodyText", "UpdatedAt")
                        VALUES (LEFT(p_key, 500), p_status, LEFT(COALESCE(p_content_type, 'application/json'), 150), p_body, now())
                        ON CONFLICT ("CacheKey") DO UPDATE SET
                            "StatusCode" = EXCLUDED."StatusCode",
                            "ContentType" = EXCLUDED."ContentType",
                            "BodyText" = EXCLUDED."BodyText",
                            "UpdatedAt" = now();
                    END;
                    $edge_fn$;

                    CREATE OR REPLACE FUNCTION public.edge_cache_invalidate_prefix(p_auth text, p_prefix text)
                    RETURNS void
                    LANGUAGE plpgsql
                    SECURITY DEFINER
                    SET search_path = public, pg_catalog, pg_temp
                    AS $edge_fn$
                    BEGIN
                        PERFORM public.edge_assert_auth(p_auth);
                        DELETE FROM public."EdgeHttpCache" WHERE "CacheKey" LIKE COALESCE(p_prefix, '') || '%';
                    END;
                    $edge_fn$;

                    CREATE OR REPLACE FUNCTION public.edge_get_media_asset(p_auth text, p_storage_path text)
                    RETURNS jsonb
                    LANGUAGE plpgsql
                    SECURITY DEFINER
                    SET search_path = public, pg_catalog, pg_temp
                    AS $edge_fn$
                    DECLARE
                        v_clean text := ltrim(replace(COALESCE(p_storage_path, ''), '\', '/'), '/');
                        v_row record;
                    BEGIN
                        PERFORM public.edge_assert_auth(p_auth);

                        IF v_clean NOT LIKE 'Media/%' THEN
                            RETURN jsonb_build_object('found', false);
                        END IF;

                        SELECT "ContentType", encode("Data", 'base64') AS b64
                        INTO v_row
                        FROM public."StoredAssets"
                        WHERE "StoragePath" = v_clean
                        LIMIT 1;

                        IF v_row.b64 IS NULL THEN
                            RETURN jsonb_build_object('found', false);
                        END IF;

                        RETURN jsonb_build_object(
                            'found', true,
                            'contentType', v_row."ContentType",
                            'base64Data', v_row.b64
                        );
                    END;
                    $edge_fn$;

                    DO $$
                    BEGIN
                        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
                            REVOKE ALL ON TABLE public."EdgeHttpCache" FROM anon;
                            GRANT EXECUTE ON FUNCTION public.edge_cache_get(text, text) TO anon;
                            GRANT EXECUTE ON FUNCTION public.edge_cache_set(text, text, integer, text, text) TO anon;
                            GRANT EXECUTE ON FUNCTION public.edge_cache_invalidate_prefix(text, text) TO anon;
                            GRANT EXECUTE ON FUNCTION public.edge_get_media_asset(text, text) TO anon;
                        END IF;
                        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                            REVOKE ALL ON TABLE public."EdgeHttpCache" FROM authenticated;
                        END IF;
                        REVOKE ALL ON FUNCTION public.edge_assert_auth(text) FROM PUBLIC;
                        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
                            GRANT EXECUTE ON FUNCTION public.edge_assert_auth(text) TO postgres;
                            GRANT SELECT, INSERT, UPDATE ON TABLE public."PlatformSettings" TO postgres;
                            GRANT SELECT, INSERT, UPDATE ON TABLE public."TelegramSourceFiles" TO postgres;
                            GRANT SELECT, UPDATE ON TABLE public."Applications" TO postgres;
                            GRANT SELECT, INSERT ON TABLE public."ApplicationDownloads" TO postgres;
                            GRANT SELECT ON TABLE public."StoredAssets" TO postgres;
                            GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."EdgeHttpCache" TO postgres;
                            IF to_regclass('public."PlatformSettings_Id_seq"') IS NOT NULL THEN
                                GRANT USAGE, SELECT ON SEQUENCE public."PlatformSettings_Id_seq" TO postgres;
                            END IF;
                            IF to_regclass('public."TelegramSourceFiles_Id_seq"') IS NOT NULL THEN
                                GRANT USAGE, SELECT ON SEQUENCE public."TelegramSourceFiles_Id_seq" TO postgres;
                            END IF;
                            IF to_regclass('public."ApplicationDownloads_Id_seq"') IS NOT NULL THEN
                                GRANT USAGE, SELECT ON SEQUENCE public."ApplicationDownloads_Id_seq" TO postgres;
                            END IF;
                        END IF;
                    END $$;
                    """);
            }
            catch
            {
                // Ignore cleanly if current database user does not own target tables
            }
        }

        var edgeSeed = string.IsNullOrWhiteSpace(defaultEdgeWebhookUrl) ? string.Empty : defaultEdgeWebhookUrl.Trim();
        var edgeHash = string.IsNullOrWhiteSpace(edgeCacheSecretSha256) ? string.Empty : edgeCacheSecretSha256.Trim();
        var defaults = new Dictionary<string, (string Val, string Desc)>
        {
            ["Telegram.BotToken"] = (string.Empty, "Telegram Bot API token from @BotFather"),
            ["Telegram.BotUsername"] = (string.Empty, "Telegram Bot username without leading @"),
            ["Telegram.SourceGroupId"] = (string.Empty, "Telegram Source Group or Channel Chat ID (-100...)"),
            ["Telegram.NotifyInSourceGroup"] = ("false", "Reply in Source Group with generated encrypted bot link"),
            ["Telegram.WebhookSecret"] = (Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant(), "Secret header token verifying incoming Telegram webhooks"),
            ["Telegram.EncryptionSecret"] = (Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)), "AES-256-GCM key protecting ?start= payload tokens"),
            ["Telegram.LastUpdateOffset"] = ("0", "Last synchronized Telegram getUpdates offset"),
            ["Telegram.WebhookActive"] = ("false", "Whether Telegram webhook is registered with live backend"),
            ["Telegram.EdgeWebhookUrl"] = (edgeSeed, "Optional always-on Cloudflare Worker URL overriding Render webhook"),
            ["EdgeCache.SecretSha256"] = (edgeHash, "SHA-256 hash authorizing Cloudflare Pages edge cache RPCs")
        };

        var existingKeys = await db.PlatformSettings
            .Where(s => defaults.Keys.Contains(s.SettingKey))
            .Select(s => s.SettingKey)
            .ToListAsync();

        var added = false;
        foreach (var kv in defaults)
        {
            if (!existingKeys.Contains(kv.Key))
            {
                await db.PlatformSettings.AddAsync(new PlatformSetting
                {
                    SettingKey = kv.Key,
                    SettingValue = kv.Value.Val,
                    Category = "Telegram",
                    Description = kv.Value.Desc
                });
                added = true;
            }
        }

        if (added)
            await db.SaveChangesAsync();
    }

    private static int CalculateAge(DateTime dob)
    {
        var today = DateTime.UtcNow.Date;
        var age = today.Year - dob.Year;
        if (dob.Date > today.AddYears(-age)) age--;
        return Math.Max(0, age);
    }

    private static long ParseSizeBytes(string sizeText)
    {
        var numStr = new string(sizeText.TakeWhile(c => char.IsDigit(c) || c == '.').ToArray());
        if (decimal.TryParse(numStr, out var mb))
            return (long)(mb * 1024 * 1024);
        return 10 * 1024 * 1024;
    }

    private static string SaveSvgMedia(string storageRoot, string folder, string fileName, string svgContent)
    {
        var dir = Path.Combine(storageRoot, "Media", folder);
        Directory.CreateDirectory(dir);
        var path = Path.Combine(dir, fileName);
        File.WriteAllText(path, svgContent, Encoding.UTF8);
        return $"/storage/Media/{folder}/{fileName}";
    }

    private static void EnsureSvgIfMissing(string storageRoot, string folder, string fileName, Func<string> svgFactory)
    {
        var path = Path.Combine(storageRoot, "Media", folder, fileName);
        if (!File.Exists(path))
            SaveSvgMedia(storageRoot, folder, fileName, svgFactory());
    }

    private static (string RelativePath, string StoredFileName, long SizeBytes, string Sha256Hash) CreateSampleZipPackage(
        string storageRoot, string slug, string appName, string version)
    {
        var fileName = $"{slug}-{version}.zip";
        var relPath = $"Applications/{fileName}";
        var fullPath = Path.Combine(storageRoot, "Applications", fileName);
        WriteSampleZipArchive(fullPath, slug, appName, version);

        var bytes = new FileInfo(fullPath).Length;
        using var readStream = File.OpenRead(fullPath);
        var hash = Convert.ToHexString(SHA256.HashData(readStream)).ToLowerInvariant();
        return (relPath, fileName, bytes, hash);
    }

    private static void WriteSampleZipArchive(string fullPath, string slug, string appName, string version)
    {
        using var fs = new FileStream(fullPath, FileMode.Create, FileAccess.Write);
        using var archive = new ZipArchive(fs, ZipArchiveMode.Create);
        var manifest = archive.CreateEntry("MANIFEST.txt");
        using (var writer = new StreamWriter(manifest.Open()))
        {
            writer.WriteLine($"Application: {appName}");
            writer.WriteLine($"Version: {version}");
            writer.WriteLine($"Package Slug: {slug}");
            writer.WriteLine($"Built At: {DateTime.UtcNow:O}");
            writer.WriteLine("Integrity: Verified SolidBuilds Distribution Archive");
        }
        var readme = archive.CreateEntry("README.md");
        using (var writer = new StreamWriter(readme.Open()))
        {
            writer.WriteLine($"# {appName} ({version})");
            writer.WriteLine("Thank you for downloading from SolidBuilds.");
        }
    }

    private static string CreateMonogramSvg(string initials, string bg, string fg) => $@"<svg xmlns=""http://www.w3.org/2000/svg"" width=""160"" height=""160"" viewBox=""0 0 160 160"">
  <rect width=""160"" height=""160"" rx=""80"" fill=""{bg}""/>
  <circle cx=""80"" cy=""80"" r=""72"" fill=""none"" stroke=""#C5C8C7"" stroke-opacity=""0.35"" stroke-width=""1.5""/>
  <text x=""80"" y=""92"" text-anchor=""middle"" font-family=""Inter, system-ui, sans-serif"" font-size=""48"" font-weight=""500"" letter-spacing=""2"" fill=""{fg}"">{initials}</text>
</svg>";

    private static string CreateAppLogoSvg(string code, string name, int index)
    {
        var shade = index % 2 == 0 ? "#252728" : "#F4F4F1";
        var ink = index % 2 == 0 ? "#F4F4F1" : "#181A1B";
        var ring = index % 2 == 0 ? "#C5C8C7" : "#454849";
        var innerR = 38 + (index % 3) * 6;
        return $@"<svg xmlns=""http://www.w3.org/2000/svg"" width=""240"" height=""240"" viewBox=""0 0 240 240"">
  <defs>
    <linearGradient id=""g{index}"" x1=""0"" y1=""0"" x2=""1"" y2=""1"">
      <stop offset=""0%"" stop-color=""{shade}""/>
      <stop offset=""100%"" stop-color=""{(index % 2 == 0 ? "#181A1B" : "#E8E9E7")}""/>
    </linearGradient>
  </defs>
  <rect width=""240"" height=""240"" rx=""56"" fill=""url(#g{index})""/>
  <rect x=""4"" y=""4"" width=""232"" height=""232"" rx=""52"" fill=""none"" stroke=""#C5C8C7"" stroke-opacity=""0.55"" stroke-width=""1.5""/>
  <circle cx=""120"" cy=""120"" r=""76"" fill=""none"" stroke=""{ring}"" stroke-opacity=""0.3"" stroke-width=""1.25""/>
  <circle cx=""120"" cy=""120"" r=""{innerR}"" fill=""none"" stroke=""{ring}"" stroke-opacity=""0.55"" stroke-width=""1.5""/>
  <text x=""120"" y=""132"" text-anchor=""middle"" font-family=""Inter, system-ui, sans-serif"" font-size=""46"" font-weight=""600"" letter-spacing=""3"" fill=""{ink}"">{code}</text>
</svg>";
    }

    private static string CreateAppBannerSvg(string name, string category, string version) => $@"<svg xmlns=""http://www.w3.org/2000/svg"" width=""1200"" height=""480"" viewBox=""0 0 1200 480"">
  <defs>
    <linearGradient id=""bg"" x1=""0"" y1=""0"" x2=""1"" y2=""1"">
      <stop offset=""0%"" stop-color=""#F4F4F1""/>
      <stop offset=""55%"" stop-color=""#E8E9E7""/>
      <stop offset=""100%"" stop-color=""#D9DADB""/>
    </linearGradient>
  </defs>
  <rect width=""1200"" height=""480"" fill=""url(#bg)""/>
  <circle cx=""920"" cy=""240"" r=""290"" fill=""none"" stroke=""#C5C8C7"" stroke-width=""1.5""/>
  <circle cx=""920"" cy=""240"" r=""210"" fill=""none"" stroke=""#A8AAA7"" stroke-opacity=""0.45"" stroke-width=""1""/>
  <circle cx=""920"" cy=""240"" r=""130"" fill=""none"" stroke=""#454849"" stroke-opacity=""0.25"" stroke-width=""1""/>
  <text x=""88"" y=""168"" font-family=""Inter, system-ui, sans-serif"" font-size=""15"" letter-spacing=""4"" fill=""#454849"">{category.ToUpperInvariant()} · RELEASE {version}</text>
  <text x=""88"" y=""244"" font-family=""Inter, system-ui, sans-serif"" font-size=""56"" font-weight=""600"" letter-spacing=""-1"" fill=""#181A1B"">{System.Security.SecurityElement.Escape(name)}</text>
  <text x=""88"" y=""296"" font-family=""Inter, system-ui, sans-serif"" font-size=""20"" fill=""#454849"">Verified Release · SolidBuilds Marketplace</text>
</svg>";

    private static string CreateCategoryArtSvg(string name, int order) => $@"<svg xmlns=""http://www.w3.org/2000/svg"" width=""480"" height=""320"" viewBox=""0 0 480 320"">
  <rect width=""480"" height=""320"" fill=""#E8E9E7""/>
  <circle cx=""360"" cy=""160"" r=""120"" fill=""none"" stroke=""#C5C8C7"" stroke-width=""1.5""/>
  <circle cx=""360"" cy=""160"" r=""78"" fill=""none"" stroke=""#A8AAA7"" stroke-width=""1""/>
  <text x=""38"" y=""74"" font-family=""monospace"" font-size=""22"" fill=""#454849"">{order:D2}</text>
  <text x=""38"" y=""268"" font-family=""Inter, system-ui, sans-serif"" font-size=""26"" font-weight=""600"" fill=""#252728"">{System.Security.SecurityElement.Escape(name)}</text>
</svg>";

    private static string CreateScreenshotSvg(string name, string viewTitle, string version, int variant) => $@"<svg xmlns=""http://www.w3.org/2000/svg"" width=""1280"" height=""800"" viewBox=""0 0 1280 800"">
  <rect width=""1280"" height=""800"" fill=""#E8E9E7""/>
  <rect x=""56"" y=""48"" width=""1168"" height=""704"" rx=""24"" fill=""#F4F4F1"" stroke=""#C5C8C7"" stroke-width=""1.5""/>
  <rect x=""56"" y=""48"" width=""240"" height=""704"" rx=""24"" fill=""#E8E9E7""/>
  <circle cx=""96"" cy=""88"" r=""6"" fill=""#A8AAA7""/>
  <circle cx=""118"" cy=""88"" r=""6"" fill=""#C5C8C7""/>
  <circle cx=""140"" cy=""88"" r=""6"" fill=""#D9DADB""/>
  <rect x=""88"" y=""140"" width=""176"" height=""34"" rx=""10"" fill=""#252728""/>
  <rect x=""88"" y=""188"" width=""150"" height=""26"" rx=""8"" fill=""#D9DADB""/>
  <rect x=""88"" y=""226"" width=""162"" height=""26"" rx=""8"" fill=""#D9DADB""/>
  <rect x=""88"" y=""264"" width=""136"" height=""26"" rx=""8"" fill=""#D9DADB""/>
  <text x=""344"" y=""116"" font-family=""Inter, system-ui, sans-serif"" font-size=""14"" letter-spacing=""3"" fill=""#454849"">{System.Security.SecurityElement.Escape(name.ToUpperInvariant())} · v{version}</text>
  <text x=""344"" y=""164"" font-family=""Inter, system-ui, sans-serif"" font-size=""34"" font-weight=""600"" fill=""#181A1B"">{System.Security.SecurityElement.Escape(viewTitle)}</text>
  <rect x=""344"" y=""210"" width=""820"" height=""220"" rx=""18"" fill=""#FFFFFF"" stroke=""#D9DADB"" stroke-width=""1.5""/>
  <circle cx=""{(variant == 1 ? 540 : 960)}"" cy=""320"" r=""72"" fill=""none"" stroke=""#C5C8C7"" stroke-width=""2""/>
  <circle cx=""{(variant == 1 ? 540 : 960)}"" cy=""320"" r=""44"" fill=""none"" stroke=""#454849"" stroke-width=""1.5""/>
  <rect x=""344"" y=""456"" width=""396"" height=""240"" rx=""18"" fill=""#FFFFFF"" stroke=""#D9DADB"" stroke-width=""1.5""/>
  <rect x=""768"" y=""456"" width=""396"" height=""240"" rx=""18"" fill=""#252728""/>
  <text x=""804"" y=""520"" font-family=""monospace"" font-size=""18"" fill=""#D9DADB"">0{variant} // PRECISION TELEMETRY</text>
  <text x=""804"" y=""564"" font-family=""Inter, system-ui, sans-serif"" font-size=""28"" font-weight=""500"" fill=""#F4F4F1"">99.98% Deterministic</text>
</svg>";

    private record AppSeed(
        string Name, string Slug, string CategoryName, string Version, string SizeText,
        string ShortDescription, string FullDescription, string Platforms, string Requirements,
        string Developer, string Website, string PrivacyUrl, string Status,
        bool IsFeatured, bool IsTrending, bool IsRecommended, long Downloads, decimal AvgRating,
        int ReviewCount, string PublishMethod, string? ExternalUrl, int DaysAgo);
}
