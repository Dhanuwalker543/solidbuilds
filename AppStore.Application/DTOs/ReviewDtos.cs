using System.ComponentModel.DataAnnotations;
using AppStore.Application.Common;

namespace AppStore.Application.DTOs;

public class ReviewDto
{
    public int Id { get; set; }
    public int ApplicationId { get; set; }
    public string ApplicationName { get; set; } = string.Empty;
    public string? ApplicationLogoUrl { get; set; }
    public int UserId { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string? UserAvatarUrl { get; set; }
    public int Rating { get; set; }
    public string? Title { get; set; }
    public string Content { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public bool IsReported { get; set; }
    public int ReportCount { get; set; }
    public string? ReportReason { get; set; }
    public string? ModerationNotes { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ModeratedAt { get; set; }
}

public class CreateReviewRequest : IHoneypotRequest
{
    [Required]
    public int ApplicationId { get; set; }

    [Range(1, 5)]
    public int Rating { get; set; }

    [MaxLength(150)]
    public string? Title { get; set; }

    [Required, MinLength(5), MaxLength(2000)]
    public string Content { get; set; } = string.Empty;

    [MaxLength(200)]
    public string? HpWebsite { get; set; }
}

public class ModerateReviewRequest
{
    [Required]
    public string Status { get; set; } = "Approved";

    [MaxLength(500)]
    public string? ModerationNotes { get; set; }
}

public class ReportReviewRequest
{
    [Required, MaxLength(500)]
    public string Reason { get; set; } = string.Empty;
}

public class ReviewFilterQuery : PagedQuery
{
    public int? ApplicationId { get; set; }
    public int? Rating { get; set; }
    public string? Status { get; set; }
    public bool? ReportedOnly { get; set; }
}

public class RatingDistributionItemDto
{
    public int Stars { get; set; }
    public int Count { get; set; }
    public decimal Percentage { get; set; }
}

public class ApplicationRatingBreakdownDto
{
    public int ApplicationId { get; set; }
    public string ApplicationName { get; set; } = string.Empty;
    public decimal AverageRating { get; set; }
    public int TotalReviews { get; set; }
    public IReadOnlyList<RatingDistributionItemDto> Distribution { get; set; } = Array.Empty<RatingDistributionItemDto>();
}
