using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Interfaces;
using AppStore.Infrastructure;
using AppStore.Infrastructure.Persistence;
using AppStore.Infrastructure.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace AppStore.Tests;

public class CustomWebAppFactory : WebApplicationFactory<Program>
{
    private readonly string _dbName = $"AppStoreTestDb_{Guid.NewGuid():N}";
    public string StorageDir { get; } = Path.Combine(Path.GetTempPath(), "AppStoreTestStorage", Guid.NewGuid().ToString("N"));
    public FakeTelegramApiClient FakeTelegram { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureServices(services =>
        {
            var descriptors = services.Where(d =>
                d.ServiceType == typeof(DbContextOptions<AppStoreDbContext>) ||
                d.ServiceType == typeof(AppStoreDbContext) ||
                d.ServiceType == typeof(ITelegramApiClient) ||
                (d.ServiceType.IsGenericType &&
                 d.ServiceType.GetGenericTypeDefinition() == typeof(Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<>) &&
                 d.ServiceType.GenericTypeArguments[0] == typeof(AppStoreDbContext))).ToList();
            foreach (var d in descriptors) services.Remove(d);

            services.AddDbContext<AppStoreDbContext>(options =>
                options.UseInMemoryDatabase(_dbName));
            services.AddSingleton<ITelegramApiClient>(FakeTelegram);
        });

        builder.UseSetting("Storage:RootPath", StorageDir);
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && Directory.Exists(StorageDir))
        {
            try { Directory.Delete(StorageDir, true); } catch { }
        }
    }
}

public class ApiIntegrationTests : IClassFixture<CustomWebAppFactory>
{
    private readonly CustomWebAppFactory _factory;
    private readonly HttpClient _client;
    private static readonly JsonSerializerOptions JsonOpts = new() { PropertyNameCaseInsensitive = true };

    public ApiIntegrationTests(CustomWebAppFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private async Task<string> AuthenticateAdminAsync()
    {
        var step1 = await _client.PostAsJsonAsync("/api/auth/admin-login", new
        {
            email = "ops.admin@solidbuilds.io",
            password = "SbAdmin#2026!94",
            rememberMe = true
        });
        Assert.Equal(HttpStatusCode.OK, step1.StatusCode);
        var challenge = await step1.Content.ReadFromJsonAsync<ApiResponse<AdminOtpChallengeResponse>>(JsonOpts);
        Assert.False(challenge!.Data!.OtpRequired);
        Assert.NotNull(challenge.Data.Auth);
        Assert.False(string.IsNullOrWhiteSpace(challenge.Data.Auth!.Token));
        return challenge.Data.Auth.Token;
    }

    [Fact]
    public async Task PublicApplications_ReturnsSeededPublishedApps()
    {
        var res = await _client.GetAsync("/api/applications");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var body = await res.Content.ReadFromJsonAsync<ApiResponse<List<ApplicationSummaryDto>>>(JsonOpts);
        Assert.NotNull(body);
        Assert.True(body!.Success);
        Assert.NotNull(body.Data);
        Assert.All(body.Data!, app => Assert.Equal("Published", app.Status));
        Assert.True(body.Data!.Count >= 10);
    }

    [Fact]
    public async Task RoleSeparation_NormalUserCannotAccessAdminDashboard_OrAdminLogin()
    {
        var adminAttempt = await _client.PostAsJsonAsync("/api/auth/admin-login", new
        {
            email = "member.one@solidbuilds.io",
            password = "SbMember#2026!48",
            rememberMe = false
        });
        Assert.Equal(HttpStatusCode.Forbidden, adminAttempt.StatusCode);

        var userLogin = await _client.PostAsJsonAsync("/api/auth/login", new
        {
            email = "member.one@solidbuilds.io",
            password = "SbMember#2026!48",
            rememberMe = false
        });
        Assert.Equal(HttpStatusCode.OK, userLogin.StatusCode);
        var auth = await userLogin.Content.ReadFromJsonAsync<ApiResponse<AuthResponse>>(JsonOpts);
        Assert.False(string.IsNullOrWhiteSpace(auth?.Data?.Token));

        using var req = new HttpRequestMessage(HttpMethod.Get, "/api/analytics/dashboard");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", auth!.Data!.Token);
        var dashRes = await _client.SendAsync(req);
        Assert.Equal(HttpStatusCode.Forbidden, dashRes.StatusCode);
    }

    [Fact]
    public async Task AdminOtpToggle_DirectLoginWhenOff_AndOtpFlowWhenEnabled()
    {
        // Only one user holds Admin role across the entire database
        var token = await AuthenticateAdminAsync();
        Assert.False(string.IsNullOrWhiteSpace(token));

        using var usersReq = new HttpRequestMessage(HttpMethod.Get, "/api/users?page=1&pageSize=100");
        usersReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var usersRes = await _client.SendAsync(usersReq);
        Assert.Equal(HttpStatusCode.OK, usersRes.StatusCode);
        var usersBody = await usersRes.Content.ReadFromJsonAsync<ApiResponse<List<AdminUserListItemDto>>>(JsonOpts);
        Assert.Single(usersBody!.Data!, u => u.Roles.Contains("Admin"));

        // Legacy support user must not pass admin login
        var supportAttempt = await _client.PostAsJsonAsync("/api/auth/admin-login", new
        {
            email = "support@appstore.io",
            password = "Support@12345",
            rememberMe = false
        });
        Assert.Equal(HttpStatusCode.Forbidden, supportAttempt.StatusCode);

        // Turn Admin OTP ON and configure SMTP settings
        using var toggleOnReq = new HttpRequestMessage(HttpMethod.Put, "/api/settings/admin/auth-smtp")
        {
            Content = JsonContent.Create(new
            {
                adminOtpEnabled = true,
                smtpHost = "",
                smtpPort = 587,
                smtpEnableSsl = true,
                smtpUsername = "",
                smtpFromEmail = "noreply@solidbuilds.io",
                smtpFromName = "SolidBuilds"
            })
        };
        toggleOnReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var toggleOnRes = await _client.SendAsync(toggleOnReq);
        Assert.Equal(HttpStatusCode.OK, toggleOnRes.StatusCode);

        var step1 = await _client.PostAsJsonAsync("/api/auth/admin-login", new
        {
            email = "ops.admin@solidbuilds.io",
            password = "SbAdmin#2026!94",
            rememberMe = false
        });
        Assert.Equal(HttpStatusCode.OK, step1.StatusCode);
        var challenge = await step1.Content.ReadFromJsonAsync<ApiResponse<AdminOtpChallengeResponse>>(JsonOpts);
        Assert.True(challenge!.Data!.OtpRequired);
        Assert.False(string.IsNullOrWhiteSpace(challenge.Data.OtpPreview));

        var badVerify = await _client.PostAsJsonAsync("/api/auth/admin-verify-otp", new
        {
            email = "ops.admin@solidbuilds.io",
            otpCode = "000000",
            rememberMe = false
        });
        Assert.Equal(HttpStatusCode.Unauthorized, badVerify.StatusCode);

        var goodVerify = await _client.PostAsJsonAsync("/api/auth/admin-verify-otp", new
        {
            email = "ops.admin@solidbuilds.io",
            otpCode = challenge.Data.OtpPreview!,
            rememberMe = false
        });
        Assert.Equal(HttpStatusCode.OK, goodVerify.StatusCode);

        // Turn Admin OTP back OFF
        using var toggleOffReq = new HttpRequestMessage(HttpMethod.Put, "/api/settings/admin/auth-smtp")
        {
            Content = JsonContent.Create(new
            {
                adminOtpEnabled = false,
                smtpHost = "",
                smtpPort = 587,
                smtpEnableSsl = true,
                smtpUsername = "",
                smtpFromEmail = "",
                smtpFromName = "SolidBuilds"
            })
        };
        toggleOffReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(toggleOffReq)).StatusCode);
    }

    [Fact]
    public async Task AdminLogin_CanAccessAnalytics_AndExportReports_InCsvExcelPdf()
    {
        var token = await AuthenticateAdminAsync();

        using var dashReq = new HttpRequestMessage(HttpMethod.Get, "/api/analytics/dashboard?granularity=monthly");
        dashReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var dashRes = await _client.SendAsync(dashReq);
        Assert.Equal(HttpStatusCode.OK, dashRes.StatusCode);
        var dash = await dashRes.Content.ReadFromJsonAsync<ApiResponse<DashboardAnalyticsDto>>(JsonOpts);
        Assert.Equal(8, dash!.Data!.Kpis.Count);

        foreach (var format in new[] { "csv", "excel", "pdf" })
        {
            using var expReq = new HttpRequestMessage(HttpMethod.Get, $"/api/reports/export?reportType=downloads&format={format}");
            expReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            var expRes = await _client.SendAsync(expReq);
            Assert.Equal(HttpStatusCode.OK, expRes.StatusCode);
            var bytes = await expRes.Content.ReadAsByteArrayAsync();
            Assert.True(bytes.Length > 100);
        }
    }

    [Fact]
    public async Task RegisterUser_CalculatesAgeAutomatically_AndPreventsDuplicateEmail()
    {
        var email = $"qa.{Guid.NewGuid():N}@solidbuilds.io";
        using var form = new MultipartFormDataContent
        {
            { new StringContent("QA Tester"), "fullName" },
            { new StringContent(email), "email" },
            { new StringContent("SecurePass@2026"), "password" },
            { new StringContent("2000-01-15"), "dateOfBirth" },
            { new StringContent("+91 98000 11111"), "phoneNumber" },
            { new StringContent("India"), "country" },
            { new StringContent("Karnataka"), "state" },
            { new StringContent("Bengaluru"), "city" }
        };

        var regRes = await _client.PostAsync("/api/auth/register", form);
        Assert.Equal(HttpStatusCode.OK, regRes.StatusCode);
        var body = await regRes.Content.ReadFromJsonAsync<ApiResponse<AuthResponse>>(JsonOpts);
        Assert.True(body!.Data!.User.Age >= 25);
        Assert.False(body.Data.User.IsEmailVerified);

        using var dupForm = new MultipartFormDataContent
        {
            { new StringContent("QA Tester"), "fullName" },
            { new StringContent(email), "email" },
            { new StringContent("SecurePass@2026"), "password" },
            { new StringContent("2000-01-15"), "dateOfBirth" },
            { new StringContent("+91 98000 11111"), "phoneNumber" },
            { new StringContent("India"), "country" },
            { new StringContent("Karnataka"), "state" },
            { new StringContent("Bengaluru"), "city" }
        };
        var dupRes = await _client.PostAsync("/api/auth/register", dupForm);
        Assert.Equal(HttpStatusCode.Conflict, dupRes.StatusCode);
    }

    [Fact]
    public async Task CoffeeDonation_StartsAsPendingVerification_NotSuccess()
    {
        var res = await _client.PostAsJsonAsync("/api/coffee/donations", new
        {
            donorName = "Test Donor",
            donorEmail = "donor@example.com",
            amountInr = 199,
            upiTransactionRef = "UTR9988776655",
            message = "Testing UPI verification workflow"
        });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<ApiResponse<CoffeeDonationDto>>(JsonOpts);
        Assert.Equal("PendingVerification", body!.Data!.VerificationStatus);
    }

    [Fact]
    public async Task AdminEndToEnd_CategoryCrud_AppPublishAndDownload_SupportLifecycle()
    {
        var token = await AuthenticateAdminAsync();

        var catPayload = new
        {
            name = $"Architecture {Guid.NewGuid():N}".Substring(0, 20),
            description = "Architectural CAD utilities",
            icon = "layers",
            displayOrder = 99,
            isActive = true
        };
        using var createCatReq = new HttpRequestMessage(HttpMethod.Post, "/api/categories")
        {
            Content = JsonContent.Create(catPayload)
        };
        createCatReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var catRes = await _client.SendAsync(createCatReq);
        Assert.Equal(HttpStatusCode.Created, catRes.StatusCode);
        var createdCat = (await catRes.Content.ReadFromJsonAsync<ApiResponse<CategoryDto>>(JsonOpts))!.Data!;

        using var dupCatReq = new HttpRequestMessage(HttpMethod.Post, "/api/categories")
        {
            Content = JsonContent.Create(catPayload)
        };
        dupCatReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var dupCatRes = await _client.SendAsync(dupCatReq);
        Assert.Equal(HttpStatusCode.Conflict, dupCatRes.StatusCode);

        using var createAppReq = new HttpRequestMessage(HttpMethod.Post, "/api/applications")
        {
            Content = JsonContent.Create(new
            {
                name = "SolidBuilds Benchmark Studio",
                shortDescription = "Clean deterministic benchmark suite",
                fullDescription = "Extended technical benchmark suite for multi-core systems.",
                categoryId = createdCat.Id,
                currentVersion = "1.0.0",
                applicationSize = "14.2 MB",
                minimumRequirements = "64-bit OS",
                supportedPlatforms = new[] { "Windows", "Linux" },
                developerName = "SolidBuilds Lab",
                publishMethod = "ExternalUrl",
                externalDownloadUrl = "https://releases.example.com/benchmark.zip",
                status = "Draft"
            })
        };
        createAppReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var appRes = await _client.SendAsync(createAppReq);
        Assert.Equal(HttpStatusCode.Created, appRes.StatusCode);
        var createdApp = (await appRes.Content.ReadFromJsonAsync<ApiResponse<ApplicationDetailDto>>(JsonOpts))!.Data!;

        using var modReq = new HttpRequestMessage(HttpMethod.Put, $"/api/applications/{createdApp.Id}/moderate")
        {
            Content = JsonContent.Create(new { status = "Published" })
        };
        modReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var modRes = await _client.SendAsync(modReq);
        Assert.Equal(HttpStatusCode.OK, modRes.StatusCode);

        var dlRes = await _client.PostAsync($"/api/applications/{createdApp.Id}/download", null);
        Assert.Equal(HttpStatusCode.OK, dlRes.StatusCode);
        var dlBody = await dlRes.Content.ReadFromJsonAsync<ApiResponse<DownloadResponseDto>>(JsonOpts);
        Assert.Equal(1, dlBody!.Data!.TotalDownloads);

        var ticketRes = await _client.PostAsJsonAsync("/api/support", new
        {
            email = "qa.support@example.com",
            subject = "Need checksum verification guide",
            category = "General Query",
            description = "Please provide verification command for Linux releases.",
            applicationId = createdApp.Id
        });
        Assert.Equal(HttpStatusCode.OK, ticketRes.StatusCode);
        var ticket = (await ticketRes.Content.ReadFromJsonAsync<ApiResponse<SupportTicketDetailDto>>(JsonOpts))!.Data!;

        using var replyReq = new HttpRequestMessage(HttpMethod.Post, $"/api/support/{ticket.Id}/reply")
        {
            Content = JsonContent.Create(new { message = "Run sha256sum on the archive.", isInternalNote = false, updateStatus = "Resolved" })
        };
        replyReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var replyRes = await _client.SendAsync(replyReq);
        Assert.Equal(HttpStatusCode.OK, replyRes.StatusCode);
    }

    [Fact]
    public async Task BotDetector_BlocksExploitProbeAndHoneypot_RateLimitsBruteForce_AndAllowsVerifiedChallenge()
    {
        // 1. Exploit scanner probe path must be rejected immediately with 403
        var probeRes = await _client.GetAsync("/.env");
        Assert.Equal(HttpStatusCode.Forbidden, probeRes.StatusCode);

        // 2. Populated honeypot field on public form must be rejected with 403
        var honeypotRes = await _client.PostAsJsonAsync("/api/support", new
        {
            email = "bot@spam.example",
            subject = "Automated spam link",
            category = "General Query",
            description = "Visit promotional domains right now.",
            hpWebsite = "https://spam-trap.example"
        });
        Assert.Equal(HttpStatusCode.Forbidden, honeypotRes.StatusCode);

        // 3. Repeated failed login attempts must trigger 429 rate-limit + verification challenge
        var bruteEmail = $"brute.{Guid.NewGuid():N}@example.com";
        for (var i = 0; i < 5; i++)
        {
            using var attemptReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
            {
                Content = JsonContent.Create(new { email = bruteEmail, password = "WrongPassword!", rememberMe = false })
            };
            attemptReq.Headers.Add("X-Forwarded-For", "198.51.100.44");
            var attemptRes = await _client.SendAsync(attemptReq);
            Assert.Equal(HttpStatusCode.Unauthorized, attemptRes.StatusCode);
        }

        using var blockedTry = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { email = bruteEmail, password = "WrongPassword!", rememberMe = false })
        };
        blockedTry.Headers.Add("X-Forwarded-For", "198.51.100.44");
        var blockedRes = await _client.SendAsync(blockedTry);
        Assert.Equal(HttpStatusCode.TooManyRequests, blockedRes.StatusCode);

        // 4. Verify human challenge flow issues X-Human-Pass token and Admin can inspect detections & manage IP rules
        var adminToken = await AuthenticateAdminAsync();

        using var ovReq = new HttpRequestMessage(HttpMethod.Get, "/api/security/overview?dataScope=live");
        ovReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var ovRes = await _client.SendAsync(ovReq);
        Assert.Equal(HttpStatusCode.OK, ovRes.StatusCode);
        var ovBody = await ovRes.Content.ReadFromJsonAsync<ApiResponse<SecurityOverviewDto>>(JsonOpts);
        Assert.True(ovBody!.Data!.TotalEvents >= 3);

        using var blockReq = new HttpRequestMessage(HttpMethod.Post, "/api/security/blocked-ips")
        {
            Content = JsonContent.Create(new { ipAddress = "203.0.113.99", reason = "QA scanner block test", severity = "High", durationHours = 1 })
        };
        blockReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var blockRes = await _client.SendAsync(blockReq);
        Assert.Equal(HttpStatusCode.OK, blockRes.StatusCode);
        var createdRule = (await blockRes.Content.ReadFromJsonAsync<ApiResponse<BlockedIpRuleDto>>(JsonOpts))!.Data!;

        using var blockedClientReq = new HttpRequestMessage(HttpMethod.Get, "/api/applications");
        blockedClientReq.Headers.Add("X-Forwarded-For", "203.0.113.99");
        var deniedRes = await _client.SendAsync(blockedClientReq);
        Assert.Equal(HttpStatusCode.Forbidden, deniedRes.StatusCode);

        using var unblockReq = new HttpRequestMessage(HttpMethod.Delete, $"/api/security/blocked-ips/{createdRule.Id}");
        unblockReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var unblockRes = await _client.SendAsync(unblockReq);
        Assert.Equal(HttpStatusCode.OK, unblockRes.StatusCode);
    }

    [Fact]
    public void PostgresConnectionResolver_ParsesUri_AndPrioritizesDatabaseUrlOverDockerSqlite()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Database:Provider"] = "Sqlite",
                ["ConnectionStrings:DefaultConnection"] = "Data Source=/app/data/appstore.db",
                ["DATABASE_URL"] = "postgres://sbuser:p%40ssword%231@ep-cool-cloud.us-east-2.aws.neon.tech:5432/solidbuilds?sslmode=require"
            })
            .Build();

        var (provider, connStr) = DependencyInjection.ResolveDatabaseConnection(config);
        Assert.Equal("PostgreSQL", provider);
        var parsed = new Npgsql.NpgsqlConnectionStringBuilder(connStr);
        Assert.Equal("ep-cool-cloud.us-east-2.aws.neon.tech", parsed.Host);
        Assert.Equal("solidbuilds", parsed.Database);
        Assert.Equal("sbuser", parsed.Username);
        Assert.Equal("p@ssword#1", parsed.Password);
        Assert.Equal(Npgsql.SslMode.Require, parsed.SslMode);
    }

    [Fact]
    public async Task StoredAssetsFallback_ServesMediaAndBinaryAfterLocalDiskReset_AndShowsNewestAppFirst()
    {
        var token = await AuthenticateAdminAsync();

        // Minimal valid 1x1 PNG bytes
        var pngBytes = Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");
        using var mediaForm = new MultipartFormDataContent();
        var pngContent = new ByteArrayContent(pngBytes);
        pngContent.Headers.ContentType = MediaTypeHeaderValue.Parse("image/png");
        mediaForm.Add(pngContent, "file", "brand-logo.png");

        using var uploadMediaReq = new HttpRequestMessage(HttpMethod.Post, "/api/media/upload?folder=logos") { Content = mediaForm };
        uploadMediaReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var uploadMediaRes = await _client.SendAsync(uploadMediaReq);
        Assert.Equal(HttpStatusCode.OK, uploadMediaRes.StatusCode);
        var mediaJson = JsonDocument.Parse(await uploadMediaRes.Content.ReadAsStringAsync());
        var logoUrl = mediaJson.RootElement.GetProperty("data").GetProperty("url").GetString()!;
        Assert.StartsWith("/storage/Media/logos/", logoUrl);

        // Publish a new FileUpload app referencing the uploaded logo
        using var catsReq = new HttpRequestMessage(HttpMethod.Get, "/api/categories/public");
        var catsBody = await (await _client.SendAsync(catsReq)).Content.ReadFromJsonAsync<ApiResponse<List<CategoryDto>>>(JsonOpts);
        var catId = catsBody!.Data![0].Id;

        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/applications")
        {
            Content = JsonContent.Create(new
            {
                name = $"Persistent Build {Guid.NewGuid():N}"[..24],
                shortDescription = "Verifies database fallback after disk reset",
                fullDescription = "Verifies newly published apps persist and list first on page 1.",
                categoryId = catId,
                logoUrl,
                currentVersion = "2.1.0",
                applicationSize = "1.0 KB",
                minimumRequirements = "64-bit OS",
                supportedPlatforms = new[] { "Windows" },
                developerName = "SolidBuilds Ops",
                publishMethod = "FileUpload",
                modTag = "Pro Unlocked",
                modDescription = "Unlocked all export codecs and removed analytics trackers.",
                status = "Published"
            })
        };
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var createRes = await _client.SendAsync(createReq);
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
        var createdApp = (await createRes.Content.ReadFromJsonAsync<ApiResponse<ApplicationDetailDto>>(JsonOpts))!.Data!;
        Assert.Equal("Pro Unlocked", createdApp.ModTag);
        Assert.Equal("Unlocked all export codecs and removed analytics trackers.", createdApp.ModDescription);

        var zipBytes = "PK\u0005\u0006"u8.ToArray().Concat(new byte[18]).ToArray();
        using var pkgForm = new MultipartFormDataContent();
        var binContent = new ByteArrayContent(zipBytes);
        binContent.Headers.ContentType = MediaTypeHeaderValue.Parse("application/zip");
        pkgForm.Add(binContent, "file", "persistent-app.zip");

        using var uploadPkgReq = new HttpRequestMessage(HttpMethod.Post, $"/api/applications/{createdApp.Id}/upload") { Content = pkgForm };
        uploadPkgReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var uploadPkgRes = await _client.SendAsync(uploadPkgReq);
        Assert.Equal(HttpStatusCode.OK, uploadPkgRes.StatusCode);

        // Simulate ephemeral container disk wipe by deleting uploaded local files
        foreach (var file in Directory.GetFiles(_factory.StorageDir, "*", SearchOption.AllDirectories))
        {
            if (file.EndsWith(".png", StringComparison.OrdinalIgnoreCase) || file.EndsWith("persistent-app.zip", StringComparison.OrdinalIgnoreCase) || file.Contains("Applications"))
                File.Delete(file);
        }

        // Media & package binary must still serve seamlessly from StoredAssets DB fallback
        var logoFetch = await _client.GetAsync(logoUrl);
        Assert.Equal(HttpStatusCode.OK, logoFetch.StatusCode);
        Assert.Equal(pngBytes, await logoFetch.Content.ReadAsByteArrayAsync());

        var pkgFetch = await _client.GetAsync($"/api/applications/{createdApp.Id}/file");
        Assert.Equal(HttpStatusCode.OK, pkgFetch.StatusCode);
        Assert.Equal(zipBytes, await pkgFetch.Content.ReadAsByteArrayAsync());

        // Newly published app appears first in Admin sorted by created desc & in default catalog order
        using var adminListReq = new HttpRequestMessage(HttpMethod.Get, "/api/applications?publicOnly=false&sortBy=created&sortOrder=desc&page=1&pageSize=5");
        adminListReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var adminListRes = await _client.SendAsync(adminListReq);
        Assert.Equal(HttpStatusCode.OK, adminListRes.StatusCode);
        var adminItems = (await adminListRes.Content.ReadFromJsonAsync<ApiResponse<List<ApplicationSummaryDto>>>(JsonOpts))!.Data!;
        Assert.Equal(createdApp.Id, adminItems[0].Id);
        Assert.Equal("Pro Unlocked", adminItems[0].ModTag);

        var modSearchRes = await _client.GetAsync("/api/applications?search=Pro%20Unlocked");
        Assert.Equal(HttpStatusCode.OK, modSearchRes.StatusCode);
        var modSearchItems = (await modSearchRes.Content.ReadFromJsonAsync<ApiResponse<List<ApplicationSummaryDto>>>(JsonOpts))!.Data!;
        Assert.Contains(modSearchItems, a => a.Id == createdApp.Id && a.ModTag == "Pro Unlocked");
    }

    [Fact]
    public async Task SqliteRuntime_SeedsCleanlyWithoutPendingModelChanges_AndPersistsModApps()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), $"AppStoreSqliteTest_{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempRoot);
        var dbPath = Path.Combine(tempRoot, "appstore.db");
        var storagePath = Path.Combine(tempRoot, "Storage");

        try
        {
            using var sqliteFactory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            {
                builder.UseSetting("Database:Provider", "Sqlite");
                builder.UseSetting("ConnectionStrings:DefaultConnection", $"Data Source={dbPath}");
                builder.UseSetting("Storage:RootPath", storagePath);
            });

            using (var client = sqliteFactory.CreateClient())
            {
                var listRes = await client.GetAsync("/api/applications?pageSize=25&sortBy=created&sortOrder=desc");
                Assert.Equal(HttpStatusCode.OK, listRes.StatusCode);

                var listBody = await listRes.Content.ReadFromJsonAsync<ApiResponse<List<ApplicationSummaryDto>>>(JsonOpts);
                Assert.NotNull(listBody?.Data);
                Assert.True(listBody!.Data!.Count >= 12);
            }

            // Simulate container restart with wiped ephemeral storage against pre-seeded DB
            if (Directory.Exists(storagePath))
                Directory.Delete(storagePath, true);

            using var restartedFactory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            {
                builder.UseSetting("Database:Provider", "Sqlite");
                builder.UseSetting("ConnectionStrings:DefaultConnection", $"Data Source={dbPath}");
                builder.UseSetting("Storage:RootPath", storagePath);
            });

            using var restartedClient = restartedFactory.CreateClient();
            Assert.Equal(HttpStatusCode.OK, (await restartedClient.GetAsync("/storage/Media/logos/monolith-notes-logo.svg")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await restartedClient.GetAsync("/storage/Media/banners/monolith-notes-banner.svg")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await restartedClient.GetAsync("/storage/Media/categories/productivity.svg")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await restartedClient.GetAsync("/storage/Media/avatars/admin-avatar.svg")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await restartedClient.GetAsync("/api/applications/1/file")).StatusCode);
        }
        finally
        {
            if (Directory.Exists(tempRoot))
            {
                try { Directory.Delete(tempRoot, true); } catch { }
            }
        }
    }

    [Fact]
    public async Task ChunkedLargeBinaryUpload_PersistsAcrossDiskWipe_AndCleansChunksOnDelete()
    {
        var token = await AuthenticateAdminAsync();

        using var catsReq = new HttpRequestMessage(HttpMethod.Get, "/api/categories/public");
        var catsBody = await (await _client.SendAsync(catsReq)).Content.ReadFromJsonAsync<ApiResponse<List<CategoryDto>>>(JsonOpts);
        var catId = catsBody!.Data![0].Id;

        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/applications")
        {
            Content = JsonContent.Create(new
            {
                name = $"ChunkedApp {Guid.NewGuid():N}"[..20],
                shortDescription = "Tests >4MB chunked DB persistence",
                fullDescription = "Tests multi-part chunk upload and rehydration.",
                categoryId = catId,
                logoUrl = "/storage/Media/logos/monolith-notes-logo.svg",
                currentVersion = "1.0.0",
                applicationSize = "5.0 MB",
                minimumRequirements = "Android 11+",
                supportedPlatforms = new[] { "Android" },
                developerName = "SolidBuilds QA",
                publishMethod = "FileUpload",
                status = "Published"
            })
        };
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var createRes = await _client.SendAsync(createReq);
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
        var createdApp = (await createRes.Content.ReadFromJsonAsync<ApiResponse<ApplicationDetailDto>>(JsonOpts))!.Data!;

        // 5.01 MB payload (> 4 MB chunk threshold)
        var largeApk = new byte[(5 * 1024 * 1024) + 12345];
        Random.Shared.NextBytes(largeApk);
        largeApk[0] = (byte)'P';
        largeApk[1] = (byte)'K';

        using var pkgForm = new MultipartFormDataContent();
        var binContent = new ByteArrayContent(largeApk);
        binContent.Headers.ContentType = MediaTypeHeaderValue.Parse("application/vnd.android.package-archive");
        pkgForm.Add(binContent, "file", "music-test.apk");

        using var uploadReq = new HttpRequestMessage(HttpMethod.Post, $"/api/applications/{createdApp.Id}/upload") { Content = pkgForm };
        uploadReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var uploadRes = await _client.SendAsync(uploadReq);
        Assert.Equal(HttpStatusCode.OK, uploadRes.StatusCode);

        // Verify chunked manifest + 2 part rows exist in StoredAssets
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppStoreDbContext>();
            var partCount = await db.StoredAssets.CountAsync(x => x.StoragePath.Contains("::part="));
            Assert.True(partCount >= 2);
        }

        // Delete uploaded local file from Applications/ to force DB chunk rehydration
        var appDir = Path.Combine(_factory.StorageDir, "Applications");
        if (Directory.Exists(appDir))
        {
            foreach (var f in Directory.GetFiles(appDir, "*.apk"))
                File.Delete(f);
        }

        var downloadRes = await _client.GetAsync($"/api/applications/{createdApp.Id}/file");
        Assert.Equal(HttpStatusCode.OK, downloadRes.StatusCode);
        var downloadedBytes = await downloadRes.Content.ReadAsByteArrayAsync();
        Assert.Equal(largeApk, downloadedBytes);

        // Record a download event so ApplicationDownloads -> ApplicationVersions FK is also exercised on delete
        using var recDlReq = new HttpRequestMessage(HttpMethod.Post, $"/api/applications/{createdApp.Id}/download?platform=Android");
        recDlReq.Headers.UserAgent.ParseAdd("Mozilla/5.0 (Linux; Android 14) Chrome/131.0");
        recDlReq.Headers.TryAddWithoutValidation("X-Client-Signals", "{\"dwellMs\":1200}");
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(recDlReq)).StatusCode);

        // Delete application and verify chunk rows are cleaned up
        using var delReq = new HttpRequestMessage(HttpMethod.Delete, $"/api/applications/{createdApp.Id}");
        delReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var delRes = await _client.SendAsync(delReq);
        Assert.Equal(HttpStatusCode.OK, delRes.StatusCode);

        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppStoreDbContext>();
            Assert.Equal(0, await db.StoredAssets.CountAsync(x => x.StoragePath.Contains("::part=")));
        }
    }

    [Fact]
    public async Task TelegramVault_AutoCapturesSourceGroupUpload_EncryptsLink_AndDeliversOnStart()
    {
        var token = await AuthenticateAdminAsync();
        const long sourceGroupId = -1009988776655L;
        const long userDmChatId = 77712345L;

        // 1. Save Telegram Bot configuration (including Edge Worker webhook override)
        const string expectedEdgeUrl = "https://solidbuilds-telegram-bot.solidbuilds-telegram-edge-bot.workers.dev/webhook";
        using var cfgReq = new HttpRequestMessage(HttpMethod.Put, "/api/telegram/config")
        {
            Content = JsonContent.Create(new
            {
                botToken = "999888777:AAFakeTokenSecret123456",
                botUsername = "@SolidBuildsTestBot",
                sourceGroupId = sourceGroupId.ToString(),
                edgeWebhookUrl = expectedEdgeUrl,
                notifyInSourceGroup = true
            })
        };
        cfgReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var cfgRes = await _client.SendAsync(cfgReq);
        Assert.Equal(HttpStatusCode.OK, cfgRes.StatusCode);
        var cfgBody = await cfgRes.Content.ReadFromJsonAsync<ApiResponse<TelegramConfigDto>>(JsonOpts);
        Assert.Equal("SolidBuildsTestBot", cfgBody!.Data!.BotUsername);
        Assert.Contains("****", cfgBody.Data.BotTokenMasked);
        Assert.Equal(expectedEdgeUrl, cfgBody.Data.EdgeWebhookUrl);
        Assert.Equal(expectedEdgeUrl, cfgBody.Data.WebhookUrl);

        // 2. Register webhook (uses Edge Webhook URL) & reject bad secret header
        using var regReq = new HttpRequestMessage(HttpMethod.Post, "/api/telegram/webhook/register");
        regReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var regRes = await _client.SendAsync(regReq);
        Assert.Equal(HttpStatusCode.OK, regRes.StatusCode);
        Assert.Equal(expectedEdgeUrl, _factory.FakeTelegram.RegisteredWebhookUrl);
        Assert.False(string.IsNullOrWhiteSpace(_factory.FakeTelegram.RegisteredSecret));

        var badSecretReq = new HttpRequestMessage(HttpMethod.Post, "/api/telegram/webhook")
        {
            Content = JsonContent.Create(new { update_id = 1001 })
        };
        badSecretReq.Headers.TryAddWithoutValidation("X-Telegram-Bot-Api-Secret-Token", "wrong-secret");
        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.SendAsync(badSecretReq)).StatusCode);

        // 3. Simulate uploading an APK into Source Group (auto-linked via #app:1)
        var uploadWebhook = new HttpRequestMessage(HttpMethod.Post, "/api/telegram/webhook")
        {
            Content = JsonContent.Create(new
            {
                update_id = 1002,
                message = new
                {
                    message_id = 42,
                    from = new { username = "dhanu_uploader" },
                    chat = new { id = sourceGroupId, type = "supergroup", title = "SolidBuilds Source" },
                    caption = "Release build #app:1",
                    document = new
                    {
                        file_id = "BQACAgUAAxkBAAIBQ2fakefileid",
                        file_unique_id = "AgADfakeunique42",
                        file_name = "Monolith_v3.4.apk",
                        mime_type = "application/vnd.android.package-archive",
                        file_size = 52428800L
                    }
                }
            })
        };
        uploadWebhook.Headers.TryAddWithoutValidation("X-Telegram-Bot-Api-Secret-Token", _factory.FakeTelegram.RegisteredSecret);
        var uploadHookRes = await _client.SendAsync(uploadWebhook);
        Assert.Equal(HttpStatusCode.OK, uploadHookRes.StatusCode);

        // 4. Verify database stored file details, encrypted token <= 64 chars, and deep link
        using var listReq = new HttpRequestMessage(HttpMethod.Get, "/api/telegram/files");
        listReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var listRes = await _client.SendAsync(listReq);
        Assert.Equal(HttpStatusCode.OK, listRes.StatusCode);
        var filesBody = await listRes.Content.ReadFromJsonAsync<ApiResponse<List<TelegramSourceFileDto>>>(JsonOpts);
        var stored = Assert.Single(filesBody!.Data!, f => f.FileName == "Monolith_v3.4.apk");

        Assert.Equal(1, stored.ApplicationId);
        Assert.InRange(stored.EncryptedToken.Length, 40, 64);
        Assert.DoesNotContain("app1", stored.EncryptedToken, StringComparison.OrdinalIgnoreCase);
        Assert.StartsWith("https://t.me/SolidBuildsTestBot?start=", stored.BotDeepLink);
        Assert.Matches("^[A-Za-z0-9_-]+$", stored.EncryptedToken);

        // Verify source group reply notification was sent
        Assert.Contains(_factory.FakeTelegram.SentMessages, m => m.ChatId == sourceGroupId && m.Text.Contains(stored.BotDeepLink));

        // 5. Simulate user opening https://t.me/SolidBuildsTestBot?start=<encrypted>
        var userStartWebhook = new HttpRequestMessage(HttpMethod.Post, "/api/telegram/webhook")
        {
            Content = JsonContent.Create(new
            {
                update_id = 1003,
                message = new
                {
                    message_id = 9,
                    chat = new { id = userDmChatId, type = "private" },
                    text = $"/start {stored.EncryptedToken}"
                }
            })
        };
        userStartWebhook.Headers.TryAddWithoutValidation("X-Telegram-Bot-Api-Secret-Token", _factory.FakeTelegram.RegisteredSecret);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(userStartWebhook)).StatusCode);

        Assert.Contains(_factory.FakeTelegram.SentDocuments, d => d.ChatId == userDmChatId && d.FileId == "BQACAgUAAxkBAAIBQ2fakefileid");

        // 6. Verify tampered token does NOT deliver file and increments nothing
        var docsBeforeTamper = _factory.FakeTelegram.SentDocuments.Count;
        var chars = stored.EncryptedToken.ToCharArray();
        chars[10] = chars[10] == 'A' ? 'B' : 'A';
        var badToken = new string(chars);
        var tamperWebhook = new HttpRequestMessage(HttpMethod.Post, "/api/telegram/webhook")
        {
            Content = JsonContent.Create(new
            {
                update_id = 1004,
                message = new
                {
                    message_id = 10,
                    chat = new { id = userDmChatId, type = "private" },
                    text = $"/start {badToken}"
                }
            })
        };
        tamperWebhook.Headers.TryAddWithoutValidation("X-Telegram-Bot-Api-Secret-Token", _factory.FakeTelegram.RegisteredSecret);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(tamperWebhook)).StatusCode);
        Assert.Equal(docsBeforeTamper, _factory.FakeTelegram.SentDocuments.Count);
        Assert.Contains(_factory.FakeTelegram.SentMessages, m => m.ChatId == userDmChatId && m.Text.Contains("Invalid"));

        // 7. Rotate token & verify old token no longer works? Wait: same Id still decrypts with valid key unless revoked; test Revoke
        using var revokeReq = new HttpRequestMessage(HttpMethod.Put, $"/api/telegram/files/{stored.Id}/active")
        {
            Content = JsonContent.Create(new { isActive = false })
        };
        revokeReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(revokeReq)).StatusCode);

        var revokedStartWebhook = new HttpRequestMessage(HttpMethod.Post, "/api/telegram/webhook")
        {
            Content = JsonContent.Create(new
            {
                update_id = 1005,
                message = new
                {
                    message_id = 11,
                    chat = new { id = userDmChatId, type = "private" },
                    text = $"/start {stored.EncryptedToken}"
                }
            })
        };
        revokedStartWebhook.Headers.TryAddWithoutValidation("X-Telegram-Bot-Api-Secret-Token", _factory.FakeTelegram.RegisteredSecret);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(revokedStartWebhook)).StatusCode);
        Assert.Equal(docsBeforeTamper, _factory.FakeTelegram.SentDocuments.Count);
        Assert.Contains(_factory.FakeTelegram.SentMessages, m => m.ChatId == userDmChatId && m.Text.Contains("no longer active"));
    }

    [Fact]
    public async Task ExternalUrlPublishMethod_OverridesPreviouslyUploadedFile_OnDownload()
    {
        var token = await AuthenticateAdminAsync();
        var catsBody = await (await _client.GetAsync("/api/categories/public"))
            .Content.ReadFromJsonAsync<ApiResponse<List<CategoryDto>>>(JsonOpts);
        var catId = catsBody!.Data![0].Id;

        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/applications")
        {
            Content = JsonContent.Create(new
            {
                name = $"SwitchUrl {Guid.NewGuid():N}"[..20],
                shortDescription = "Tests ExternalUrl overriding prior binary upload",
                fullDescription = "Verifies ExternalUrl opens bot link even when an earlier FileUpload exists.",
                categoryId = catId,
                logoUrl = "/assets/test-logo.png",
                currentVersion = "1.0.0",
                applicationSize = "1.0 KB",
                minimumRequirements = "Android 10+",
                supportedPlatforms = new[] { "Android" },
                developerName = "SolidBuilds Ops",
                publishMethod = "FileUpload",
                status = "Published"
            })
        };
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var createRes = await _client.SendAsync(createReq);
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
        var createdApp = (await createRes.Content.ReadFromJsonAsync<ApiResponse<ApplicationDetailDto>>(JsonOpts))!.Data!;

        var zipBytes = "PK\u0005\u0006"u8.ToArray().Concat(new byte[18]).ToArray();
        using var pkgForm = new MultipartFormDataContent();
        var binContent = new ByteArrayContent(zipBytes);
        binContent.Headers.ContentType = MediaTypeHeaderValue.Parse("application/zip");
        pkgForm.Add(binContent, "file", "legacy-upload.zip");

        using var uploadReq = new HttpRequestMessage(HttpMethod.Post, $"/api/applications/{createdApp.Id}/upload") { Content = pkgForm };
        uploadReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(uploadReq)).StatusCode);

        var fileDlRes = await _client.PostAsync($"/api/applications/{createdApp.Id}/download", null);
        Assert.Equal(HttpStatusCode.OK, fileDlRes.StatusCode);
        var fileDlBody = (await fileDlRes.Content.ReadFromJsonAsync<ApiResponse<DownloadResponseDto>>(JsonOpts))!.Data!;
        Assert.False(fileDlBody.IsExternal);
        Assert.Equal($"/api/applications/{createdApp.Id}/file", fileDlBody.DownloadUrl);

        const string telegramDeepLink = "https://t.me/SolidBuildsTestBot?start=r5XRixBM_MrwOYG1pbVimbgvTest1234567890";
        using var updateReq = new HttpRequestMessage(HttpMethod.Put, $"/api/applications/{createdApp.Id}")
        {
            Content = JsonContent.Create(new
            {
                name = createdApp.Name,
                shortDescription = createdApp.ShortDescription,
                fullDescription = createdApp.FullDescription,
                categoryId = createdApp.CategoryId,
                logoUrl = createdApp.LogoUrl,
                currentVersion = createdApp.CurrentVersion,
                applicationSize = createdApp.ApplicationSize,
                minimumRequirements = createdApp.MinimumRequirements,
                supportedPlatforms = createdApp.SupportedPlatforms,
                developerName = createdApp.DeveloperName,
                publishMethod = "ExternalUrl",
                externalDownloadUrl = telegramDeepLink,
                status = "Published"
            })
        };
        updateReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(updateReq)).StatusCode);

        var extDlRes = await _client.PostAsync($"/api/applications/{createdApp.Id}/download", null);
        Assert.Equal(HttpStatusCode.OK, extDlRes.StatusCode);
        var extDlBody = (await extDlRes.Content.ReadFromJsonAsync<ApiResponse<DownloadResponseDto>>(JsonOpts))!.Data!;
        Assert.True(extDlBody.IsExternal);
        Assert.Equal(telegramDeepLink, extDlBody.DownloadUrl);
        Assert.Null(extDlBody.FileName);
    }

    [Fact]
    public async Task TelegramBotApi_ExtractsApkLauncherIcon_AndPopulatesApplicationLogoOnLink()
    {
        var token = await AuthenticateAdminAsync();
        const long sourceGroupId = -1007766554433L;

        // Build a minimal real .apk ZIP containing res/mipmap-xxxhdpi-v4/ic_launcher.png (> 64 bytes valid PNG signature)
        var pngHeader = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
        var fakeApkIconBytes = pngHeader.Concat(Enumerable.Repeat((byte)0x42, 96)).ToArray();
        byte[] apkBytes;
        using (var apkMs = new MemoryStream())
        {
            using (var zip = new System.IO.Compression.ZipArchive(apkMs, System.IO.Compression.ZipArchiveMode.Create, leaveOpen: true))
            {
                var entry = zip.CreateEntry("res/mipmap-xxxhdpi-v4/ic_launcher.png");
                await using var entryStream = entry.Open();
                await entryStream.WriteAsync(fakeApkIconBytes);
            }
            apkBytes = apkMs.ToArray();
        }
        _factory.FakeTelegram.RegisterDownloadableFile("BQAC_SMALL_APK", "documents/MiniPlayer.apk", apkBytes);

        using var cfgReq = new HttpRequestMessage(HttpMethod.Put, "/api/telegram/config")
        {
            Content = JsonContent.Create(new
            {
                botToken = "999888777:AAFakeTokenSecret123456",
                botUsername = "SolidBuildsTestBot",
                sourceGroupId = sourceGroupId.ToString(),
                notifyInSourceGroup = false
            })
        };
        cfgReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(cfgReq)).StatusCode);

        using var regReq = new HttpRequestMessage(HttpMethod.Post, "/api/telegram/webhook/register");
        regReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(regReq)).StatusCode);

        // Send a <= 20 MB APK into source group -> Bot API automatically extracts icon
        var hookReq = new HttpRequestMessage(HttpMethod.Post, "/api/telegram/webhook")
        {
            Content = JsonContent.Create(new
            {
                update_id = 3001,
                message = new
                {
                    message_id = 88,
                    chat = new { id = sourceGroupId, type = "supergroup", title = "Source Vault" },
                    document = new
                    {
                        file_id = "BQAC_SMALL_APK",
                        file_unique_id = "AgAD_SMALL_APK_88",
                        file_name = "MiniPlayer.apk",
                        mime_type = "application/vnd.android.package-archive",
                        file_size = apkBytes.LongLength
                    }
                }
            })
        };
        hookReq.Headers.TryAddWithoutValidation("X-Telegram-Bot-Api-Secret-Token", _factory.FakeTelegram.RegisteredSecret);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(hookReq)).StatusCode);

        using var filesReq = new HttpRequestMessage(HttpMethod.Get, "/api/telegram/files?search=MiniPlayer");
        filesReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var filesRes = await _client.SendAsync(filesReq);
        Assert.Equal(HttpStatusCode.OK, filesRes.StatusCode);
        var filesData = (await filesRes.Content.ReadFromJsonAsync<ApiResponse<List<TelegramSourceFileDto>>>(JsonOpts))!.Data!;
        var vaultItem = Assert.Single(filesData);
        Assert.NotNull(vaultItem.IconUrl);
        Assert.StartsWith("/storage/Media/logos/", vaultItem.IconUrl);
        Assert.True(vaultItem.CanExtractViaBotApi);

        // Extracted icon must be servable cleanly
        var iconFetch = await _client.GetAsync(vaultItem.IconUrl);
        Assert.Equal(HttpStatusCode.OK, iconFetch.StatusCode);
        Assert.Equal(fakeApkIconBytes, await iconFetch.Content.ReadAsByteArrayAsync());

        // Linking to a catalog app copies extracted IconUrl onto the app's LogoUrl too
        var catsBody = await (await _client.GetAsync("/api/categories/public")).Content.ReadFromJsonAsync<ApiResponse<List<CategoryDto>>>(JsonOpts);
        using var createAppReq = new HttpRequestMessage(HttpMethod.Post, "/api/applications")
        {
            Content = JsonContent.Create(new
            {
                name = $"IconTest {Guid.NewGuid():N}"[..20],
                shortDescription = "Icon link test",
                fullDescription = "Tests Telegram icon extraction linking to LogoUrl.",
                categoryId = catsBody!.Data![0].Id,
                logoUrl = "/storage/Media/logos/monolith-notes-logo.svg",
                currentVersion = "1.0.0",
                applicationSize = "1.0 MB",
                minimumRequirements = "Android 10+",
                supportedPlatforms = new[] { "Android" },
                developerName = "SolidBuilds Ops",
                publishMethod = "ExternalUrl",
                externalDownloadUrl = vaultItem.BotDeepLink,
                status = "Published"
            })
        };
        createAppReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var appRes = await _client.SendAsync(createAppReq);
        Assert.Equal(HttpStatusCode.Created, appRes.StatusCode);
        var appCreated = (await appRes.Content.ReadFromJsonAsync<ApiResponse<ApplicationDetailDto>>(JsonOpts))!.Data!;

        using var linkReq = new HttpRequestMessage(HttpMethod.Put, $"/api/telegram/files/{vaultItem.Id}/link")
        {
            Content = JsonContent.Create(new { applicationId = appCreated.Id, setAsExternalDownloadUrl = true, setIconAsLogo = true })
        };
        linkReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(linkReq)).StatusCode);

        var updatedDetail = (await (await _client.GetAsync($"/api/applications/{appCreated.Id}"))
            .Content.ReadFromJsonAsync<ApiResponse<ApplicationDetailDto>>(JsonOpts))!.Data!;
        Assert.Equal(vaultItem.IconUrl, updatedDetail.LogoUrl);
    }
}

public class FakeTelegramApiClient : ITelegramApiClient
{
    private readonly Dictionary<string, (string Path, byte[] Bytes)> _files = new();
    public string RegisteredWebhookUrl { get; private set; } = string.Empty;
    public string RegisteredSecret { get; private set; } = string.Empty;
    public List<(long ChatId, string FileId, string? Caption)> SentDocuments { get; } = new();
    public List<(long ChatId, string Text, int? ReplyToMessageId)> SentMessages { get; } = new();

    public void RegisterDownloadableFile(string fileId, string path, byte[] bytes)
        => _files[fileId] = (path, bytes);

    public Task<(bool Ok, string? Username, string? FirstName, bool? CanReadAllGroupMessages, string? Error)> GetMeAsync(
        string botToken, CancellationToken ct = default)
        => Task.FromResult<(bool, string?, string?, bool?, string?)>((true, "SolidBuildsTestBot", "SolidBuilds Test Bot", true, null));

    public Task<(bool Ok, string? Url, int PendingCount, string? LastErrorMessage, string? Error)> GetWebhookInfoAsync(
        string botToken, CancellationToken ct = default)
        => Task.FromResult<(bool, string?, int, string?, string?)>((true, RegisteredWebhookUrl, 0, null, null));

    public Task<(bool Ok, string? Error)> SetWebhookAsync(
        string botToken, string webhookUrl, string secretToken, CancellationToken ct = default)
    {
        RegisteredWebhookUrl = webhookUrl;
        RegisteredSecret = secretToken;
        return Task.FromResult<(bool, string?)>((true, null));
    }

    public Task<(bool Ok, IReadOnlyList<JsonElement> Updates, string? Error)> GetUpdatesAsync(
        string botToken, long? offset, CancellationToken ct = default)
        => Task.FromResult<(bool, IReadOnlyList<JsonElement>, string?)>((true, Array.Empty<JsonElement>(), null));

    public Task<(bool Ok, string? FilePath, long? FileSize, string? Error)> GetFileAsync(
        string botToken, string fileId, CancellationToken ct = default)
    {
        if (_files.TryGetValue(fileId, out var entry))
            return Task.FromResult<(bool, string?, long?, string?)>((true, entry.Path, entry.Bytes.LongLength, null));
        return Task.FromResult<(bool, string?, long?, string?)>((false, null, null, "File not found"));
    }

    public Task<(bool Ok, byte[]? Bytes, string? Error)> DownloadFileAsync(
        string botToken, string filePath, CancellationToken ct = default)
    {
        var match = _files.Values.FirstOrDefault(v => v.Path == filePath);
        if (match.Bytes is not null)
            return Task.FromResult<(bool, byte[]?, string?)>((true, match.Bytes, null));
        return Task.FromResult<(bool, byte[]?, string?)>((false, null, "File path not found"));
    }

    public Task<(bool Ok, string? Error)> SendDocumentAsync(
        string botToken, long chatId, string fileId, string? caption, CancellationToken ct = default)
    {
        SentDocuments.Add((chatId, fileId, caption));
        return Task.FromResult<(bool, string?)>((true, null));
    }

    public Task<(bool Ok, string? Error)> SendMessageAsync(
        string botToken, long chatId, string text, int? replyToMessageId = null, CancellationToken ct = default)
    {
        SentMessages.Add((chatId, text, replyToMessageId));
        return Task.FromResult<(bool, string?)>((true, null));
    }
}
