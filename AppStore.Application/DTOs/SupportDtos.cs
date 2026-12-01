using System.ComponentModel.DataAnnotations;
using AppStore.Application.Common;

namespace AppStore.Application.DTOs;

public class SupportTicketDto
{
    public int Id { get; set; }
    public string TicketNumber { get; set; } = string.Empty;
    public int? UserId { get; set; }
    public string? UserName { get; set; }
    public string Email { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public int? ApplicationId { get; set; }
    public string? ApplicationName { get; set; }
    public string? AttachmentUrl { get; set; }
    public string? AttachmentName { get; set; }
    public string Status { get; set; } = string.Empty;
    public string Priority { get; set; } = string.Empty;
    public int? AssignedToUserId { get; set; }
    public string? AssignedToName { get; set; }
    public int ReplyCount { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public DateTime? ResolvedAt { get; set; }
}

public class SupportTicketReplyDto
{
    public int Id { get; set; }
    public int SupportTicketId { get; set; }
    public int? AuthorUserId { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public string AuthorRole { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public bool IsInternalNote { get; set; }
    public string? AttachmentUrl { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class SupportTicketDetailDto : SupportTicketDto
{
    public IReadOnlyList<SupportTicketReplyDto> Replies { get; set; } = Array.Empty<SupportTicketReplyDto>();
}

public class CreateSupportTicketRequest : IHoneypotRequest
{
    [Required, EmailAddress, MaxLength(180)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Subject { get; set; } = string.Empty;

    [Required, MaxLength(60)]
    public string Category { get; set; } = "General Query";

    [Required, MinLength(10)]
    public string Description { get; set; } = string.Empty;

    public int? ApplicationId { get; set; }

    [MaxLength(500)]
    public string? AttachmentUrl { get; set; }

    [MaxLength(255)]
    public string? AttachmentName { get; set; }

    [MaxLength(200)]
    public string? HpWebsite { get; set; }
}

public class ReplySupportTicketRequest
{
    [Required, MinLength(2)]
    public string Message { get; set; } = string.Empty;

    public bool IsInternalNote { get; set; }
    public string? UpdateStatus { get; set; }
}

public class UpdateSupportTicketStatusRequest
{
    public string? Status { get; set; }
    public string? Priority { get; set; }
    public int? AssignedToUserId { get; set; }
}

public class SupportFilterQuery : PagedQuery
{
    public string? Status { get; set; }
    public string? Category { get; set; }
    public string? Priority { get; set; }
    public int? ApplicationId { get; set; }
}
