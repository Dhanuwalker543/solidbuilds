using AppStore.Application.Interfaces;
using AppStore.Infrastructure.Persistence;
using AppStore.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace AppStore.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? "Server=(localdb)\\MSSQLLocalDB;Database=AppStoreDb;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True";

        var provider = configuration["Database:Provider"];
        var useSqlite = string.Equals(provider, "Sqlite", StringComparison.OrdinalIgnoreCase)
            || connectionString.Contains(".db", StringComparison.OrdinalIgnoreCase)
            || (connectionString.StartsWith("Data Source=", StringComparison.OrdinalIgnoreCase)
                && !connectionString.Contains("Initial Catalog", StringComparison.OrdinalIgnoreCase));

        services.AddDbContext<AppStoreDbContext>(options =>
        {
            if (useSqlite)
            {
                options.UseSqlite(connectionString);
            }
            else
            {
                options.UseSqlServer(connectionString, sql =>
                    sql.MigrationsAssembly(typeof(AppStoreDbContext).Assembly.FullName));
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

        return services;
    }
}
