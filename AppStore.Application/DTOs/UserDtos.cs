using System.ComponentModel.DataAnnotations;
using AppStore.Application.Common;

namespace AppStore.Application.DTOs;

public class AdminUserListItemDto
{
    public int Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public int Age { get; set; }
    public string PhoneNumber { get; set; } = string.Empty;
    public string Country { get; set; } = string.Empty;
    public string State { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string? ProfilePictureUrl { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public bool IsActive { get; set; }
    public bool IsEmailVerified { get; set; }
    public IReadOnlyList<string> Roles { get; set; } = Array.Empty<string>();
    public int TotalDownloads { get; set; }
    public int TotalReviews { get; set; }
    public int TotalTickets { get; set; }
}

public class UserLoginHistoryDto
{
    public int Id { get; set; }
    public string LoginType { get; set; } = string.Empty;
    public string IpAddress { get; set; } = string.Empty;
    public string Browser { get; set; } = string.Empty;
    public string OperatingSystem { get; set; } = string.Empty;
    public string Device { get; set; } = string.Empty;
    public string ApproximateLocation { get; set; } = string.Empty;
    public bool Success { get; set; }
    public string? FailureReason { get; set; }
    public DateTime LoggedInAt { get; set; }
}

public class UserDownloadItemDto
{
    public int Id { get; set; }
    public int ApplicationId { get; set; }
    public string ApplicationName { get; set; } = string.Empty;
    public string? LogoUrl { get; set; }
    public string Version { get; set; } = string.Empty;
    public string? Platform { get; set; }
    public DateTime DownloadedAt { get; set; }
}

public class AdminUserDetailDto : AdminUserListItemDto
{
    public DateTime DateOfBirth { get; set; }
    public string? RegistrationIp { get; set; }
    public string? LastLoginIp { get; set; }
    public string? LastLoginLocation { get; set; }
    public string? LastLoginDevice { get; set; }
    public string? LastLoginBrowser { get; set; }
    public string? LastLoginOs { get; set; }
    public string PrivacyDisclosure { get; set; } =
        "IP-derived telemetry and session metadata are collected solely for security auditing and aggregate diagnostics.";
    public IReadOnlyList<UserLoginHistoryDto> LoginHistory { get; set; } = Array.Empty<UserLoginHistoryDto>();
    public IReadOnlyList<UserDownloadItemDto> DownloadHistory { get; set; } = Array.Empty<UserDownloadItemDto>();
    public IReadOnlyList<ReviewDto> Reviews { get; set; } = Array.Empty<ReviewDto>();
    public IReadOnlyList<SupportTicketDto> SupportTickets { get; set; } = Array.Empty<SupportTicketDto>();
}

public class UpdateUserStatusRequest
{
    [Required]
    public bool IsActive { get; set; }
    public string? Reason { get; set; }
}

public class UserFilterQuery : PagedQuery
{
    public bool? IsActive { get; set; }
    public bool? IsEmailVerified { get; set; }
    public string? Country { get; set; }
    public string? Role { get; set; }
}
