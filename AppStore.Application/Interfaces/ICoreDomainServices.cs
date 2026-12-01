using AppStore.Application.Common;
using AppStore.Application.DTOs;

namespace AppStore.Application.Interfaces;

public interface ICategoryService
{
    Task<PagedResult<CategoryDto>> GetCategoriesAsync(CategoryFilterQuery query, CancellationToken ct = default);
    Task<IReadOnlyList<CategoryDto>> GetPublicCategoriesAsync(CancellationToken ct = default);
    Task<CategoryDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<CategoryDto> CreateAsync(CreateCategoryRequest request, int adminUserId, CancellationToken ct = default);
    Task<CategoryDto> UpdateAsync(int id, UpdateCategoryRequest request, int adminUserId, CancellationToken ct = default);
    Task<CategoryDto> ToggleStatusAsync(int id, bool isActive, int adminUserId, CancellationToken ct = default);
    Task DeleteAsync(int id, int adminUserId, CancellationToken ct = default);
}

public interface IApplicationService
{
    Task<PagedResult<ApplicationSummaryDto>> GetApplicationsAsync(ApplicationFilterQuery query, CancellationToken ct = default);
    Task<ApplicationDetailDto> GetByIdAsync(int id, bool includeUnpublished = false, CancellationToken ct = default);
    Task<ApplicationDetailDto> CreateAsync(CreateApplicationRequest request, int adminUserId, CancellationToken ct = default);
    Task<ApplicationDetailDto> UpdateAsync(int id, UpdateApplicationRequest request, int adminUserId, CancellationToken ct = default);
    Task<ApplicationDetailDto> ModerateStatusAsync(int id, string status, int adminUserId, CancellationToken ct = default);
    Task<ApplicationFileDto> AttachBinaryFileAsync(
        int applicationId,
        Stream stream,
        string originalFileName,
        string contentType,
        string? versionNumber,
        string? releaseNotes,
        int adminUserId,
        CancellationToken ct = default);
    Task<ApplicationVersionDto> AddVersionAsync(int applicationId, CreateApplicationVersionRequest request, int adminUserId, CancellationToken ct = default);
    Task<ApplicationScreenshotDto> AddScreenshotAsync(int applicationId, string imageUrl, string? caption, CancellationToken ct = default);
    Task RemoveScreenshotAsync(int applicationId, int screenshotId, CancellationToken ct = default);
    Task DeleteAsync(int id, int adminUserId, CancellationToken ct = default);
    Task<DownloadResponseDto> RecordDownloadAsync(int applicationId, int? userId, string? platform, CancellationToken ct = default);
    Task<(Stream Stream, string ContentType, string FileName)?> GetDownloadableFileAsync(int applicationId, int? fileId = null, CancellationToken ct = default);
}

public interface IUserService
{
    Task<PagedResult<AdminUserListItemDto>> GetUsersAsync(UserFilterQuery query, CancellationToken ct = default);
    Task<AdminUserDetailDto> GetUserDetailAsync(int userId, CancellationToken ct = default);
    Task<AdminUserListItemDto> UpdateUserStatusAsync(int userId, UpdateUserStatusRequest request, int adminUserId, CancellationToken ct = default);
}

public interface IReviewService
{
    Task<PagedResult<ReviewDto>> GetReviewsAsync(ReviewFilterQuery query, bool publicOnly = false, CancellationToken ct = default);
    Task<ApplicationRatingBreakdownDto> GetApplicationRatingBreakdownAsync(int applicationId, CancellationToken ct = default);
    Task<ReviewDto> CreateReviewAsync(CreateReviewRequest request, int userId, CancellationToken ct = default);
    Task<ReviewDto> ModerateReviewAsync(int reviewId, ModerateReviewRequest request, int adminUserId, CancellationToken ct = default);
    Task<ReviewDto> ReportReviewAsync(int reviewId, ReportReviewRequest request, CancellationToken ct = default);
    Task DeleteReviewAsync(int reviewId, int adminUserId, CancellationToken ct = default);
}

public interface ISupportService
{
    Task<PagedResult<SupportTicketDto>> GetTicketsAsync(SupportFilterQuery query, int? restrictToUserId = null, CancellationToken ct = default);
    Task<SupportTicketDetailDto> GetTicketByIdAsync(int id, int? requesterUserId, bool isAdmin, CancellationToken ct = default);
    Task<SupportTicketDetailDto> CreateTicketAsync(CreateSupportTicketRequest request, int? userId, CancellationToken ct = default);
    Task<SupportTicketReplyDto> ReplyToTicketAsync(int ticketId, ReplySupportTicketRequest request, int? userId, bool isAdmin, CancellationToken ct = default);
    Task<SupportTicketDto> UpdateTicketStatusAsync(int ticketId, UpdateSupportTicketStatusRequest request, int adminUserId, CancellationToken ct = default);
}
