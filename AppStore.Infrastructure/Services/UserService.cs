using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public class UserService : IUserService
{
    private readonly IUnitOfWork _uow;
    private readonly IRequestContextService _ctx;

    public UserService(IUnitOfWork uow, IRequestContextService ctx)
    {
        _uow = uow;
        _ctx = ctx;
    }

    public async Task<PagedResult<AdminUserListItemDto>> GetUsersAsync(UserFilterQuery query, CancellationToken ct = default)
    {
        var q = _uow.Repository<User>().Query()
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .Include(u => u.Downloads)
            .Include(u => u.Reviews)
            .Include(u => u.SupportTickets)
            .AsQueryable();

        if (query.IsActive.HasValue)
            q = q.Where(u => u.IsActive == query.IsActive.Value);

        if (query.IsEmailVerified.HasValue)
            q = q.Where(u => u.IsEmailVerified == query.IsEmailVerified.Value);

        if (!string.IsNullOrWhiteSpace(query.Country))
        {
            var c = query.Country.Trim().ToLower();
            q = q.Where(u => u.Country.ToLower() == c);
        }

        if (!string.IsNullOrWhiteSpace(query.Role))
        {
            var role = query.Role.Trim().ToLower();
            q = q.Where(u => u.UserRoles.Any(ur => ur.Role.Name.ToLower() == role));
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(u =>
                u.FullName.ToLower().Contains(s) ||
                u.Email.ToLower().Contains(s) ||
                u.Country.ToLower().Contains(s) ||
                u.City.ToLower().Contains(s));
        }

        q = (query.SortBy?.ToLowerInvariant()) switch
        {
            "name" => query.SortOrder == "asc" ? q.OrderBy(u => u.FullName) : q.OrderByDescending(u => u.FullName),
            "lastlogin" => query.SortOrder == "asc" ? q.OrderBy(u => u.LastLoginAt) : q.OrderByDescending(u => u.LastLoginAt),
            _ => query.SortOrder == "asc" ? q.OrderBy(u => u.CreatedAt) : q.OrderByDescending(u => u.CreatedAt)
        };

        var total = await q.CountAsync(ct);
        var items = await q.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .Select(u => new AdminUserListItemDto
            {
                Id = u.Id,
                FullName = u.FullName,
                Email = u.Email,
                Age = u.Age,
                PhoneNumber = u.PhoneNumber,
                Country = u.Country,
                State = u.State,
                City = u.City,
                ProfilePictureUrl = u.ProfilePictureUrl,
                CreatedAt = u.CreatedAt,
                LastLoginAt = u.LastLoginAt,
                IsActive = u.IsActive,
                IsEmailVerified = u.IsEmailVerified,
                Roles = u.UserRoles.Select(ur => ur.Role.Name).ToList(),
                TotalDownloads = u.Downloads.Count,
                TotalReviews = u.Reviews.Count,
                TotalTickets = u.SupportTickets.Count
            })
            .ToListAsync(ct);

        return new PagedResult<AdminUserListItemDto>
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

    public async Task<AdminUserDetailDto> GetUserDetailAsync(int userId, CancellationToken ct = default)
    {
        var u = await _uow.Repository<User>().Query()
            .Include(x => x.UserRoles).ThenInclude(ur => ur.Role)
            .Include(x => x.LoginHistories)
            .Include(x => x.Downloads).ThenInclude(d => d.Application)
            .Include(x => x.Downloads).ThenInclude(d => d.ApplicationVersion)
            .Include(x => x.Reviews).ThenInclude(r => r.Application)
            .Include(x => x.SupportTickets).ThenInclude(t => t.Application)
            .Include(x => x.SupportTickets).ThenInclude(t => t.Replies)
            .FirstOrDefaultAsync(x => x.Id == userId, ct)
            ?? throw new NotFoundException($"User #{userId} not found.");

        return new AdminUserDetailDto
        {
            Id = u.Id,
            FullName = u.FullName,
            Email = u.Email,
            DateOfBirth = u.DateOfBirth,
            Age = u.Age,
            PhoneNumber = u.PhoneNumber,
            Country = u.Country,
            State = u.State,
            City = u.City,
            ProfilePictureUrl = u.ProfilePictureUrl,
            CreatedAt = u.CreatedAt,
            LastLoginAt = u.LastLoginAt,
            IsActive = u.IsActive,
            IsEmailVerified = u.IsEmailVerified,
            Roles = u.UserRoles.Select(ur => ur.Role.Name).ToList(),
            TotalDownloads = u.Downloads.Count,
            TotalReviews = u.Reviews.Count,
            TotalTickets = u.SupportTickets.Count,
            RegistrationIp = MaskIpForPrivacy(u.RegistrationIp),
            LastLoginIp = MaskIpForPrivacy(u.LastLoginIp),
            LastLoginLocation = u.LastLoginLocation,
            LastLoginDevice = u.LastLoginDevice,
            LastLoginBrowser = u.LastLoginBrowser,
            LastLoginOs = u.LastLoginOs,
            LoginHistory = u.LoginHistories.OrderByDescending(l => l.LoggedInAt).Take(25).Select(l => new UserLoginHistoryDto
            {
                Id = l.Id,
                LoginType = l.LoginType,
                IpAddress = MaskIpForPrivacy(l.IpAddress) ?? "N/A",
                Browser = l.Browser,
                OperatingSystem = l.OperatingSystem,
                Device = l.Device,
                ApproximateLocation = l.ApproximateLocation,
                Success = l.Success,
                FailureReason = l.FailureReason,
                LoggedInAt = l.LoggedInAt
            }).ToList(),
            DownloadHistory = u.Downloads.OrderByDescending(d => d.DownloadedAt).Take(50).Select(d => new UserDownloadItemDto
            {
                Id = d.Id,
                ApplicationId = d.ApplicationId,
                ApplicationName = d.Application.Name,
                LogoUrl = d.Application.LogoUrl,
                Version = d.ApplicationVersion?.VersionNumber ?? d.Application.CurrentVersion,
                Platform = d.Platform,
                DownloadedAt = d.DownloadedAt
            }).ToList(),
            Reviews = u.Reviews.OrderByDescending(r => r.CreatedAt).Select(r => new ReviewDto
            {
                Id = r.Id,
                ApplicationId = r.ApplicationId,
                ApplicationName = r.Application.Name,
                ApplicationLogoUrl = r.Application.LogoUrl,
                UserId = r.UserId,
                UserName = u.FullName,
                Rating = r.Rating,
                Title = r.Title,
                Content = r.Content,
                Status = r.Status,
                IsReported = r.IsReported,
                ReportCount = r.ReportCount,
                CreatedAt = r.CreatedAt
            }).ToList(),
            SupportTickets = u.SupportTickets.OrderByDescending(t => t.CreatedAt).Select(t => new SupportTicketDto
            {
                Id = t.Id,
                TicketNumber = t.TicketNumber,
                UserId = t.UserId,
                Email = t.Email,
                Subject = t.Subject,
                Category = t.Category,
                Description = t.Description,
                ApplicationId = t.ApplicationId,
                ApplicationName = t.Application?.Name,
                Status = t.Status,
                Priority = t.Priority,
                ReplyCount = t.Replies.Count,
                CreatedAt = t.CreatedAt,
                ResolvedAt = t.ResolvedAt
            }).ToList()
        };
    }

    public async Task<AdminUserListItemDto> UpdateUserStatusAsync(int userId, UpdateUserStatusRequest request, int adminUserId, CancellationToken ct = default)
    {
        if (userId == adminUserId && !request.IsActive)
            throw new BadRequestException("Administrators cannot deactivate their own active session account.");

        var repo = _uow.Repository<User>();
        var user = await repo.Query(false)
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .Include(u => u.Downloads)
            .Include(u => u.Reviews)
            .Include(u => u.SupportTickets)
            .FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new NotFoundException($"User #{userId} not found.");

        user.IsActive = request.IsActive;
        repo.Update(user);
        await _uow.SaveChangesAsync(ct);

        var admin = await repo.GetByIdAsync(adminUserId, ct);
        await _uow.Repository<AdminActivityLog>().AddAsync(new AdminActivityLog
        {
            AdminUserId = adminUserId,
            AdminName = admin?.FullName ?? "Administrator",
            Action = request.IsActive ? "User.Activated" : "User.Deactivated",
            EntityType = "User",
            EntityId = user.Id.ToString(),
            Details = $"Updated account status for {user.Email} to {(request.IsActive ? "Active" : "Inactive")}. {request.Reason}",
            IpAddress = _ctx.GetIpAddress(),
            IsSampleData = false
        }, ct);
        await _uow.SaveChangesAsync(ct);

        return new AdminUserListItemDto
        {
            Id = user.Id,
            FullName = user.FullName,
            Email = user.Email,
            Age = user.Age,
            PhoneNumber = user.PhoneNumber,
            Country = user.Country,
            State = user.State,
            City = user.City,
            ProfilePictureUrl = user.ProfilePictureUrl,
            CreatedAt = user.CreatedAt,
            LastLoginAt = user.LastLoginAt,
            IsActive = user.IsActive,
            IsEmailVerified = user.IsEmailVerified,
            Roles = user.UserRoles.Select(ur => ur.Role.Name).ToList(),
            TotalDownloads = user.Downloads.Count,
            TotalReviews = user.Reviews.Count,
            TotalTickets = user.SupportTickets.Count
        };
    }

    private static string? MaskIpForPrivacy(string? ip)
    {
        if (string.IsNullOrWhiteSpace(ip)) return ip;
        var parts = ip.Split('.');
        return parts.Length == 4 ? $"{parts[0]}.{parts[1]}.***.{parts[3]}" : ip;
    }
}
