using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppStore.Api.Controllers;

[ApiController]
[Route("api/categories")]
public class CategoriesController : ControllerBase
{
    private readonly ICategoryService _categories;
    private readonly IRequestContextService _ctx;

    public CategoriesController(ICategoryService categories, IRequestContextService ctx)
    {
        _categories = categories;
        _ctx = ctx;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<CategoryDto>>>> GetAll([FromQuery] CategoryFilterQuery query, CancellationToken ct)
    {
        if (!_ctx.IsAdmin()) query.IsActive = true;
        var res = await _categories.GetCategoriesAsync(query, ct);
        return Ok(ApiResponse<IReadOnlyList<CategoryDto>>.Ok(res.Items, "Categories retrieved.", res.Pagination));
    }

    [HttpGet("public")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<CategoryDto>>>> GetPublic(CancellationToken ct)
    {
        return Ok(ApiResponse<IReadOnlyList<CategoryDto>>.Ok(await _categories.GetPublicCategoriesAsync(ct)));
    }

    [HttpGet("{id:int}")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<CategoryDto>>> GetById(int id, CancellationToken ct)
    {
        return Ok(ApiResponse<CategoryDto>.Ok(await _categories.GetByIdAsync(id, ct)));
    }

    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<CategoryDto>>> Create([FromBody] CreateCategoryRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var created = await _categories.CreateAsync(request, adminId, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, ApiResponse<CategoryDto>.Ok(created, "Category created."));
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<CategoryDto>>> Update(int id, [FromBody] UpdateCategoryRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var updated = await _categories.UpdateAsync(id, request, adminId, ct);
        return Ok(ApiResponse<CategoryDto>.Ok(updated, "Category updated."));
    }

    [HttpPut("{id:int}/status")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<CategoryDto>>> ToggleStatus(int id, [FromBody] UpdateUserStatusRequest body, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var updated = await _categories.ToggleStatusAsync(id, body.IsActive, adminId, ct);
        return Ok(ApiResponse<CategoryDto>.Ok(updated, "Category status updated."));
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(int id, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        await _categories.DeleteAsync(id, adminId, ct);
        return Ok(ApiResponse<object>.Ok(new { deleted = true }, "Category deleted."));
    }
}

[ApiController]
[Route("api/users")]
[Authorize(Roles = "Admin")]
public class UsersController : ControllerBase
{
    private readonly IUserService _users;
    private readonly IRequestContextService _ctx;

    public UsersController(IUserService users, IRequestContextService ctx)
    {
        _users = users;
        _ctx = ctx;
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<AdminUserListItemDto>>>> GetAll([FromQuery] UserFilterQuery query, CancellationToken ct)
    {
        var res = await _users.GetUsersAsync(query, ct);
        return Ok(ApiResponse<IReadOnlyList<AdminUserListItemDto>>.Ok(res.Items, "Users retrieved.", res.Pagination));
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ApiResponse<AdminUserDetailDto>>> GetById(int id, CancellationToken ct)
    {
        return Ok(ApiResponse<AdminUserDetailDto>.Ok(await _users.GetUserDetailAsync(id, ct)));
    }

    [HttpPut("{id:int}/status")]
    public async Task<ActionResult<ApiResponse<AdminUserListItemDto>>> UpdateStatus(int id, [FromBody] UpdateUserStatusRequest request, CancellationToken ct)
    {
        var adminId = _ctx.GetCurrentUserId() ?? throw new UnauthorizedException();
        var updated = await _users.UpdateUserStatusAsync(id, request, adminId, ct);
        return Ok(ApiResponse<AdminUserListItemDto>.Ok(updated, "User status updated."));
    }
}
