namespace AppStore.Domain.Entities;

public class User : BaseEntity
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public DateTime DateOfBirth { get; set; }
    public int Age { get; set; }
    public string PhoneNumber { get; set; } = string.Empty;
    public string Country { get; set; } = string.Empty;
    public string State { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string? ProfilePictureUrl { get; set; }

    public bool IsEmailVerified { get; set; }
    public string? EmailVerificationToken { get; set; }
    public DateTime? EmailVerificationExpiresAt { get; set; }

    public string? PasswordResetToken { get; set; }
    public DateTime? PasswordResetExpiresAt { get; set; }

    public string? AdminOtpCode { get; set; }
    public DateTime? AdminOtpExpiresAt { get; set; }
    public int AdminOtpAttempts { get; set; }

    public string? RegistrationIp { get; set; }
    public string? LastLoginIp { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public string? LastLoginLocation { get; set; }
    public string? LastLoginDevice { get; set; }
    public string? LastLoginBrowser { get; set; }
    public string? LastLoginOs { get; set; }
    public bool IsSampleData { get; set; }

    public ICollection<UserRole> UserRoles { get; set; } = new List<UserRole>();
    public ICollection<ApplicationDownload> Downloads { get; set; } = new List<ApplicationDownload>();
    public ICollection<ApplicationReview> Reviews { get; set; } = new List<ApplicationReview>();
    public ICollection<UserLoginHistory> LoginHistories { get; set; } = new List<UserLoginHistory>();
    public ICollection<SupportTicket> SupportTickets { get; set; } = new List<SupportTicket>();
}
