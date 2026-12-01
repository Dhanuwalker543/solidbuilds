using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public class CategoryService : ICategoryService
{
    private readonly IUnitOfWork _uow;
    private readonly IRequestContextService _ctx;

    public CategoryService(IUnitOfWork uow, IRequestContextService ctx)
    {
        _uow = uow;
        _ctx = ctx;
    }

    public async Task<PagedResult<CategoryDto>> GetCategoriesAsync(CategoryFilterQuery query, CancellationToken ct = default)
    {
        var q = _uow.Repository<ApplicationCategory>().Query()
            .Include(c => c.Applications)
            .AsQueryable();

        if (query.IsActive.HasValue)
            q = q.Where(c => c.IsActive == query.IsActive.Value);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(c => c.Name.ToLower().Contains(s) || c.Description.ToLower().Contains(s));
        }

        if (!query.IncludeEmpty)
            q = q.Where(c => c.Applications.Any(a => a.Status == "Published" && a.IsActive));

        q = (query.SortBy?.ToLowerInvariant()) switch
        {
            "name" => query.SortOrder == "asc" ? q.OrderBy(c => c.Name) : q.OrderByDescending(c => c.Name),
            "created" => query.SortOrder == "asc" ? q.OrderBy(c => c.CreatedAt) : q.OrderByDescending(c => c.CreatedAt),
            _ => query.SortOrder == "desc" ? q.OrderByDescending(c => c.DisplayOrder) : q.OrderBy(c => c.DisplayOrder).ThenBy(c => c.Name)
        };

        var total = await q.CountAsync(ct);
        var items = await q.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .Select(c => new CategoryDto
            {
                Id = c.Id,
                Name = c.Name,
                Slug = c.Slug,
                Description = c.Description,
                Icon = c.Icon,
                ImageUrl = c.ImageUrl,
                DisplayOrder = c.DisplayOrder,
                IsActive = c.IsActive,
                CreatedAt = c.CreatedAt,
                ApplicationCount = c.Applications.Count(a => a.Status == "Published" && a.IsActive),
                TotalDownloads = c.Applications.Sum(a => a.TotalDownloads)
            })
            .ToListAsync(ct);

        return new PagedResult<CategoryDto>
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

    public async Task<IReadOnlyList<CategoryDto>> GetPublicCategoriesAsync(CancellationToken ct = default)
    {
        return await _uow.Repository<ApplicationCategory>().Query()
            .Include(c => c.Applications)
            .Where(c => c.IsActive)
            .OrderBy(c => c.DisplayOrder)
            .ThenBy(c => c.Name)
            .Select(c => new CategoryDto
            {
                Id = c.Id,
                Name = c.Name,
                Slug = c.Slug,
                Description = c.Description,
                Icon = c.Icon,
                ImageUrl = c.ImageUrl,
                DisplayOrder = c.DisplayOrder,
                IsActive = c.IsActive,
                CreatedAt = c.CreatedAt,
                ApplicationCount = c.Applications.Count(a => a.Status == "Published" && a.IsActive),
                TotalDownloads = c.Applications.Where(a => a.Status == "Published").Sum(a => a.TotalDownloads)
            })
            .ToListAsync(ct);
    }

    public async Task<CategoryDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var c = await _uow.Repository<ApplicationCategory>().Query()
            .Include(x => x.Applications)
            .FirstOrDefaultAsync(x => x.Id == id, ct)
            ?? throw new NotFoundException($"Category #{id} not found.");

        return MapDto(c);
    }

    public async Task<CategoryDto> CreateAsync(CreateCategoryRequest request, int adminUserId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<ApplicationCategory>();
        var name = request.Name.Trim();
        var slug = Slugify(name);

        if (await repo.AnyAsync(c => c.Name.ToLower() == name.ToLower() || c.Slug == slug, ct))
            throw new ConflictException($"Category '{name}' already exists.");

        var entity = new ApplicationCategory
        {
            Name = name,
            Slug = slug,
            Description = request.Description.Trim(),
            Icon = string.IsNullOrWhiteSpace(request.Icon) ? "grid" : request.Icon.Trim(),
            ImageUrl = request.ImageUrl,
            DisplayOrder = request.DisplayOrder,
            IsActive = request.IsActive,
            CreatedAt = DateTime.UtcNow,
            IsSampleData = false
        };

        await repo.AddAsync(entity, ct);
        await _uow.SaveChangesAsync(ct);

        await LogAdminAsync(adminUserId, "Category.Created", entity.Id.ToString(), $"Created category '{entity.Name}'", ct);
        return MapDto(entity);
    }

    public async Task<CategoryDto> UpdateAsync(int id, UpdateCategoryRequest request, int adminUserId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<ApplicationCategory>();
        var entity = await repo.Query(false).Include(c => c.Applications).FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new NotFoundException($"Category #{id} not found.");

        var name = request.Name.Trim();
        var slug = Slugify(name);

        if (await repo.AnyAsync(c => c.Id != id && (c.Name.ToLower() == name.ToLower() || c.Slug == slug), ct))
            throw new ConflictException($"Another category named '{name}' already exists.");

        entity.Name = name;
        entity.Slug = slug;
        entity.Description = request.Description.Trim();
        entity.Icon = string.IsNullOrWhiteSpace(request.Icon) ? entity.Icon : request.Icon.Trim();
        entity.ImageUrl = request.ImageUrl ?? entity.ImageUrl;
        entity.DisplayOrder = request.DisplayOrder;
        entity.IsActive = request.IsActive;
        repo.Update(entity);
        await _uow.SaveChangesAsync(ct);

        await LogAdminAsync(adminUserId, "Category.Updated", entity.Id.ToString(), $"Updated category '{entity.Name}'", ct);
        return MapDto(entity);
    }

    public async Task<CategoryDto> ToggleStatusAsync(int id, bool isActive, int adminUserId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<ApplicationCategory>();
        var entity = await repo.Query(false).Include(c => c.Applications).FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new NotFoundException($"Category #{id} not found.");

        entity.IsActive = isActive;
        repo.Update(entity);
        await _uow.SaveChangesAsync(ct);

        await LogAdminAsync(adminUserId, isActive ? "Category.Activated" : "Category.Deactivated", entity.Id.ToString(), $"Set category '{entity.Name}' active={isActive}", ct);
        return MapDto(entity);
    }

    public async Task DeleteAsync(int id, int adminUserId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<ApplicationCategory>();
        var entity = await repo.Query(false).Include(c => c.Applications).FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new NotFoundException($"Category #{id} not found.");

        if (entity.Applications.Any())
            throw new ConflictException("Cannot delete a category that still contains applications. Reassign or remove its applications first.");

        repo.Remove(entity);
        await _uow.SaveChangesAsync(ct);
        await LogAdminAsync(adminUserId, "Category.Deleted", id.ToString(), $"Deleted category '{entity.Name}'", ct);
    }

    private async Task LogAdminAsync(int adminUserId, string action, string entityId, string details, CancellationToken ct)
    {
        var admin = await _uow.Repository<User>().GetByIdAsync(adminUserId, ct);
        await _uow.Repository<AdminActivityLog>().AddAsync(new AdminActivityLog
        {
            AdminUserId = adminUserId,
            AdminName = admin?.FullName ?? "Administrator",
            Action = action,
            EntityType = "Category",
            EntityId = entityId,
            Details = details,
            IpAddress = _ctx.GetIpAddress(),
            IsSampleData = false
        }, ct);
        await _uow.SaveChangesAsync(ct);
    }

    private static CategoryDto MapDto(ApplicationCategory c) => new()
    {
        Id = c.Id,
        Name = c.Name,
        Slug = c.Slug,
        Description = c.Description,
        Icon = c.Icon,
        ImageUrl = c.ImageUrl,
        DisplayOrder = c.DisplayOrder,
        IsActive = c.IsActive,
        CreatedAt = c.CreatedAt,
        ApplicationCount = c.Applications.Count(a => a.Status == "Published" && a.IsActive),
        TotalDownloads = c.Applications.Sum(a => a.TotalDownloads)
    };

    private static string Slugify(string value)
    {
        var clean = new string(value.ToLowerInvariant().Select(ch => char.IsLetterOrDigit(ch) ? ch : '-').ToArray());
        while (clean.Contains("--")) clean = clean.Replace("--", "-");
        return clean.Trim('-');
    }
}
