using AppStore.Application.DTOs;
using AppStore.Domain.Entities;

namespace AppStore.Application.Interfaces;

public interface IJwtTokenService
{
    (string Token, DateTime ExpiresAt) GenerateToken(User user, IEnumerable<string> roles, bool rememberMe = false);
}

public interface IRequestContextService
{
    string GetIpAddress();
    string GetUserAgent();
    string ParseBrowser(string userAgent);
    string ParseOperatingSystem(string userAgent);
    string ParseDeviceType(string userAgent);
    string ApproximateLocationFromIp(string ipAddress);
    int? GetCurrentUserId();
    string? GetCurrentUserEmail();
    string? GetHeader(string headerName);
    bool IsAdmin();
}

public interface IFileStorageService
{
    Task<(string RelativePath, string StoredFileName, long SizeBytes, string Sha256Hash)> SaveApplicationBinaryAsync(
        Stream stream, string originalFileName, string contentType, CancellationToken ct = default);
    Task<string> SaveMediaFileAsync(Stream stream, string originalFileName, string folder, CancellationToken ct = default);
    Task<string?> ExtractLogoFromApkAsync(Stream apkStream, string originalFileName, CancellationToken ct = default);
    Task<string> SaveSupportAttachmentAsync(Stream stream, string originalFileName, CancellationToken ct = default);
    Task<(Stream Stream, string ContentType, string FileName)?> OpenStoredFileAsync(string relativePath, string contentType, string downloadFileName);
    void DeleteStoredFileIfExists(string? relativePath);
    bool IsAllowedApplicationExtension(string fileName);
    bool IsAllowedImageExtension(string fileName);
}

public interface IEmailSender
{
    Task<bool> SendEmailAsync(string toEmail, string subject, string plainTextBody, CancellationToken ct = default);
    Task<(bool Sent, string Diagnostic)> SendDetailedEmailAsync(string toEmail, string subject, string plainTextBody, CancellationToken ct = default);
}

public interface IAuthService
{
    Task<AuthResponse> RegisterAsync(RegisterRequest request, string? profilePictureUrl, CancellationToken ct = default);
    Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default);
    Task<AdminOtpChallengeResponse> RequestAdminOtpAsync(AdminLoginRequest request, CancellationToken ct = default);
    Task<AuthResponse> VerifyAdminOtpAsync(AdminVerifyOtpRequest request, CancellationToken ct = default);
    Task<TokenDispatchResponse> ForgotPasswordAsync(ForgotPasswordRequest request, CancellationToken ct = default);
    Task ResetPasswordAsync(ResetPasswordRequest request, CancellationToken ct = default);
    Task VerifyEmailAsync(VerifyEmailRequest request, CancellationToken ct = default);
    Task<TokenDispatchResponse> ResendEmailVerificationAsync(int userId, CancellationToken ct = default);
    Task<UserProfileDto> GetProfileAsync(int userId, CancellationToken ct = default);
    Task<UserProfileDto> UpdateProfileAsync(int userId, UpdateProfileRequest request, CancellationToken ct = default);
    Task<UserProfileDto> UpdateProfilePictureAsync(int userId, string profilePictureUrl, CancellationToken ct = default);
    Task ChangePasswordAsync(int userId, ChangePasswordRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<UserDownloadItemDto>> GetMyDownloadsAsync(int userId, CancellationToken ct = default);
    Task<IReadOnlyList<ReviewDto>> GetMyReviewsAsync(int userId, CancellationToken ct = default);
    Task<IReadOnlyList<SupportTicketDto>> GetMySupportTicketsAsync(int userId, CancellationToken ct = default);
}
