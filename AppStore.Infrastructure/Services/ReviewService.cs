using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public class ReviewService : IReviewService
{
    private readonly IUnitOfWork _uow;
    private readonly IRequestContextService _ctx;
    private readonly INotificationService _notifications;

    public ReviewService(IUnitOfWork uow, IRequestContextService ctx, INotificationService notifications)
    {
        _uow = uow;
        _ctx = ctx;
        _notifications = notifications;
    }

    public async Task<PagedResult<ReviewDto>> GetReviewsAsync(ReviewFilterQuery query, bool publicOnly = false, CancellationToken ct = default)
    {
        var q = _uow.Repository<ApplicationReview>().Query()
            .Include(r => r.Application)
            .Include(r => r.User)
            .AsQueryable();

        if (publicOnly)
            q = q.Where(r => r.Status == "Approved");
        else if (!string.IsNullOrWhiteSpace(query.Status))
            q = q.Where(r => r.Status == query.Status);

        if (query.ApplicationId.HasValue)
            q = q.Where(r => r.ApplicationId == query.ApplicationId.Value);

        if (query.Rating.HasValue)
            q = q.Where(r => r.Rating == query.Rating.Value);

        if (query.ReportedOnly == true)
            q = q.Where(r => r.IsReported);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(r =>
                r.Content.ToLower().Contains(s) ||
                (r.Title != null && r.Title.ToLower().Contains(s)) ||
                r.User.FullName.ToLower().Contains(s) ||
                r.Application.Name.ToLower().Contains(s));
        }

        q = query.SortOrder == "asc" ? q.OrderBy(r => r.CreatedAt) : q.OrderByDescending(r => r.CreatedAt);

        var total = await q.CountAsync(ct);
        var items = await q.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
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

        return new PagedResult<ReviewDto>
        {
            Items = items,
            Pagination = new PaginationMeta
            {
                Page = query.Page,
                PageSize = query.PageSize,
                TotalCount = total,
                TotalPages = (int)Math.Ceiling(total / (double)query.PageSize)
            }
        };
    }

    public async Task<ApplicationRatingBreakdownDto> GetApplicationRatingBreakdownAsync(int applicationId, CancellationToken ct = default)
    {
        var app = await _uow.Repository<Domain.Entities.Application>().GetByIdAsync(applicationId, ct)
            ?? throw new NotFoundException($"Application #{applicationId} not found.");

        var approvedRatings = await _uow.Repository<ApplicationReview>().Query()
            .Where(r => r.ApplicationId == applicationId && r.Status == "Approved")
            .Select(r => r.Rating)
            .ToListAsync(ct);

        var total = approvedRatings.Count;
        var avg = total == 0 ? 0m : Math.Round((decimal)approvedRatings.Average(), 2);

        var distribution = Enumerable.Range(1, 5).Reverse().Select(star =>
        {
            var count = approvedRatings.Count(x => x == star);
            return new RatingDistributionItemDto
            {
                Stars = star,
                Count = count,
                Percentage = total == 0 ? 0m : Math.Round(count * 100m / total, 1)
            };
        }).ToList();

        return new ApplicationRatingBreakdownDto
        {
            ApplicationId = app.Id,
            ApplicationName = app.Name,
            AverageRating = avg,
            TotalReviews = total,
            Distribution = distribution
        };
    }

    public async Task<ReviewDto> CreateReviewAsync(CreateReviewRequest request, int userId, CancellationToken ct = default)
    {
        var app = await _uow.Repository<Domain.Entities.Application>().Query(false)
            .FirstOrDefaultAsync(a => a.Id == request.ApplicationId && a.Status == "Published" && a.IsActive, ct)
            ?? throw new NotFoundException("Published application not found.");

        var reviewRepo = _uow.Repository<ApplicationReview>();
        if (await reviewRepo.AnyAsync(r => r.ApplicationId == request.ApplicationId && r.UserId == userId, ct))
            throw new ConflictException("You have already submitted a review for this application.");

        var requireApproval = await _uow.Repository<PlatformSetting>().Query()
            .FirstOrDefaultAsync(s => s.SettingKey == "Platform.RequireReviewApproval", ct);
        var initialStatus = requireApproval is not null && string.Equals(requireApproval.SettingValue, "true", StringComparison.OrdinalIgnoreCase)
            ? "Pending"
            : "Approved";

        var review = new ApplicationReview
        {
            ApplicationId = request.ApplicationId,
            UserId = userId,
            Rating = request.Rating,
            Title = request.Title?.Trim(),
            Content = request.Content.Trim(),
            Status = initialStatus,
            CreatedAt = DateTime.UtcNow,
            IsSampleData = false
        };

        await reviewRepo.AddAsync(review, ct);
        await _uow.SaveChangesAsync(ct);

        await RecalculateAppRatingAsync(app.Id, ct);

        var user = await _uow.Repository<User>().GetByIdAsync(userId, ct);
        await _notifications.CreateNotificationAsync(
            "New Application Review",
            $"{user?.FullName ?? "A user"} rated {app.Name} {request.Rating}/5.",
            "Review",
            "Admin",
            actionUrl: "/admin/reviews",
            ct: ct);

        return new ReviewDto
        {
            Id = review.Id,
            ApplicationId = app.Id,
            ApplicationName = app.Name,
            ApplicationLogoUrl = app.LogoUrl,
            UserId = userId,
            UserName = user?.FullName ?? "User",
            UserAvatarUrl = user?.ProfilePictureUrl,
            Rating = review.Rating,
            Title = review.Title,
            Content = review.Content,
            Status = review.Status,
            CreatedAt = review.CreatedAt
        };
    }

    public async Task<ReviewDto> ModerateReviewAsync(int reviewId, ModerateReviewRequest request, int adminUserId, CancellationToken ct = default)
    {
        if (request.Status is not ("Approved" or "Rejected" or "Flagged" or "Pending"))
            throw new BadRequestException("Invalid moderation status.");

        var repo = _uow.Repository<ApplicationReview>();
        var review = await repo.Query(false)
            .Include(r => r.Application)
            .Include(r => r.User)
            .FirstOrDefaultAsync(r => r.Id == reviewId, ct)
            ?? throw new NotFoundException($"Review #{reviewId} not found.");

        review.Status = request.Status;
        review.ModerationNotes = request.ModerationNotes?.Trim();
        review.ModeratedByUserId = adminUserId;
        review.ModeratedAt = DateTime.UtcNow;
        if (request.Status == "Approved") review.IsReported = false;

        repo.Update(review);
        await _uow.SaveChangesAsync(ct);
        await RecalculateAppRatingAsync(review.ApplicationId, ct);

        var admin = await _uow.Repository<User>().GetByIdAsync(adminUserId, ct);
        await _uow.Repository<AdminActivityLog>().AddAsync(new AdminActivityLog
        {
            AdminUserId = adminUserId,
            AdminName = admin?.FullName ?? "Administrator",
            Action = $"Review.{request.Status}",
            EntityType = "Review",
            EntityId = review.Id.ToString(),
            Details = $"Set review #{review.Id} on '{review.Application.Name}' to {request.Status}",
            IpAddress = _ctx.GetIpAddress(),
            IsSampleData = false
        }, ct);
        await _uow.SaveChangesAsync(ct);

        return MapDto(review);
    }

    public async Task<ReviewDto> ReportReviewAsync(int reviewId, ReportReviewRequest request, CancellationToken ct = default)
    {
        var repo = _uow.Repository<ApplicationReview>();
        var review = await repo.Query(false)
            .Include(r => r.Application)
            .Include(r => r.User)
            .FirstOrDefaultAsync(r => r.Id == reviewId, ct)
            ?? throw new NotFoundException($"Review #{reviewId} not found.");

        review.IsReported = true;
        review.ReportCount += 1;
        review.ReportReason = request.Reason.Trim();
        if (review.ReportCount >= 3 && review.Status == "Approved")
            review.Status = "Flagged";

        repo.Update(review);
        await _uow.SaveChangesAsync(ct);
        await RecalculateAppRatingAsync(review.ApplicationId, ct);

        await _notifications.CreateNotificationAsync(
            "Review Reported",
            $"Review #{review.Id} on {review.Application.Name} was flagged: {review.ReportReason}",
            "Review",
            "Admin",
            actionUrl: "/admin/reviews",
            ct: ct);

        return MapDto(review);
    }

    public async Task DeleteReviewAsync(int reviewId, int adminUserId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<ApplicationReview>();
        var review = await repo.GetByIdAsync(reviewId, ct) ?? throw new NotFoundException($"Review #{reviewId} not found.");
        var appId = review.ApplicationId;
        repo.Remove(review);
        await _uow.SaveChangesAsync(ct);
        await RecalculateAppRatingAsync(appId, ct);
    }

    private async Task RecalculateAppRatingAsync(int applicationId, CancellationToken ct)
    {
        var appRepo = _uow.Repository<Domain.Entities.Application>();
        var app = await appRepo.Query(false).FirstOrDefaultAsync(a => a.Id == applicationId, ct);
        if (app is null) return;

        var approved = await _uow.Repository<ApplicationReview>().Query()
            .Where(r => r.ApplicationId == applicationId && r.Status == "Approved")
            .Select(r => r.Rating)
            .ToListAsync(ct);

        app.ReviewCount = approved.Count;
        app.AverageRating = approved.Count == 0 ? 0m : Math.Round((decimal)approved.Average(), 2);
        appRepo.Update(app);
        await _uow.SaveChangesAsync(ct);
    }

    private static ReviewDto MapDto(ApplicationReview r) => new()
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
    };
}
