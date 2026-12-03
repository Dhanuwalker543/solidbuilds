using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppStore.Api.Controllers;

[ApiController]
[Route("api/applications")]
public class ApplicationsController : ControllerBase
{
    private readonly IApplicationService _apps;
    private readonly IRequestContextService _ctx;

    public ApplicationsController(IApplicationService apps, IRequestContextService ctx)
    {
        _apps = apps;
        _ctx = ctx;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ApplicationSummaryDto>>>> GetAll([FromQuery] ApplicationFilterQuery query, CancellationToken ct)
    {
        if (!_ctx.IsAdmin()) query.PublicOnly = true;
        var result = await _apps.GetApplicationsAsync(query, ct);
        return Ok(ApiResponse<IReadOnlyList<ApplicationSummaryDto>>.Ok(result.Items, "Applications retrieved.", result.Pagination));
    }

    [HttpGet("{id:int}")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<ApplicationDetailDto>>> GetById(int id, CancellationToken ct)
    {
        var detail = await _apps.GetByIdAsync(id, includeUnpublished: _ctx.IsAdmin(), ct);
        return Ok(ApiResponse<ApplicationDetailDto>.Ok(detail));
    }

    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<ApplicationDetailDto>>> Create([FromBody] CreateApplicationRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var created = await _apps.CreateAsync(request, adminId, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, ApiResponse<ApplicationDetailDto>.Ok(created, "Application created."));
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<ApplicationDetailDto>>> Update(int id, [FromBody] UpdateApplicationRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var updated = await _apps.UpdateAsync(id, request, adminId, ct);
        return Ok(ApiResponse<ApplicationDetailDto>.Ok(updated, "Application updated."));
    }

    [HttpPut("{id:int}/moderate")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<ApplicationDetailDto>>> Moderate(int id, [FromBody] ModerateApplicationRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var updated = await _apps.ModerateStatusAsync(id, request.Status, adminId, ct);
        return Ok(ApiResponse<ApplicationDetailDto>.Ok(updated, $"Application status updated to {request.Status}."));
    }

    [HttpPost("{id:int}/upload")]
    [Authorize(Roles = "Admin")]
    [RequestSizeLimit(260L * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 260L * 1024 * 1024)]
    public async Task<ActionResult<ApiResponse<ApplicationFileDto>>> UploadPackage(
        int id, IFormFile file, [FromForm] string? versionNumber, [FromForm] string? releaseNotes, CancellationToken ct)
    {
        if (file is null || file.Length == 0)
            throw new BadRequestException("Please provide an application package file.");

        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        await using var stream = file.OpenReadStream();
        var result = await _apps.AttachBinaryFileAsync(id, stream, file.FileName, file.ContentType, versionNumber, releaseNotes, adminId, ct);
        return Ok(ApiResponse<ApplicationFileDto>.Ok(result, "Application package uploaded and integrity checksum recorded."));
    }

    [HttpPost("{id:int}/versions")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<ApplicationVersionDto>>> AddVersion(int id, [FromBody] CreateApplicationVersionRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var ver = await _apps.AddVersionAsync(id, request, adminId, ct);
        return Ok(ApiResponse<ApplicationVersionDto>.Ok(ver, "Version published."));
    }

    [HttpPost("{id:int}/screenshots")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<ApplicationScreenshotDto>>> AddScreenshot(
        int id, [FromBody] ApplicationScreenshotDto payload, CancellationToken ct)
    {
        var shot = await _apps.AddScreenshotAsync(id, payload.ImageUrl, payload.Caption, ct);
        return Ok(ApiResponse<ApplicationScreenshotDto>.Ok(shot, "Screenshot attached."));
    }

    [HttpDelete("{id:int}/screenshots/{screenshotId:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> RemoveScreenshot(int id, int screenshotId, CancellationToken ct)
    {
        await _apps.RemoveScreenshotAsync(id, screenshotId, ct);
        return Ok(ApiResponse<object>.Ok(new { removed = true }, "Screenshot removed."));
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(int id, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        await _apps.DeleteAsync(id, adminId, ct);
        return Ok(ApiResponse<object>.Ok(new { deleted = true }, "Application deleted."));
    }

    [HttpPost("{id:int}/download")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<DownloadResponseDto>>> RecordDownload(int id, [FromQuery] string? platform, CancellationToken ct)
    {
        var userId = _ctx.GetCurrentUserId();
        var result = await _apps.RecordDownloadAsync(id, userId, platform, ct);
        return Ok(ApiResponse<DownloadResponseDto>.Ok(result, "Download initialized."));
    }

    [HttpGet("{id:int}/file")]
    [AllowAnonymous]
    public async Task<IActionResult> DownloadFile(int id, [FromQuery] int? fileId, CancellationToken ct)
    {
        var fileResult = await _apps.GetDownloadableFileAsync(id, fileId, ct);
        if (fileResult is null)
            return NotFound(ApiResponse<object>.Fail("Application package binary not found on storage."));

        return File(fileResult.Value.Stream, fileResult.Value.ContentType, fileResult.Value.FileName);
    }
}
