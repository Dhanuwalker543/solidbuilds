namespace AppStore.Domain.Entities;

public class SupportTicket : BaseEntity
{
    public string TicketNumber { get; set; } = string.Empty;
    public int? UserId { get; set; }
    public User? User { get; set; }

    public string Email { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    /// <summary>Issue, Bug Report, Application Request, Feature Request, General Query, Download Problem</summary>
    public string Category { get; set; } = "General Query";
    public string Description { get; set; } = string.Empty;

    public int? ApplicationId { get; set; }
    public Application? Application { get; set; }

    public string? AttachmentUrl { get; set; }
    public string? AttachmentName { get; set; }

    /// <summary>Open, In Progress, Waiting for Response, Resolved, Closed</summary>
    public string Status { get; set; } = "Open";
    /// <summary>Low, Medium, High, Critical</summary>
    public string Priority { get; set; } = "Medium";

    public int? AssignedToUserId { get; set; }
    public User? AssignedToUser { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public bool IsSampleData { get; set; }

    public ICollection<SupportTicketReply> Replies { get; set; } = new List<SupportTicketReply>();
}

public class SupportTicketReply : BaseEntity
{
    public int SupportTicketId { get; set; }
    public SupportTicket SupportTicket { get; set; } = null!;

    public int? AuthorUserId { get; set; }
    public User? AuthorUser { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public string AuthorRole { get; set; } = "User";
    public string Message { get; set; } = string.Empty;
    public bool IsInternalNote { get; set; }
    public string? AttachmentUrl { get; set; }
}
