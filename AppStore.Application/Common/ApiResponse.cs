namespace AppStore.Application.Common;

public class PaginationMeta
{
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
    public bool HasPreviousPage => Page > 1;
    public bool HasNextPage => Page < TotalPages;
}

public class PagedResult<T>
{
    public IReadOnlyList<T> Items { get; set; } = Array.Empty<T>();
    public PaginationMeta Pagination { get; set; } = new();
}

public class ApiResponse<T>
{
    public bool Success { get; set; }
    public string Message { get; set; } = string.Empty;
    public T? Data { get; set; }
    public PaginationMeta? Pagination { get; set; }
    public IReadOnlyList<string>? Errors { get; set; }
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;

    public static ApiResponse<T> Ok(T data, string message = "Success", PaginationMeta? pagination = null) => new()
    {
        Success = true,
        Message = message,
        Data = data,
        Pagination = pagination,
        Timestamp = DateTime.UtcNow
    };

    public static ApiResponse<T> Fail(string message, IReadOnlyList<string>? errors = null, T? data = default) => new()
    {
        Success = false,
        Message = message,
        Errors = errors,
        Data = data,
        Timestamp = DateTime.UtcNow
    };
}

public class PagedQuery
{
    private int _page = 1;
    private int _pageSize = 12;

    public int Page
    {
        get => _page;
        set => _page = value < 1 ? 1 : value;
    }

    public int PageSize
    {
        get => _pageSize;
        set => _pageSize = value is < 1 or > 100 ? 12 : value;
    }

    public string? Search { get; set; }
    public string? SortBy { get; set; }
    public string? SortOrder { get; set; } = "desc";
}
