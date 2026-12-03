using System.Text;
using System.Text.Json;
using AppStore.Api.Filters;
using AppStore.Api.Middleware;
using AppStore.Application.Common;
using AppStore.Application.Interfaces;
using AppStore.Infrastructure;
using AppStore.Infrastructure.Persistence;
using AppStore.Infrastructure.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddHttpContextAccessor();
builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 260L * 1024 * 1024;
});
builder.Services.AddInfrastructure(builder.Configuration);

builder.Services.AddControllers(options =>
    {
        options.Filters.Add<HoneypotGuardFilter>();
    })
    .ConfigureApiBehaviorOptions(options =>
    {
        options.InvalidModelStateResponseFactory = context =>
        {
            var errors = context.ModelState.Values
                .SelectMany(v => v.Errors)
                .Select(e => e.ErrorMessage)
                .Where(m => !string.IsNullOrWhiteSpace(m))
                .ToList();
            return new BadRequestObjectResult(ApiResponse<object>.Fail("Validation failed.", errors));
        };
    })
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    });

var jwtSecret = builder.Configuration["Jwt:Secret"] ?? "AtelierAppStore_SuperSecureSigningKey_2026_Min32Chars!";
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "AppStore.Api";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "AppStore.Web";

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtIssuer,
        ValidAudience = jwtAudience,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
        ClockSkew = TimeSpan.FromMinutes(1)
    };
});

builder.Services.AddAuthorization();

var corsOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>();
if (corsOrigins is null || corsOrigins.Length == 0)
{
    corsOrigins = ["http://localhost:4200", "http://127.0.0.1:4200", "http://localhost:4210", "http://127.0.0.1:4210"];
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        policy.WithOrigins(corsOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials()
            .WithExposedHeaders("Content-Disposition");
    });
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "SolidBuilds API",
        Version = "v1",
        Description = "Production REST API for SolidBuilds Application Marketplace & Admin Console"
    });
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Enter JWT Bearer token"
    });
});

var app = builder.Build();

// Seed SQL Server database and sample storage assets on startup
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppStoreDbContext>();
    var storage = (FileStorageService)scope.ServiceProvider.GetRequiredService<IFileStorageService>();
    if (db.Database.CanConnect()
        || db.Database.ProviderName?.Contains("SqlServer", StringComparison.OrdinalIgnoreCase) == true
        || db.Database.ProviderName?.Contains("Sqlite", StringComparison.OrdinalIgnoreCase) == true
        || db.Database.ProviderName?.Contains("Npgsql", StringComparison.OrdinalIgnoreCase) == true)
    {
        await DbInitializer.SeedAsync(
            db,
            storage.StorageRoot,
            app.Configuration["Telegram:EdgeWebhookUrl"],
            app.Configuration["Telegram:EdgeCacheSecretSha256"]);
    }
}

app.UseMiddleware<GlobalExceptionMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "SolidBuilds API v1");
        c.RoutePrefix = "swagger";
    });
}

app.UseCors("FrontendPolicy");

var storageSvc = (FileStorageService)app.Services.GetRequiredService<IFileStorageService>();
var mediaPath = Path.Combine(storageSvc.StorageRoot, "Media");
var supportPath = Path.Combine(storageSvc.StorageRoot, "Support");
Directory.CreateDirectory(mediaPath);
Directory.CreateDirectory(supportPath);

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(mediaPath),
    RequestPath = "/storage/Media"
});
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(supportPath),
    RequestPath = "/storage/Support"
});

// Fallback for /storage/Media/* and /storage/Support/* stored in DB across ephemeral restarts
app.MapGet("/storage/{folder}/{**filePath}", async (string folder, string filePath, IFileStorageService storage) =>
{
    if (!string.Equals(folder, "Media", StringComparison.OrdinalIgnoreCase) &&
        !string.Equals(folder, "Support", StringComparison.OrdinalIgnoreCase))
    {
        return Results.NotFound();
    }

    var canonicalFolder = string.Equals(folder, "Media", StringComparison.OrdinalIgnoreCase) ? "Media" : "Support";
    var opened = await storage.OpenStoredFileAsync($"{canonicalFolder}/{filePath}", string.Empty, Path.GetFileName(filePath));
    if (opened is null)
        return Results.NotFound();

    return Results.Stream(opened.Value.Stream, opened.Value.ContentType);
}).AllowAnonymous();

app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<BotDetectionMiddleware>();

app.MapControllers();

app.Run();

public partial class Program { }
