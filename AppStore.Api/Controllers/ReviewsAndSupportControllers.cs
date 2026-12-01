using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppStore.Api.Controllers;

[ApiController]
[Route("api/reviews")]
public class ReviewsController : ControllerBase
{
    private readonly IReviewService _reviews;
    private readonly IRequestContextService _ctx;

    public ReviewsController(IReviewService reviews, IRequestContextService ctx)
    {
        _reviews = reviews;
        _ctx = ctx;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ReviewDto>>>> GetAll([FromQuery] ReviewFilterQuery query, CancellationToken ct)
    {
        var publicOnly = !_ctx.IsAdmin();
        var res = await _reviews.GetReviewsAsync(query, publicOnly, ct);
        return Ok(ApiResponse<IReadOnlyList<ReviewDto>>.Ok(res.Items, "Reviews retrieved.", res.Pagination));
    }

    [HttpGet("application/{applicationId:int}/breakdown")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<ApplicationRatingBreakdownDto>>> GetBreakdown(int applicationId, CancellationToken ct)
    {
        return Ok(ApiResponse<ApplicationRatingBreakdownDto>.Ok(await _reviews.GetApplicationRatingBreakdownAsync(applicationId, ct)));
    }

    [HttpPost]
    [Authorize]
    public async Task<ActionResult<ApiResponse<ReviewDto>>> Create([FromBody] CreateReviewRequest request, CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var created = await _reviews.CreateReviewAsync(request, userId, ct);
        return Ok(ApiResponse<ReviewDto>.Ok(created, "Review submitted successfully."));
    }

    [HttpPut("{id:int}/moderate")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<ReviewDto>>> Moderate(int id, [FromBody] ModerateReviewRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var updated = await _reviews.ModerateReviewAsync(id, request, adminId, ct);
        return Ok(ApiResponse<ReviewDto>.Ok(updated, "Review moderation updated."));
    }

    [HttpPost("{id:int}/report")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<ReviewDto>>> Report(int id, [FromBody] ReportReviewRequest request, CancellationToken ct)
    {
        var updated = await _reviews.ReportReviewAsync(id, request, ct);
        return Ok(ApiResponse<ReviewDto>.Ok(updated, "Review reported for moderator inspection."));
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(int id, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        await _reviews.DeleteReviewAsync(id, adminId, ct);
        return Ok(ApiResponse<object>.Ok(new { deleted = true }, "Review deleted."));
    }
}

[ApiController]
[Route("api/support")]
public class SupportController : ControllerBase
{
    private readonly ISupportService _support;
    private readonly IFileStorageService _storage;
    private readonly IRequestContextService _ctx;

    public SupportController(ISupportService support, IFileStorageService storage, IRequestContextService ctx)
    {
        _support = support;
        _storage = storage;
        _ctx = ctx;
    }

    [HttpGet]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SupportTicketDto>>>> GetAll([FromQuery] SupportFilterQuery query, CancellationToken ct)
    {
        var res = await _support.GetTicketsAsync(query, null, ct);
        return Ok(ApiResponse<IReadOnlyList<SupportTicketDto>>.Ok(res.Items, "Support queries retrieved.", res.Pagination));
    }

    [HttpGet("my")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SupportTicketDto>>>> GetMine([FromQuery] SupportFilterQuery query, CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var res = await _support.GetTicketsAsync(query, userId, ct);
        return Ok(ApiResponse<IReadOnlyList<SupportTicketDto>>.Ok(res.Items, "Your support tickets retrieved.", res.Pagination));
    }

    [HttpGet("{id:int}")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<SupportTicketDetailDto>>> GetById(int id, CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId();
        var detail = await _support.GetTicketByIdAsync(id, userId, _ctx.IsAdmin(), ct);
        return Ok(ApiResponse<SupportTicketDetailDto>.Ok(detail));
    }

    [HttpPost]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<SupportTicketDetailDto>>> Create([FromBody] CreateSupportTicketRequest request, CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId();
        var created = await _support.CreateTicketAsync(request, userId, ct);
        return Ok(ApiResponse<SupportTicketDetailDto>.Ok(created, $"Support ticket {created.TicketNumber} created."));
    }

    [HttpPost("upload-attachment")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<object>>> UploadAttachment(IFormFile file, CancellationToken ct)
    {
        if (file is null || file.Length == 0)
            throw new BadRequestException("No file uploaded.");

        await using var stream = file.OpenReadStream();
        var url = await _storage.SaveSupportAttachmentAsync(stream, file.FileName, ct);
        return Ok(ApiResponse<object>.Ok(new { url, fileName = file.FileName }, "Attachment uploaded."));
    }

    [HttpPost("{id:int}/reply")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<SupportTicketReplyDto>>> Reply(int id, [FromBody] ReplySupportTicketRequest request, CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId();
        var reply = await _support.ReplyToTicketAsync(id, request, userId, _ctx.IsAdmin(), ct);
        return Ok(ApiResponse<SupportTicketReplyDto>.Ok(reply, "Reply posted."));
    }

    [HttpPut("{id:int}/status")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<SupportTicketDto>>> UpdateStatus(int id, [FromBody] UpdateSupportTicketStatusRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var updated = await _support.UpdateTicketStatusAsync(id, request, adminId, ct);
        return Ok(ApiResponse<SupportTicketDto>.Ok(updated, "Ticket updated."));
    }
}
