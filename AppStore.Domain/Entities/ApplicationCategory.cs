namespace AppStore.Domain.Entities;

public class ApplicationCategory : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Icon { get; set; } = "grid";
    public string? ImageUrl { get; set; }
    public int DisplayOrder { get; set; }
    public bool IsSampleData { get; set; }

    public ICollection<Application> Applications { get; set; } = new List<Application>();
}
