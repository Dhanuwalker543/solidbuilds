using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppStore.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly IFileStorageService _storage;
    private readonly IRequestContextService _ctx;

    public AuthController(IAuthService authService, IFileStorageService storage, IRequestContextService ctx)
    {
        _authService = authService;
        _storage = storage;
        _ctx = ctx;
    }

    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Register([FromForm] RegisterRequest request, IFormFile? profilePicture, CancellationToken ct)
    {
        string? avatarUrl = null;
        if (profilePicture is { Length: > 0 })
        {
            await using var stream = profilePicture.OpenReadStream();
            avatarUrl = await _storage.SaveMediaFileAsync(stream, profilePicture.FileName, "avatars", ct);
        }

        var result = await _authService.RegisterAsync(request, avatarUrl, ct);
        return Ok(ApiResponse<AuthResponse>.Ok(result, "Registration completed successfully."));
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        var result = await _authService.LoginAsync(request, ct);
        return Ok(ApiResponse<AuthResponse>.Ok(result, "Login successful."));
    }

    [HttpPost("admin-login")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<AdminOtpChallengeResponse>>> AdminLogin([FromBody] AdminLoginRequest request, CancellationToken ct)
    {
        var result = await _authService.RequestAdminOtpAsync(request, ct);
        return Ok(ApiResponse<AdminOtpChallengeResponse>.Ok(result, result.Message));
    }

    [HttpPost("admin-verify-otp")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> AdminVerifyOtp([FromBody] AdminVerifyOtpRequest request, CancellationToken ct)
    {
        var result = await _authService.VerifyAdminOtpAsync(request, ct);
        return Ok(ApiResponse<AuthResponse>.Ok(result, "Administrator authentication successful."));
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<TokenDispatchResponse>>> ForgotPassword([FromBody] ForgotPasswordRequest request, CancellationToken ct)
    {
        var result = await _authService.ForgotPasswordAsync(request, ct);
        return Ok(ApiResponse<TokenDispatchResponse>.Ok(result, result.Message));
    }

    [HttpPost("reset-password")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<object>>> ResetPassword([FromBody] ResetPasswordRequest request, CancellationToken ct)
    {
        await _authService.ResetPasswordAsync(request, ct);
        return Ok(ApiResponse<object>.Ok(new { reset = true }, "Password updated successfully. You may now sign in."));
    }

    [HttpPost("verify-email")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<object>>> VerifyEmail([FromBody] VerifyEmailRequest request, CancellationToken ct)
    {
        await _authService.VerifyEmailAsync(request, ct);
        return Ok(ApiResponse<object>.Ok(new { verified = true }, "Email verified successfully."));
    }

    [HttpPost("resend-verification")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<TokenDispatchResponse>>> ResendVerification(CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var result = await _authService.ResendEmailVerificationAsync(userId, ct);
        return Ok(ApiResponse<TokenDispatchResponse>.Ok(result, result.Message));
    }

    [HttpGet("profile")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<UserProfileDto>>> GetProfile(CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var profile = await _authService.GetProfileAsync(userId, ct);
        return Ok(ApiResponse<UserProfileDto>.Ok(profile));
    }

    [HttpPut("profile")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<UserProfileDto>>> UpdateProfile([FromBody] UpdateProfileRequest request, CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var profile = await _authService.UpdateProfileAsync(userId, request, ct);
        return Ok(ApiResponse<UserProfileDto>.Ok(profile, "Profile updated successfully."));
    }

    [HttpPost("profile/avatar")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<UserProfileDto>>> UploadAvatar(IFormFile file, CancellationToken ct)
    {
        if (file is null || file.Length == 0)
            throw new BadRequestException("Please select an image file.");

        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        await using var stream = file.OpenReadStream();
        var url = await _storage.SaveMediaFileAsync(stream, file.FileName, "avatars", ct);
        var profile = await _authService.UpdateProfilePictureAsync(userId, url, ct);
        return Ok(ApiResponse<UserProfileDto>.Ok(profile, "Profile picture updated."));
    }

    [HttpPost("change-password")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<object>>> ChangePassword([FromBody] ChangePasswordRequest request, CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        await _authService.ChangePasswordAsync(userId, request, ct);
        return Ok(ApiResponse<object>.Ok(new { changed = true }, "Password changed successfully."));
    }

    [HttpGet("my-downloads")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<UserDownloadItemDto>>>> MyDownloads(CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        return Ok(ApiResponse<IReadOnlyList<UserDownloadItemDto>>.Ok(await _authService.GetMyDownloadsAsync(userId, ct)));
    }

    [HttpGet("my-reviews")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ReviewDto>>>> MyReviews(CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        return Ok(ApiResponse<IReadOnlyList<ReviewDto>>.Ok(await _authService.GetMyReviewsAsync(userId, ct)));
    }

    [HttpGet("my-tickets")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SupportTicketDto>>>> MyTickets(CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        return Ok(ApiResponse<IReadOnlyList<SupportTicketDto>>.Ok(await _authService.GetMySupportTicketsAsync(userId, ct)));
    }
}
