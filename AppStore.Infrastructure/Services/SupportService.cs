using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public class SupportService : ISupportService
{
    private readonly IUnitOfWork _uow;
    private readonly IRequestContextService _ctx;
    private readonly INotificationService _notifications;

    public SupportService(IUnitOfWork uow, IRequestContextService ctx, INotificationService notifications)
    {
        _uow = uow;
        _ctx = ctx;
        _notifications = notifications;
    }

    public async Task<PagedResult<SupportTicketDto>> GetTicketsAsync(SupportFilterQuery query, int? restrictToUserId = null, CancellationToken ct = default)
    {
        var q = _uow.Repository<SupportTicket>().Query()
            .Include(t => t.User)
            .Include(t => t.Application)
            .Include(t => t.AssignedToUser)
            .Include(t => t.Replies)
            .AsQueryable();

        if (restrictToUserId.HasValue)
            q = q.Where(t => t.UserId == restrictToUserId.Value);

        if (!string.IsNullOrWhiteSpace(query.Status))
            q = q.Where(t => t.Status == query.Status);

        if (!string.IsNullOrWhiteSpace(query.Category))
            q = q.Where(t => t.Category == query.Category);

        if (!string.IsNullOrWhiteSpace(query.Priority))
            q = q.Where(t => t.Priority == query.Priority);

        if (query.ApplicationId.HasValue)
            q = q.Where(t => t.ApplicationId == query.ApplicationId.Value);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(t =>
                t.TicketNumber.ToLower().Contains(s) ||
                t.Subject.ToLower().Contains(s) ||
                t.Email.ToLower().Contains(s) ||
                t.Description.ToLower().Contains(s));
        }

        q = query.SortOrder == "asc" ? q.OrderBy(t => t.CreatedAt) : q.OrderByDescending(t => t.CreatedAt);

        var total = await q.CountAsync(ct);
        var items = await q.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .Select(t => new SupportTicketDto
            {
                Id = t.Id,
                TicketNumber = t.TicketNumber,
                UserId = t.UserId,
                UserName = t.User != null ? t.User.FullName : null,
                Email = t.Email,
                Subject = t.Subject,
                Category = t.Category,
                Description = t.Description,
                ApplicationId = t.ApplicationId,
                ApplicationName = t.Application != null ? t.Application.Name : null,
                AttachmentUrl = t.AttachmentUrl,
                AttachmentName = t.AttachmentName,
                Status = t.Status,
                Priority = t.Priority,
                AssignedToUserId = t.AssignedToUserId,
                AssignedToName = t.AssignedToUser != null ? t.AssignedToUser.FullName : null,
                ReplyCount = restrictToUserId.HasValue ? t.Replies.Count(r => !r.IsInternalNote) : t.Replies.Count,
                CreatedAt = t.CreatedAt,
                UpdatedAt = t.UpdatedAt,
                ResolvedAt = t.ResolvedAt
            })
            .ToListAsync(ct);

        return new PagedResult<SupportTicketDto>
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

    public async Task<SupportTicketDetailDto> GetTicketByIdAsync(int id, int? requesterUserId, bool isAdmin, CancellationToken ct = default)
    {
        var t = await _uow.Repository<SupportTicket>().Query()
            .Include(x => x.User)
            .Include(x => x.Application)
            .Include(x => x.AssignedToUser)
            .Include(x => x.Replies.OrderBy(r => r.CreatedAt))
            .FirstOrDefaultAsync(x => x.Id == id, ct)
            ?? throw new NotFoundException($"Support ticket #{id} not found.");

        if (!isAdmin && (!requesterUserId.HasValue || t.UserId != requesterUserId.Value))
            throw new ForbiddenException("You cannot view another user's support ticket.");

        return new SupportTicketDetailDto
        {
            Id = t.Id,
            TicketNumber = t.TicketNumber,
            UserId = t.UserId,
            UserName = t.User?.FullName,
            Email = t.Email,
            Subject = t.Subject,
            Category = t.Category,
            Description = t.Description,
            ApplicationId = t.ApplicationId,
            ApplicationName = t.Application?.Name,
            AttachmentUrl = t.AttachmentUrl,
            AttachmentName = t.AttachmentName,
            Status = t.Status,
            Priority = t.Priority,
            AssignedToUserId = t.AssignedToUserId,
            AssignedToName = t.AssignedToUser?.FullName,
            ReplyCount = isAdmin ? t.Replies.Count : t.Replies.Count(r => !r.IsInternalNote),
            CreatedAt = t.CreatedAt,
            UpdatedAt = t.UpdatedAt,
            ResolvedAt = t.ResolvedAt,
            Replies = t.Replies
                .Where(r => isAdmin || !r.IsInternalNote)
                .OrderBy(r => r.CreatedAt)
                .Select(r => new SupportTicketReplyDto
                {
                    Id = r.Id,
                    SupportTicketId = r.SupportTicketId,
                    AuthorUserId = r.AuthorUserId,
                    AuthorName = r.AuthorName,
                    AuthorRole = r.AuthorRole,
                    Message = r.Message,
                    IsInternalNote = r.IsInternalNote,
                    AttachmentUrl = r.AttachmentUrl,
                    CreatedAt = r.CreatedAt
                })
                .ToList()
        };
    }

    public async Task<SupportTicketDetailDto> CreateTicketAsync(CreateSupportTicketRequest request, int? userId, CancellationToken ct = default)
    {
        var ticketRepo = _uow.Repository<SupportTicket>();
        var count = await ticketRepo.CountAsync(ct: ct);
        var ticketNumber = $"SUP-{DateTime.UtcNow.Year}-{(count + 1):D4}";

        var ticket = new SupportTicket
        {
            TicketNumber = ticketNumber,
            UserId = userId,
            Email = request.Email.Trim(),
            Subject = request.Subject.Trim(),
            Category = request.Category.Trim(),
            Description = request.Description.Trim(),
            ApplicationId = request.ApplicationId,
            AttachmentUrl = request.AttachmentUrl,
            AttachmentName = request.AttachmentName,
            Status = "Open",
            Priority = request.Category is "Bug Report" or "Download Problem" ? "High" : "Medium",
            CreatedAt = DateTime.UtcNow,
            IsSampleData = false
        };

        await ticketRepo.AddAsync(ticket, ct);
        await _uow.SaveChangesAsync(ct);

        await _notifications.CreateNotificationAsync(
            $"New Support Ticket {ticket.TicketNumber}",
            $"{ticket.Category}: {ticket.Subject}",
            "Support",
            "Admin",
            actionUrl: "/admin/support",
            ct: ct);

        return await GetTicketByIdAsync(ticket.Id, userId, isAdmin: true, ct);
    }

    public async Task<SupportTicketReplyDto> ReplyToTicketAsync(int ticketId, ReplySupportTicketRequest request, int? userId, bool isAdmin, CancellationToken ct = default)
    {
        var ticketRepo = _uow.Repository<SupportTicket>();
        var ticket = await ticketRepo.Query(false).FirstOrDefaultAsync(t => t.Id == ticketId, ct)
            ?? throw new NotFoundException($"Support ticket #{ticketId} not found.");

        if (!isAdmin && (!userId.HasValue || ticket.UserId != userId.Value))
            throw new ForbiddenException("You do not have access to reply to this ticket.");

        if (!isAdmin && request.IsInternalNote)
            throw new ForbiddenException("Only administrators can create internal notes.");

        var author = userId.HasValue ? await _uow.Repository<User>().GetByIdAsync(userId.Value, ct) : null;
        var reply = new SupportTicketReply
        {
            SupportTicketId = ticketId,
            AuthorUserId = userId,
            AuthorName = author?.FullName ?? ticket.Email,
            AuthorRole = isAdmin ? "Admin" : "User",
            Message = request.Message.Trim(),
            IsInternalNote = isAdmin && request.IsInternalNote,
            CreatedAt = DateTime.UtcNow
        };

        await _uow.Repository<SupportTicketReply>().AddAsync(reply, ct);

        if (isAdmin && !string.IsNullOrWhiteSpace(request.UpdateStatus))
        {
            ticket.Status = ValidateTicketStatus(request.UpdateStatus);
            if (ticket.Status == "Resolved") ticket.ResolvedAt = DateTime.UtcNow;
        }
        else if (isAdmin && !reply.IsInternalNote && ticket.Status == "Open")
        {
            ticket.Status = "Waiting for Response";
        }
        else if (!isAdmin && ticket.Status == "Waiting for Response")
        {
            ticket.Status = "In Progress";
        }

        ticketRepo.Update(ticket);
        await _uow.SaveChangesAsync(ct);

        return new SupportTicketReplyDto
        {
            Id = reply.Id,
            SupportTicketId = reply.SupportTicketId,
            AuthorUserId = reply.AuthorUserId,
            AuthorName = reply.AuthorName,
            AuthorRole = reply.AuthorRole,
            Message = reply.Message,
            IsInternalNote = reply.IsInternalNote,
            CreatedAt = reply.CreatedAt
        };
    }

    public async Task<SupportTicketDto> UpdateTicketStatusAsync(int ticketId, UpdateSupportTicketStatusRequest request, int adminUserId, CancellationToken ct = default)
    {
        var repo = _uow.Repository<SupportTicket>();
        var ticket = await repo.Query(false)
            .Include(t => t.User)
            .Include(t => t.Application)
            .Include(t => t.AssignedToUser)
            .Include(t => t.Replies)
            .FirstOrDefaultAsync(t => t.Id == ticketId, ct)
            ?? throw new NotFoundException($"Support ticket #{ticketId} not found.");

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            ticket.Status = ValidateTicketStatus(request.Status);
            if (ticket.Status == "Resolved") ticket.ResolvedAt ??= DateTime.UtcNow;
        }

        if (!string.IsNullOrWhiteSpace(request.Priority))
            ticket.Priority = ValidatePriority(request.Priority);

        if (request.AssignedToUserId.HasValue)
            ticket.AssignedToUserId = request.AssignedToUserId.Value == 0 ? null : request.AssignedToUserId.Value;

        repo.Update(ticket);
        await _uow.SaveChangesAsync(ct);

        var admin = await _uow.Repository<User>().GetByIdAsync(adminUserId, ct);
        await _uow.Repository<AdminActivityLog>().AddAsync(new AdminActivityLog
        {
            AdminUserId = adminUserId,
            AdminName = admin?.FullName ?? "Administrator",
            Action = "SupportTicket.Updated",
            EntityType = "SupportTicket",
            EntityId = ticket.TicketNumber,
            Details = $"Updated {ticket.TicketNumber}: Status={ticket.Status}, Priority={ticket.Priority}",
            IpAddress = _ctx.GetIpAddress(),
            IsSampleData = false
        }, ct);
        await _uow.SaveChangesAsync(ct);

        var assignedUser = ticket.AssignedToUserId.HasValue ? await _uow.Repository<User>().GetByIdAsync(ticket.AssignedToUserId.Value, ct) : null;

        return new SupportTicketDto
        {
            Id = ticket.Id,
            TicketNumber = ticket.TicketNumber,
            UserId = ticket.UserId,
            UserName = ticket.User?.FullName,
            Email = ticket.Email,
            Subject = ticket.Subject,
            Category = ticket.Category,
            Description = ticket.Description,
            ApplicationId = ticket.ApplicationId,
            ApplicationName = ticket.Application?.Name,
            AttachmentUrl = ticket.AttachmentUrl,
            AttachmentName = ticket.AttachmentName,
            Status = ticket.Status,
            Priority = ticket.Priority,
            AssignedToUserId = ticket.AssignedToUserId,
            AssignedToName = assignedUser?.FullName,
            ReplyCount = ticket.Replies.Count,
            CreatedAt = ticket.CreatedAt,
            UpdatedAt = ticket.UpdatedAt,
            ResolvedAt = ticket.ResolvedAt
        };
    }

    private static string ValidateTicketStatus(string status) => status switch
    {
        "Open" or "In Progress" or "Waiting for Response" or "Resolved" or "Closed" => status,
        _ => throw new BadRequestException($"Invalid ticket status '{status}'.")
    };

    private static string ValidatePriority(string priority) => priority switch
    {
        "Low" or "Medium" or "High" or "Critical" => priority,
        _ => throw new BadRequestException($"Invalid priority '{priority}'.")
    };
}
