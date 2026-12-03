using AppStore.Application.Interfaces;
using AppStore.Infrastructure.Persistence;
using AppStore.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace AppStore.Infrastructure;

public static class DependencyInjection
{
    private const string DockerDefaultSqliteConnection = "Data Source=/app/data/appstore.db";

    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var (provider, connectionString) = ResolveDatabaseConnection(configuration);

        services.AddDbContext<AppStoreDbContext>(options =>
        {
            switch (provider)
            {
                case "PostgreSQL":
                    options.UseNpgsql(connectionString, pg =>
                    {
                        pg.MigrationsAssembly(typeof(AppStoreDbContext).Assembly.FullName);
                        pg.CommandTimeout(120);
                    });
                    break;
                case "Sqlite":
                    options.UseSqlite(connectionString);
                    break;
                default:
                    options.UseSqlServer(connectionString, sql =>
                        sql.MigrationsAssembly(typeof(AppStoreDbContext).Assembly.FullName));
                    break;
            }
        });

        services.AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>));
        services.AddScoped<IUnitOfWork, UnitOfWork>();

        services.AddSingleton<IFileStorageService, FileStorageService>();
        services.AddSingleton<SecurityStateTracker>();
        services.AddScoped<IJwtTokenService, JwtTokenService>();
        services.AddScoped<IRequestContextService, RequestContextService>();
        services.AddScoped<IEmailSender, SmtpEmailSender>();

        services.AddScoped<ISecurityService, SecurityService>();

        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<ICategoryService, CategoryService>();
        services.AddScoped<IApplicationService, ApplicationService>();
        services.AddScoped<IUserService, UserService>();
        services.AddScoped<IReviewService, ReviewService>();
        services.AddScoped<ISupportService, SupportService>();
        services.AddScoped<IAnalyticsService, AnalyticsService>();
        services.AddScoped<IReportService, ReportService>();
        services.AddScoped<ICoffeeService, CoffeeService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<ISettingsService, SettingsService>();
        services.AddHttpClient<ITelegramApiClient, TelegramHttpClient>();
        services.AddScoped<ITelegramBotService, TelegramBotService>();

        return services;
    }

    public static (string Provider, string ConnectionString) ResolveDatabaseConnection(IConfiguration configuration)
    {
        var defaultConn = configuration.GetConnectionString("DefaultConnection")?.Trim();
        var databaseUrl = configuration["DATABASE_URL"]?.Trim();

        // Allow DATABASE_URL (Render / Neon / Supabase) to override the Dockerfile SQLite fallback cleanly
        var effectiveRaw = !string.IsNullOrWhiteSpace(databaseUrl) &&
                           (string.IsNullOrWhiteSpace(defaultConn) ||
                            string.Equals(defaultConn, DockerDefaultSqliteConnection, StringComparison.OrdinalIgnoreCase))
            ? databaseUrl
            : defaultConn;

        if (string.IsNullOrWhiteSpace(effectiveRaw))
        {
            effectiveRaw = "Server=(localdb)\\MSSQLLocalDB;Database=AppStoreDb;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True";
        }

        var configuredProvider = configuration["Database:Provider"]?.Trim();

        var isPostgresConn = effectiveRaw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
            || effectiveRaw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)
            || effectiveRaw.Contains("Host=", StringComparison.OrdinalIgnoreCase);

        if (isPostgresConn ||
            string.Equals(configuredProvider, "PostgreSQL", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(configuredProvider, "Postgres", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(configuredProvider, "Npgsql", StringComparison.OrdinalIgnoreCase))
        {
            return ("PostgreSQL", NormalizePostgresConnectionString(effectiveRaw));
        }

        var isSqliteConn = effectiveRaw.Contains(".db", StringComparison.OrdinalIgnoreCase)
            || (effectiveRaw.StartsWith("Data Source=", StringComparison.OrdinalIgnoreCase)
                && !effectiveRaw.Contains("Initial Catalog", StringComparison.OrdinalIgnoreCase)
                && !effectiveRaw.Contains("Server=", StringComparison.OrdinalIgnoreCase));

        if (isSqliteConn || string.Equals(configuredProvider, "Sqlite", StringComparison.OrdinalIgnoreCase))
        {
            return ("Sqlite", effectiveRaw);
        }

        return ("SqlServer", effectiveRaw);
    }

    public static string NormalizePostgresConnectionString(string raw)
    {
        if (!raw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !raw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return raw;
        }

        var uri = new Uri(raw);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = uri.AbsolutePath.Trim('/'),
            Pooling = true,
            SslMode = SslMode.Prefer,
            CommandTimeout = 120
        };

        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            var parts = uri.UserInfo.Split(':', 2);
            builder.Username = Uri.UnescapeDataString(parts[0]);
            if (parts.Length > 1)
                builder.Password = Uri.UnescapeDataString(parts[1]);
        }

        if (!string.IsNullOrWhiteSpace(uri.Query))
        {
            foreach (var pair in uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
            {
                var kv = pair.Split('=', 2);
                var key = Uri.UnescapeDataString(kv[0]).Trim().ToLowerInvariant();
                var val = kv.Length > 1 ? Uri.UnescapeDataString(kv[1]).Trim().ToLowerInvariant() : string.Empty;
                if (key == "sslmode")
                {
                    builder.SslMode = val switch
                    {
                        "disable" => SslMode.Disable,
                        "allow" => SslMode.Allow,
                        "prefer" => SslMode.Prefer,
                        "require" => SslMode.Require,
                        "verify-ca" => SslMode.VerifyCA,
                        "verify-full" => SslMode.VerifyFull,
                        _ => SslMode.Prefer
                    };
                }
            }
        }

        return builder.ConnectionString;
    }
}
