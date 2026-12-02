using System.Security.Cryptography;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public class AuthService : IAuthService
{
    private readonly IUnitOfWork _uow;
    private readonly IJwtTokenService _jwt;
    private readonly IRequestContextService _ctx;
    private readonly INotificationService _notifications;
    private readonly IEmailSender _emailSender;
    private readonly ISecurityService _security;

    public AuthService(
        IUnitOfWork uow,
        IJwtTokenService jwt,
        IRequestContextService ctx,
        INotificationService notifications,
        IEmailSender emailSender,
        ISecurityService security)
    {
        _uow = uow;
        _jwt = jwt;
        _ctx = ctx;
        _notifications = notifications;
        _emailSender = emailSender;
        _security = security;
    }

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request, string? profilePictureUrl, CancellationToken ct = default)
    {
        var settingsRepo = _uow.Repository<PlatformSetting>();
        var allowReg = await settingsRepo.Query().FirstOrDefaultAsync(s => s.SettingKey == "Platform.AllowPublicRegistration", ct);
        if (allowReg is not null && string.Equals(allowReg.SettingValue, "false", StringComparison.OrdinalIgnoreCase))
            throw new ForbiddenException("Public registration is currently disabled by administrator settings.");

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var userRepo = _uow.Repository<User>();
        if (await userRepo.AnyAsync(u => u.Email.ToLower() == normalizedEmail, ct))
            throw new ConflictException("An account with this email address already exists.");

        var age = CalculateAge(request.DateOfBirth);
        if (age < 13 || age > 120)
            throw new BadRequestException("Date of birth must indicate a valid age between 13 and 120 years.");

        var roleRepo = _uow.Repository<Role>();
        var memberRole = await roleRepo.Query(false).FirstOrDefaultAsync(r => r.Name == "User", ct)
            ?? throw new InvalidOperationException("Default User role is not seeded.");

        var ip = _ctx.GetIpAddress();
        var ua = _ctx.GetUserAgent();
        var verificationToken = GenerateSecureToken();
        var now = DateTime.UtcNow;

        var user = new User
        {
            FullName = request.FullName.Trim(),
            Email = normalizedEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
            DateOfBirth = request.DateOfBirth.Date,
            Age = age,
            PhoneNumber = request.PhoneNumber.Trim(),
            Country = request.Country.Trim(),
            State = request.State.Trim(),
            City = request.City.Trim(),
            ProfilePictureUrl = profilePictureUrl,
            IsEmailVerified = false,
            EmailVerificationToken = verificationToken,
            EmailVerificationExpiresAt = now.AddHours(24),
            RegistrationIp = ip,
            LastLoginIp = ip,
            LastLoginAt = now,
            LastLoginLocation = _ctx.ApproximateLocationFromIp(ip),
            LastLoginBrowser = _ctx.ParseBrowser(ua),
            LastLoginOs = _ctx.ParseOperatingSystem(ua),
            LastLoginDevice = _ctx.ParseDeviceType(ua),
            IsActive = true,
            CreatedAt = now,
            IsSampleData = false
        };

        await userRepo.AddAsync(user, ct);
        await _uow.SaveChangesAsync(ct);

        await _uow.Repository<UserRole>().AddAsync(new UserRole
        {
            UserId = user.Id,
            RoleId = memberRole.Id,
            AssignedAt = now
        }, ct);

        await _uow.Repository<UserLoginHistory>().AddAsync(new UserLoginHistory
        {
            UserId = user.Id,
            LoginType = "User",
            IpAddress = ip,
            Browser = user.LastLoginBrowser ?? "Unknown",
            OperatingSystem = user.LastLoginOs ?? "Unknown",
            Device = user.LastLoginDevice ?? "Desktop",
            ApproximateLocation = user.LastLoginLocation ?? "Unknown",
            Success = true,
            LoggedInAt = now,
            IsSampleData = false
        }, ct);

        await _uow.SaveChangesAsync(ct);

        await _notifications.CreateNotificationAsync(
            "New User Registration",
            $"{user.FullName} ({user.City}, {user.Country}) joined SolidBuilds.",
            "System",
            "Admin",
            actionUrl: "/admin/users",
            ct: ct);

        var roles = new[] { "User" };
        var (token, expiresAt) = _jwt.GenerateToken(user, roles, false);

        return new AuthResponse
        {
            Token = token,
            ExpiresAt = expiresAt,
            User = MapProfile(user, roles),
            VerificationTokenPreview = verificationToken
        };
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default)
        => await AuthenticateAsync(request.Email, request.Password, request.RememberMe, requireAdmin: false, ct);

    public async Task<AdminOtpChallengeResponse> RequestAdminOtpAsync(AdminLoginRequest request, CancellationToken ct = default)
    {
        var normalized = request.Email.Trim().ToLowerInvariant();
        var ip = _ctx.GetIpAddress();
        if (await _security.IsLoginRateLimitedAsync(ip, normalized, _ctx.GetHeader("X-Human-Pass"), ct))
        {
            throw new TooManyRequestsException(
                "Too many failed authentication attempts detected. Complete security verification to continue.",
                new { botDetected = true, botChallengeRequired = true, eventType = "BruteForceLogin", challenge = _security.IssueHumanChallenge(ip) });
        }

        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false)
            .Include(u => u.UserRoles)
            .ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.Email.ToLower() == normalized, ct);

        if (user is null)
        {
            await _security.RecordAuthFailureAsync(ip, normalized, "/api/auth/admin-login", "Account not found", ct);
            throw new UnauthorizedException("Invalid administrator email or password.");
        }

        var ua = _ctx.GetUserAgent();
        var browser = _ctx.ParseBrowser(ua);
        var os = _ctx.ParseOperatingSystem(ua);
        var device = _ctx.ParseDeviceType(ua);
        var location = _ctx.ApproximateLocationFromIp(ip);

        if (!BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            await RecordLoginAttemptAsync(user.Id, "Admin", ip, browser, os, device, location, false, "Invalid password", ct);
            await _security.RecordAuthFailureAsync(ip, normalized, "/api/auth/admin-login", "Invalid password", ct);
            throw new UnauthorizedException("Invalid administrator email or password.");
        }

        if (!user.IsActive)
        {
            await RecordLoginAttemptAsync(user.Id, "Admin", ip, browser, os, device, location, false, "Account deactivated", ct);
            throw new ForbiddenException("Your administrator account has been deactivated.");
        }

        var roles = user.UserRoles.Select(ur => ur.Role.Name).Distinct().ToList();
        var isAdmin = roles.Any(r => r.Equals("Admin", StringComparison.OrdinalIgnoreCase));
        if (!isAdmin)
        {
            await RecordLoginAttemptAsync(user.Id, "Admin", ip, browser, os, device, location, false, "Insufficient role privileges", ct);
            throw new ForbiddenException("Administrator privileges are required to access this portal.");
        }

        var otpSetting = await _uow.Repository<PlatformSetting>().Query()
            .FirstOrDefaultAsync(s => s.SettingKey == "Auth.AdminOtpEnabled", ct);
        var otpEnabled = otpSetting is not null && string.Equals(otpSetting.SettingValue, "true", StringComparison.OrdinalIgnoreCase);

        if (!otpEnabled)
        {
            _security.ClearAuthFailures(ip, normalized);
            user.AdminOtpCode = null;
            user.AdminOtpExpiresAt = null;
            user.AdminOtpAttempts = 0;
            user.LastLoginIp = ip;
            user.LastLoginAt = DateTime.UtcNow;
            user.LastLoginBrowser = browser;
            user.LastLoginOs = os;
            user.LastLoginDevice = device;
            user.LastLoginLocation = location;
            userRepo.Update(user);

            await RecordLoginAttemptAsync(user.Id, "Admin", ip, browser, os, device, location, true, null, ct);

            var (token, tokenExpiresAt) = _jwt.GenerateToken(user, roles, request.RememberMe);
            return new AdminOtpChallengeResponse
            {
                OtpRequired = false,
                Email = user.Email,
                ExpiresAt = tokenExpiresAt,
                EmailDeliveredViaSmtp = false,
                Message = "Administrator authentication successful.",
                Auth = new AuthResponse
                {
                    Token = token,
                    ExpiresAt = tokenExpiresAt,
                    User = MapProfile(user, roles)
                }
            };
        }

        var otp = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
        var expiresAt = DateTime.UtcNow.AddMinutes(10);
        user.AdminOtpCode = BCrypt.Net.BCrypt.HashPassword(otp);
        user.AdminOtpExpiresAt = expiresAt;
        user.AdminOtpAttempts = 0;
        userRepo.Update(user);
        await _uow.SaveChangesAsync(ct);

        var sent = await _emailSender.SendEmailAsync(
            user.Email,
            "SolidBuilds Admin Sign-In OTP",
            $"Your SolidBuilds administrator one-time verification code is: {otp}\n\nThis code expires in 10 minutes.",
            ct);

        return new AdminOtpChallengeResponse
        {
            OtpRequired = true,
            Email = user.Email,
            ExpiresAt = expiresAt,
            EmailDeliveredViaSmtp = sent,
            Message = sent
                ? $"A 6-digit verification OTP has been sent to {user.Email}."
                : $"6-digit OTP generated for {user.Email}. Enter the verification code to complete sign-in.",
            OtpPreview = sent ? null : otp
        };
    }

    public async Task<AuthResponse> VerifyAdminOtpAsync(AdminVerifyOtpRequest request, CancellationToken ct = default)
    {
        var normalized = request.Email.Trim().ToLowerInvariant();
        var ip = _ctx.GetIpAddress();
        if (await _security.IsLoginRateLimitedAsync(ip, normalized, _ctx.GetHeader("X-Human-Pass"), ct))
        {
            throw new TooManyRequestsException(
                "Too many failed authentication attempts detected. Complete security verification to continue.",
                new { botDetected = true, botChallengeRequired = true, eventType = "BruteForceLogin", challenge = _security.IssueHumanChallenge(ip) });
        }

        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false)
            .Include(u => u.UserRoles)
            .ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.Email.ToLower() == normalized, ct)
            ?? throw new UnauthorizedException("Administrator account not found.");

        var roles = user.UserRoles.Select(ur => ur.Role.Name).Distinct().ToList();
        if (!roles.Any(r => r.Equals("Admin", StringComparison.OrdinalIgnoreCase)))
            throw new ForbiddenException("Administrator privileges are required.");

        var ua = _ctx.GetUserAgent();
        var browser = _ctx.ParseBrowser(ua);
        var os = _ctx.ParseOperatingSystem(ua);
        var device = _ctx.ParseDeviceType(ua);
        var location = _ctx.ApproximateLocationFromIp(ip);

        if (string.IsNullOrWhiteSpace(user.AdminOtpCode) || user.AdminOtpExpiresAt is null || user.AdminOtpExpiresAt < DateTime.UtcNow)
            throw new BadRequestException("OTP has expired or was not requested. Please request a new OTP.");

        if (user.AdminOtpAttempts >= 5)
            throw new ForbiddenException("Too many failed OTP attempts. Please sign in again to request a new OTP.");

        if (!BCrypt.Net.BCrypt.Verify(request.OtpCode.Trim(), user.AdminOtpCode))
        {
            user.AdminOtpAttempts += 1;
            userRepo.Update(user);
            await _uow.SaveChangesAsync(ct);
            await RecordLoginAttemptAsync(user.Id, "Admin", ip, browser, os, device, location, false, "Invalid OTP", ct);
            await _security.RecordAuthFailureAsync(ip, normalized, "/api/auth/admin-verify-otp", "Invalid OTP", ct);
            throw new UnauthorizedException("Invalid OTP code. Please verify and try again.");
        }

        _security.ClearAuthFailures(ip, normalized);
        user.AdminOtpCode = null;
        user.AdminOtpExpiresAt = null;
        user.AdminOtpAttempts = 0;
        user.LastLoginIp = ip;
        user.LastLoginAt = DateTime.UtcNow;
        user.LastLoginBrowser = browser;
        user.LastLoginOs = os;
        user.LastLoginDevice = device;
        user.LastLoginLocation = location;
        userRepo.Update(user);

        await RecordLoginAttemptAsync(user.Id, "Admin", ip, browser, os, device, location, true, null, ct);

        var (token, expiresAt) = _jwt.GenerateToken(user, roles, request.RememberMe);
        return new AuthResponse
        {
            Token = token,
            ExpiresAt = expiresAt,
            User = MapProfile(user, roles)
        };
    }

    private async Task<AuthResponse> AuthenticateAsync(string email, string password, bool rememberMe, bool requireAdmin, CancellationToken ct)
    {
        var normalized = email.Trim().ToLowerInvariant();
        var ip = _ctx.GetIpAddress();
        if (await _security.IsLoginRateLimitedAsync(ip, normalized, _ctx.GetHeader("X-Human-Pass"), ct))
        {
            throw new TooManyRequestsException(
                "Multiple failed login attempts detected. Please complete security verification.",
                new { botDetected = true, botChallengeRequired = true, eventType = "BruteForceLogin", challenge = _security.IssueHumanChallenge(ip) });
        }

        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false)
            .Include(u => u.UserRoles)
            .ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.Email.ToLower() == normalized, ct);

        if (user is null)
        {
            await _security.RecordAuthFailureAsync(ip, normalized, "/api/auth/login", "Account not found", ct);
            throw new UnauthorizedException("Invalid email or password.");
        }

        var ua = _ctx.GetUserAgent();
        var browser = _ctx.ParseBrowser(ua);
        var os = _ctx.ParseOperatingSystem(ua);
        var device = _ctx.ParseDeviceType(ua);
        var location = _ctx.ApproximateLocationFromIp(ip);

        if (!BCrypt.Net.BCrypt.Verify(password, user.PasswordHash))
        {
            await RecordLoginAttemptAsync(user.Id, requireAdmin ? "Admin" : "User", ip, browser, os, device, location, false, "Invalid password", ct);
            await _security.RecordAuthFailureAsync(ip, normalized, "/api/auth/login", "Invalid password", ct);
            throw new UnauthorizedException("Invalid email or password.");
        }

        if (!user.IsActive)
        {
            await RecordLoginAttemptAsync(user.Id, requireAdmin ? "Admin" : "User", ip, browser, os, device, location, false, "Account deactivated", ct);
            throw new ForbiddenException("Your account has been deactivated. Contact support for assistance.");
        }

        var roles = user.UserRoles.Select(ur => ur.Role.Name).Distinct().ToList();
        var isAdmin = roles.Any(r => r.Equals("Admin", StringComparison.OrdinalIgnoreCase));

        if (requireAdmin && !isAdmin)
        {
            await RecordLoginAttemptAsync(user.Id, "Admin", ip, browser, os, device, location, false, "Insufficient role privileges", ct);
            throw new ForbiddenException("Administrator privileges are required to access this portal.");
        }

        if (!requireAdmin && isAdmin)
        {
            // Keep admin and public sessions strictly separated without exposing admin login route
            await _security.RecordAuthFailureAsync(ip, normalized, "/api/auth/login", "Restricted role rejected", ct);
            throw new UnauthorizedException("Invalid email or password.");
        }

        _security.ClearAuthFailures(ip, normalized);
        var now = DateTime.UtcNow;
        user.LastLoginIp = ip;
        user.LastLoginAt = now;
        user.LastLoginBrowser = browser;
        user.LastLoginOs = os;
        user.LastLoginDevice = device;
        user.LastLoginLocation = location;
        userRepo.Update(user);

        await RecordLoginAttemptAsync(user.Id, requireAdmin ? "Admin" : "User", ip, browser, os, device, location, true, null, ct);

        var (token, expiresAt) = _jwt.GenerateToken(user, roles, rememberMe);
        return new AuthResponse
        {
            Token = token,
            ExpiresAt = expiresAt,
            User = MapProfile(user, roles)
        };
    }

    private async Task RecordLoginAttemptAsync(
        int userId, string loginType, string ip, string browser, string os, string device, string location, bool success, string? failureReason, CancellationToken ct)
    {
        await _uow.Repository<UserLoginHistory>().AddAsync(new UserLoginHistory
        {
            UserId = userId,
            LoginType = loginType,
            IpAddress = ip,
            Browser = browser,
            OperatingSystem = os,
            Device = device,
            ApproximateLocation = location,
            Success = success,
            FailureReason = failureReason,
            LoggedInAt = DateTime.UtcNow,
            IsSampleData = false
        }, ct);
        await _uow.SaveChangesAsync(ct);
    }

    public async Task<TokenDispatchResponse> ForgotPasswordAsync(ForgotPasswordRequest request, CancellationToken ct = default)
    {
        var normalized = request.Email.Trim().ToLowerInvariant();
        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false).FirstOrDefaultAsync(u => u.Email.ToLower() == normalized, ct);

        if (user is null)
        {
            return new TokenDispatchResponse
            {
                Message = "If an account exists for that email, a password reset token has been generated."
            };
        }

        var token = GenerateSecureToken();
        user.PasswordResetToken = token;
        user.PasswordResetExpiresAt = DateTime.UtcNow.AddHours(2);
        userRepo.Update(user);
        await _uow.SaveChangesAsync(ct);

        return new TokenDispatchResponse
        {
            Message = "Password reset token generated. Enter the verification code below to reset your password.",
            TokenPreview = token
        };
    }

    public async Task ResetPasswordAsync(ResetPasswordRequest request, CancellationToken ct = default)
    {
        var normalized = request.Email.Trim().ToLowerInvariant();
        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false).FirstOrDefaultAsync(u => u.Email.ToLower() == normalized, ct)
            ?? throw new BadRequestException("Invalid reset request.");

        if (string.IsNullOrWhiteSpace(user.PasswordResetToken) ||
            !string.Equals(user.PasswordResetToken, request.Token.Trim(), StringComparison.Ordinal) ||
            user.PasswordResetExpiresAt is null ||
            user.PasswordResetExpiresAt < DateTime.UtcNow)
        {
            throw new BadRequestException("The password reset token is invalid or has expired.");
        }

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
        user.PasswordResetToken = null;
        user.PasswordResetExpiresAt = null;
        userRepo.Update(user);
        await _uow.SaveChangesAsync(ct);
    }

    public async Task VerifyEmailAsync(VerifyEmailRequest request, CancellationToken ct = default)
    {
        var normalized = request.Email.Trim().ToLowerInvariant();
        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false).FirstOrDefaultAsync(u => u.Email.ToLower() == normalized, ct)
            ?? throw new NotFoundException("User account not found.");

        if (user.IsEmailVerified) return;

        if (string.IsNullOrWhiteSpace(user.EmailVerificationToken) ||
            !string.Equals(user.EmailVerificationToken, request.Token.Trim(), StringComparison.Ordinal) ||
            user.EmailVerificationExpiresAt < DateTime.UtcNow)
        {
            throw new BadRequestException("Email verification token is invalid or expired.");
        }

        user.IsEmailVerified = true;
        user.EmailVerificationToken = null;
        user.EmailVerificationExpiresAt = null;
        userRepo.Update(user);
        await _uow.SaveChangesAsync(ct);
    }

    public async Task<TokenDispatchResponse> ResendEmailVerificationAsync(int userId, CancellationToken ct = default)
    {
        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false).FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new NotFoundException("User account not found.");

        if (user.IsEmailVerified)
            return new TokenDispatchResponse { Message = "Email address is already verified." };

        var token = GenerateSecureToken();
        user.EmailVerificationToken = token;
        user.EmailVerificationExpiresAt = DateTime.UtcNow.AddHours(24);
        userRepo.Update(user);
        await _uow.SaveChangesAsync(ct);

        return new TokenDispatchResponse
        {
            Message = "Verification token issued. Use it to verify your email address.",
            TokenPreview = token
        };
    }

    public async Task<UserProfileDto> GetProfileAsync(int userId, CancellationToken ct = default)
    {
        var user = await _uow.Repository<User>().Query()
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new NotFoundException("User profile not found.");

        return MapProfile(user, user.UserRoles.Select(ur => ur.Role.Name).ToList());
    }

    public async Task<UserProfileDto> UpdateProfileAsync(int userId, UpdateProfileRequest request, CancellationToken ct = default)
    {
        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false)
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new NotFoundException("User profile not found.");

        var age = CalculateAge(request.DateOfBirth);
        if (age < 13 || age > 120)
            throw new BadRequestException("Date of birth must indicate a valid age between 13 and 120 years.");

        user.FullName = request.FullName.Trim();
        user.DateOfBirth = request.DateOfBirth.Date;
        user.Age = age;
        user.PhoneNumber = request.PhoneNumber.Trim();
        user.Country = request.Country.Trim();
        user.State = request.State.Trim();
        user.City = request.City.Trim();
        userRepo.Update(user);
        await _uow.SaveChangesAsync(ct);

        return MapProfile(user, user.UserRoles.Select(ur => ur.Role.Name).ToList());
    }

    public async Task<UserProfileDto> UpdateProfilePictureAsync(int userId, string profilePictureUrl, CancellationToken ct = default)
    {
        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false)
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new NotFoundException("User profile not found.");

        user.ProfilePictureUrl = profilePictureUrl;
        userRepo.Update(user);
        await _uow.SaveChangesAsync(ct);

        return MapProfile(user, user.UserRoles.Select(ur => ur.Role.Name).ToList());
    }

    public async Task ChangePasswordAsync(int userId, ChangePasswordRequest request, CancellationToken ct = default)
    {
        var userRepo = _uow.Repository<User>();
        var user = await userRepo.Query(false).FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new NotFoundException("User account not found.");

        if (!BCrypt.Net.BCrypt.Verify(request.CurrentPassword, user.PasswordHash))
            throw new BadRequestException("Current password is incorrect.");

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
        userRepo.Update(user);
        await _uow.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<UserDownloadItemDto>> GetMyDownloadsAsync(int userId, CancellationToken ct = default)
    {
        return await _uow.Repository<ApplicationDownload>().Query()
            .Include(d => d.Application)
            .Include(d => d.ApplicationVersion)
            .Where(d => d.UserId == userId)
            .OrderByDescending(d => d.DownloadedAt)
            .Take(100)
            .Select(d => new UserDownloadItemDto
            {
                Id = d.Id,
                ApplicationId = d.ApplicationId,
                ApplicationName = d.Application.Name,
                LogoUrl = d.Application.LogoUrl,
                Version = d.ApplicationVersion != null ? d.ApplicationVersion.VersionNumber : d.Application.CurrentVersion,
                Platform = d.Platform,
                DownloadedAt = d.DownloadedAt
            })
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<ReviewDto>> GetMyReviewsAsync(int userId, CancellationToken ct = default)
    {
        return await _uow.Repository<ApplicationReview>().Query()
            .Include(r => r.Application)
            .Include(r => r.User)
            .Where(r => r.UserId == userId)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new ReviewDto
            {
                Id = r.Id,
                ApplicationId = r.ApplicationId,
                ApplicationName = r.Application.Name,
                ApplicationLogoUrl = r.Application.LogoUrl,
                UserId = r.UserId,
                UserName = r.User.FullName,
                UserAvatarUrl = r.User.ProfilePictureUrl,
                Rating = r.Rating,
                Title = r.Title,
                Content = r.Content,
                Status = r.Status,
                IsReported = r.IsReported,
                ReportCount = r.ReportCount,
                ReportReason = r.ReportReason,
                ModerationNotes = r.ModerationNotes,
                CreatedAt = r.CreatedAt,
                ModeratedAt = r.ModeratedAt
            })
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<SupportTicketDto>> GetMySupportTicketsAsync(int userId, CancellationToken ct = default)
    {
        return await _uow.Repository<SupportTicket>().Query()
            .Include(t => t.Application)
            .Include(t => t.AssignedToUser)
            .Include(t => t.Replies)
            .Where(t => t.UserId == userId)
            .OrderByDescending(t => t.CreatedAt)
            .Select(t => new SupportTicketDto
            {
                Id = t.Id,
                TicketNumber = t.TicketNumber,
                UserId = t.UserId,
                Email = t.Email,
                Subject = t.Subject,
                Category = t.Category,
                Description = t.Description,
                ApplicationId = t.ApplicationId,
                ApplicationName = t.Application != null ? t.Application.Name : null,
                AttachmentUrl = t.AttachmentUrl,
                AttachmentName = t.AttachmentName,
                Status = t.Status,
                Priority = t.Priority,
                AssignedToUserId = t.AssignedToUserId,
                AssignedToName = t.AssignedToUser != null ? t.AssignedToUser.FullName : null,
                ReplyCount = t.Replies.Count(r => !r.IsInternalNote),
                CreatedAt = t.CreatedAt,
                UpdatedAt = t.UpdatedAt,
                ResolvedAt = t.ResolvedAt
            })
            .ToListAsync(ct);
    }

    private static int CalculateAge(DateTime dob)
    {
        var today = DateTime.UtcNow.Date;
        var age = today.Year - dob.Year;
        if (dob.Date > today.AddYears(-age)) age--;
        return age;
    }

    private static string GenerateSecureToken()
        => Convert.ToHexString(RandomNumberGenerator.GetBytes(6)).ToUpperInvariant();

    private static UserProfileDto MapProfile(User u, IReadOnlyList<string> roles) => new()
    {
        Id = u.Id,
        FullName = u.FullName,
        Email = u.Email,
        DateOfBirth = u.DateOfBirth,
        Age = u.Age,
        PhoneNumber = u.PhoneNumber,
        Country = u.Country,
        State = u.State,
        City = u.City,
        ProfilePictureUrl = u.ProfilePictureUrl,
        IsEmailVerified = u.IsEmailVerified,
        IsActive = u.IsActive,
        CreatedAt = u.CreatedAt,
        LastLoginAt = u.LastLoginAt,
        Roles = roles
    };
}
