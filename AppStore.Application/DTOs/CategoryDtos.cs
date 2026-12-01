using System.ComponentModel.DataAnnotations;
using AppStore.Application.Common;

namespace AppStore.Application.DTOs;

public class CategoryDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Icon { get; set; } = string.Empty;
    public string? ImageUrl { get; set; }
    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
    public int ApplicationCount { get; set; }
    public long TotalDownloads { get; set; }
}

public class CreateCategoryRequest
{
    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(500)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(100)]
    public string Icon { get; set; } = "grid";

    [MaxLength(500)]
    public string? ImageUrl { get; set; }

    public int DisplayOrder { get; set; } = 1;
    public bool IsActive { get; set; } = true;
}

public class UpdateCategoryRequest : CreateCategoryRequest { }

public class CategoryFilterQuery : PagedQuery
{
    public bool? IsActive { get; set; }
    public bool IncludeEmpty { get; set; } = true;
}
