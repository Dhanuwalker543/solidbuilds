using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text.Json;
using AppStore.Application.Common;
using AppStore.Application.DTOs;
using AppStore.Application.Exceptions;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using AppStore.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Services;

public sealed class SecurityStateTracker
{
    private readonly ConcurrentDictionary<string, List<DateTime>> _windows = new();
    private readonly ConcurrentDictionary<string, DateTime> _notificationCooldowns = new();
    private readonly ConcurrentDictionary<string, (string Ip, int Answer, DateTime ExpiresAt)> _challenges = new();
    private readonly ConcurrentDictionary<string, (string Ip, DateTime ExpiresAt)> _humanPasses = new();

    public int IncrementAndCount(string key, TimeSpan window)
    {
        var now = DateTime.UtcNow;
        var cutoff = now - window;
        var list = _windows.GetOrAdd(key, _ => new List<DateTime>());
        lock (list)
        {
            list.RemoveAll(t => t < cutoff);
            list.Add(now);
            return list.Count;
        }
    }

    public int PeekCount(string key, TimeSpan window)
    {
        if (!_windows.TryGetValue(key, out var list))
            return 0;

        var cutoff = DateTime.UtcNow - window;
        lock (list)
        {
            list.RemoveAll(t => t < cutoff);
            return list.Count;
        }
    }

    public void ClearKey(string key) => _windows.TryRemove(key, out _);

    public bool TryClaimCooldown(string key, TimeSpan cooldown)
    {
        var now = DateTime.UtcNow;
        if (_notificationCooldowns.TryGetValue(key, out var nextAllowed) && nextAllowed > now)
            return false;

        _notificationCooldowns[key] = now + cooldown;
        return true;
    }

    public BotChallengePayloadDto IssueChallenge(string ipAddress)
    {
        CleanupExpiredChallenges();
        var a = RandomNumberGenerator.GetInt32(2, 10);
        var b = RandomNumberGenerator.GetInt32(2, 10);
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        _challenges[token] = (ipAddress, a + b, DateTime.UtcNow.AddMinutes(5));
        return new BotChallengePayloadDto
        {
            ChallengeToken = token,
            Prompt = $"Security Check: What is {a} + {b}?"
        };
    }

    public BotChallengeVerifiedDto? VerifyChallenge(string challengeToken, string answerText, string ipAddress)
    {
        if (string.IsNullOrWhiteSpace(challengeToken) || !int.TryParse(answerText.Trim(), out var numericAnswer))
            return null;

        if (!_challenges.TryRemove(challengeToken, out var stored))
            return null;

        if (stored.ExpiresAt < DateTime.UtcNow || !string.Equals(stored.Ip, ipAddress, StringComparison.OrdinalIgnoreCase))
            return null;

        if (stored.Answer != numericAnswer)
            return null;

        var passToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
        var expiresAt = DateTime.UtcNow.AddMinutes(30);
        _humanPasses[passToken] = (ipAddress, expiresAt);
        return new BotChallengeVerifiedDto
        {
            PassToken = passToken,
            ExpiresAt = expiresAt
        };
    }

    public bool HasValidHumanPass(string? passToken, string ipAddress)
    {
        if (string.IsNullOrWhiteSpace(passToken)) return false;
        if (!_humanPasses.TryGetValue(passToken, out var pass)) return false;

        if (pass.ExpiresAt < DateTime.UtcNow)
        {
            _humanPasses.TryRemove(passToken, out _);
            return false;
        }

        return string.Equals(pass.Ip, ipAddress, StringComparison.OrdinalIgnoreCase);
    }

    private void CleanupExpiredChallenges()
    {
        var now = DateTime.UtcNow;
        foreach (var kv in _challenges)
        {
            if (kv.Value.ExpiresAt < now)
                _challenges.TryRemove(kv.Key, out _);
        }
    }
}

public class SecurityService : ISecurityService
{
    private static readonly string[] ProbePathFragments =
    {
        "/wp-admin", "/wp-login", "/wp-content", "/.env", "/.git", "/phpmyadmin",
        "/xmlrpc.php", "/cgi-bin", "/etc/passwd", "/actuator/env", "../", "..%2f", "/admin/config.php"
    };

    private static readonly string[] ExploitPayloadFragments =
    {
        "<script", "javascript:", "union select", "union all select", "xp_cmdshell",
        "benchmark(", "sleep(", "' or '1'='1", "\" or \"1\"=\"1"
    };

    private static readonly string[] CriticalScannerAgents =
    {
        "sqlmap", "nikto", "nessus", "acunetix", "havij", "dirbuster", "gobuster", "masscan", "zgrab", "nmap"
    };

    private static readonly string[] AutomatedScriptAgents =
    {
        "python-requests", "scrapy", "go-http-client", "curl/", "wget/", "libwww-perl", "httpclient"
    };

    private readonly AppStoreDbContext _db;
    private readonly SecurityStateTracker _tracker;
    private readonly IRequestContextService _ctx;
    private readonly INotificationService _notifications;

    public SecurityService(
        AppStoreDbContext db,
        SecurityStateTracker tracker,
        IRequestContextService ctx,
        INotificationService notifications)
    {
        _db = db;
        _tracker = tracker;
        _ctx = ctx;
        _notifications = notifications;
    }

    public async Task<BotInspectionResult> InspectIncomingRequestAsync(BotInspectionInput input, CancellationToken ct = default)
    {
        var pathLower = (input.Path ?? "/").ToLowerInvariant();
        if (pathLower.StartsWith("/storage") || pathLower.StartsWith("/swagger") || pathLower.StartsWith("/favicon") || pathLower.StartsWith("/api/telegram/webhook"))
            return Allow();

        // Always exempt authenticated Admin API management routes from self-lockout
        if (input.IsAuthenticatedAdmin && (pathLower.StartsWith("/api/security") || pathLower.StartsWith("/api/analytics") || pathLower.StartsWith("/api/reports")))
            return Allow();

        var now = DateTime.UtcNow;

        // 1. Enforce active Blocked IP rules
        var activeBlock = await _db.BlockedIpRules
            .FirstOrDefaultAsync(b => b.IsActive && b.IpAddress == input.IpAddress && (b.ExpiresAt == null || b.ExpiresAt > now), ct);
        if (activeBlock is not null && !input.IsAuthenticatedAdmin)
        {
            activeBlock.HitCount += 1;
            activeBlock.LastHitAt = now;
            await _db.SaveChangesAsync(ct);

            if (_tracker.TryClaimCooldown($"blocklog:{input.IpAddress}", TimeSpan.FromMinutes(1)))
            {
                await RecordSecurityEventInternalAsync(
                    eventType: "BlockedIpAttempt",
                    severity: "High",
                    riskScore: 95,
                    actionTaken: "Blocked",
                    ipAddress: input.IpAddress,
                    userAgent: input.UserAgent,
                    method: input.Method,
                    path: input.Path,
                    userId: input.UserId,
                    targetEmail: null,
                    signals: new[] { $"Matched active block rule: {activeBlock.Reason}" },
                    details: $"Intercepted request from blocked IP {input.IpAddress}.",
                    ct: ct);
            }

            return new BotInspectionResult(true, false, 403, "Access blocked due to suspicious activity policy.", "BlockedIpAttempt", 95, null);
        }

        var settings = await LoadSettingsAsync(ct);
        if (!settings.Enabled)
            return Allow();

        // 2. Check honeypot HTTP header trap
        if (!string.IsNullOrWhiteSpace(input.HoneypotHeaderValue))
        {
            await RecordHoneypotHitAsync(input.IpAddress, input.Path, null, input.HoneypotHeaderValue, ct);
            return new BotInspectionResult(true, false, 403, "Automated form trap triggered. Request rejected.", "HoneypotTriggered", 95, null);
        }

        // 3. Exploit / Vulnerability Scanner Probe Check (applies universally except authenticated admins querying normal endpoints)
        var rawTarget = $"{input.Path}{input.QueryString}".ToLowerInvariant();
        var uaLower = (input.UserAgent ?? string.Empty).ToLowerInvariant();
        var matchedSignals = new List<string>();

        if (!input.IsAuthenticatedAdmin)
        {
            if (ProbePathFragments.Any(f => rawTarget.Contains(f)))
                matchedSignals.Add($"Scanner probe path matched ({input.Path})");

            if (ExploitPayloadFragments.Any(f => rawTarget.Contains(f)))
                matchedSignals.Add("Suspicious injection or script payload detected in URL/query");

            var scannerUa = CriticalScannerAgents.FirstOrDefault(s => uaLower.Contains(s));
            if (scannerUa is not null)
                matchedSignals.Add($"Known security scanner user-agent ({scannerUa})");
        }

        if (matchedSignals.Count > 0)
        {
            await RecordIncidentAndMaybeAutoBlockAsync(
                settings,
                eventType: "ExploitProbe",
                severity: "Critical",
                riskScore: 92,
                actionTaken: "Blocked",
                ipAddress: input.IpAddress,
                userAgent: input.UserAgent,
                method: input.Method,
                path: input.Path,
                userId: input.UserId,
                targetEmail: null,
                signals: matchedSignals,
                details: $"Blocked probe attempt against {input.Path}.",
                ct: ct);

            return new BotInspectionResult(true, false, 403, "Suspicious request signature blocked by security policy.", "ExploitProbe", 92, null);
        }

        if (input.IsAuthenticatedAdmin || pathLower.StartsWith("/api/security/challenge"))
            return Allow();

        var hasHumanPass = _tracker.HasValidHumanPass(input.HumanPassToken, input.IpAddress);
        var isSensitiveWrite = IsSensitiveWriteEndpoint(input.Method, pathLower);

        // 4. Client behavioral signals on browser-submitted write/auth endpoints
        if (isSensitiveWrite && !hasHumanPass && !string.IsNullOrWhiteSpace(input.ClientSignalsHeader))
        {
            var timingFlags = EvaluateClientSignals(input.ClientSignalsHeader);
            if (timingFlags.Count > 0)
            {
                var action = settings.ChallengeEnabled ? "Challenged" : "Blocked";
                await RecordSecurityEventInternalAsync(
                    eventType: "FormTimingAnomaly",
                    severity: "High",
                    riskScore: 78,
                    actionTaken: action,
                    ipAddress: input.IpAddress,
                    userAgent: input.UserAgent,
                    method: input.Method,
                    path: input.Path,
                    userId: input.UserId,
                    targetEmail: null,
                    signals: timingFlags,
                    details: $"Anomalous automated form timing detected on {input.Path}.",
                    ct: ct);

                await CreateThrottledAdminAlertAsync("FormTimingAnomaly", input.IpAddress, "High", $"Bot-like zero-interaction submission detected on {input.Path}.", ct);

                var challenge = settings.ChallengeEnabled ? _tracker.IssueChallenge(input.IpAddress) : null;
                return new BotInspectionResult(
                    IsBlocked: true,
                    RequireChallenge: settings.ChallengeEnabled,
                    HttpStatusCode: settings.ChallengeEnabled ? 429 : 403,
                    Message: settings.ChallengeEnabled
                        ? "Suspicious automated behavior detected. Please complete the quick security check."
                        : "Automated submission rejected by security policy.",
                    EventType: "FormTimingAnomaly",
                    RiskScore: 78,
                    Challenge: challenge);
            }
        }

        // 5. Automated HTTP script/scraper clients hitting write or download endpoints
        var scriptUa = AutomatedScriptAgents.FirstOrDefault(s => uaLower.Contains(s));
        if (isSensitiveWrite && scriptUa is not null && !hasHumanPass)
        {
            var scriptHits = _tracker.IncrementAndCount($"script:{input.IpAddress}", TimeSpan.FromSeconds(60));
            if (scriptHits >= 2 || pathLower.Contains("/auth/register") || pathLower.Contains("/support") || pathLower.Contains("/coffee/donations"))
            {
                var action = settings.ChallengeEnabled ? "Challenged" : "Blocked";
                await RecordSecurityEventInternalAsync(
                    eventType: "AutomatedScraper",
                    severity: "High",
                    riskScore: 80,
                    actionTaken: action,
                    ipAddress: input.IpAddress,
                    userAgent: input.UserAgent,
                    method: input.Method,
                    path: input.Path,
                    userId: input.UserId,
                    targetEmail: null,
                    signals: new[] { $"Automated client signature ({scriptUa})", $"Endpoint: {input.Path}" },
                    details: $"Automated tool ({scriptUa}) attempted sensitive action on {input.Path}.",
                    ct: ct);

                await CreateThrottledAdminAlertAsync("AutomatedScraper", input.IpAddress, "High", $"Automated HTTP client ({scriptUa}) detected on {input.Path}.", ct);

                var challenge = settings.ChallengeEnabled ? _tracker.IssueChallenge(input.IpAddress) : null;
                return new BotInspectionResult(
                    true,
                    settings.ChallengeEnabled,
                    settings.ChallengeEnabled ? 429 : 403,
                    settings.ChallengeEnabled
                        ? "Automated client detected. Please complete verification to continue."
                        : "Automated requests are not permitted for this operation.",
                    "AutomatedScraper",
                    80,
                    challenge);
            }
        }

        // 6. Sliding-window rate limiting (global & sensitive write bursts)
        var globalHits = _tracker.IncrementAndCount($"rpm:{input.IpAddress}", TimeSpan.FromMinutes(1));
        var writeHits = isSensitiveWrite ? _tracker.IncrementAndCount($"write:{input.IpAddress}", TimeSpan.FromMinutes(1)) : 0;

        if (!hasHumanPass && (globalHits > settings.MaxRequestsPerMinute || writeHits > 25))
        {
            var limitSignals = new List<string>();
            if (globalHits > settings.MaxRequestsPerMinute)
                limitSignals.Add($"Global request burst: {globalHits}/{settings.MaxRequestsPerMinute} rpm");
            if (writeHits > 25)
                limitSignals.Add($"Sensitive POST burst: {writeHits}/25 per minute");

            await RecordSecurityEventInternalAsync(
                eventType: "RateLimitExceeded",
                severity: "High",
                riskScore: 76,
                actionTaken: "RateLimited",
                ipAddress: input.IpAddress,
                userAgent: input.UserAgent,
                method: input.Method,
                path: input.Path,
                userId: input.UserId,
                targetEmail: null,
                signals: limitSignals,
                details: $"High request velocity from {input.IpAddress} triggered rate limiting on {input.Path}.",
                ct: ct);

            await CreateThrottledAdminAlertAsync("RateLimitExceeded", input.IpAddress, "High", $"High request burst ({Math.Max(globalHits, writeHits)} hits/min) detected from {input.IpAddress}.", ct);

            var challenge = settings.ChallengeEnabled ? _tracker.IssueChallenge(input.IpAddress) : null;
            return new BotInspectionResult(
                true,
                settings.ChallengeEnabled,
                429,
                "Too many requests detected in a short window. Complete the security check or wait before retrying.",
                "RateLimitExceeded",
                76,
                challenge);
        }

        return Allow();
    }

    public async Task<bool> IsLoginRateLimitedAsync(string ipAddress, string email, string? humanPassToken, CancellationToken ct = default)
    {
        var settings = await LoadSettingsAsync(ct);
        if (!settings.Enabled) return false;
        if (_tracker.HasValidHumanPass(humanPassToken, ipAddress)) return false;

        var window = TimeSpan.FromMinutes(2);
        var pairFails = _tracker.PeekCount(BuildAuthFailKey(ipAddress, email), window);
        var ipFails = _tracker.PeekCount($"authfail:ip:{ipAddress}", window);
        return pairFails >= settings.FailedLoginThreshold || ipFails >= settings.FailedLoginThreshold * 3;
    }

    public async Task RecordAuthFailureAsync(string ipAddress, string email, string endpointPath, string reason, CancellationToken ct = default)
    {
        var settings = await LoadSettingsAsync(ct);
        if (!settings.Enabled) return;

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var ipCount = _tracker.IncrementAndCount($"authfail:ip:{ipAddress}", TimeSpan.FromMinutes(2));
        var pairCount = _tracker.IncrementAndCount(BuildAuthFailKey(ipAddress, normalizedEmail), TimeSpan.FromMinutes(2));

        if (pairCount >= settings.FailedLoginThreshold || ipCount >= settings.FailedLoginThreshold * 3)
        {
            var effectiveCount = Math.Max(pairCount, ipCount);
            var isCritical = pairCount >= settings.FailedLoginThreshold + 3 || ipCount >= settings.FailedLoginThreshold * 4;
            await RecordIncidentAndMaybeAutoBlockAsync(
                settings,
                eventType: "BruteForceLogin",
                severity: isCritical ? "Critical" : "High",
                riskScore: isCritical ? 90 : 82,
                actionTaken: isCritical ? "Blocked" : "RateLimited",
                ipAddress: ipAddress,
                userAgent: _ctx.GetUserAgent(),
                method: "POST",
                path: endpointPath,
                userId: null,
                targetEmail: normalizedEmail,
                signals: new[]
                {
                    $"{effectiveCount} failed auth attempts within 2 minutes (account threshold: {settings.FailedLoginThreshold})",
                    $"Last failure reason: {reason}"
                },
                details: $"Possible credential-stuffing or brute-force attempt targeting {normalizedEmail}.",
                ct: ct);
        }
    }

    public void ClearAuthFailures(string ipAddress, string email)
    {
        _tracker.ClearKey(BuildAuthFailKey(ipAddress, email));
    }

    public async Task RecordHoneypotHitAsync(string ipAddress, string endpointPath, string? targetEmail, string trapValue, CancellationToken ct = default)
    {
        var settings = await LoadSettingsAsync(ct);
        var preview = trapValue.Length > 60 ? trapValue[..60] + "..." : trapValue;
        await RecordIncidentAndMaybeAutoBlockAsync(
            settings,
            eventType: "HoneypotTriggered",
            severity: "Critical",
            riskScore: 95,
            actionTaken: "Blocked",
            ipAddress: ipAddress,
            userAgent: _ctx.GetUserAgent(),
            method: "POST",
            path: endpointPath,
            userId: _ctx.GetCurrentUserId(),
            targetEmail: targetEmail,
            signals: new[]
            {
                "Hidden honeypot field populated automatically",
                $"Captured payload: \"{preview}\""
            },
            details: $"Automated form-filling bot tripped hidden field trap on {endpointPath}.",
            ct: ct);
    }

    public BotChallengePayloadDto IssueHumanChallenge(string ipAddress)
        => _tracker.IssueChallenge(ipAddress);

    public async Task<BotChallengeVerifiedDto> VerifyHumanChallengeAsync(VerifyBotChallengeRequest request, string ipAddress, CancellationToken ct = default)
    {
        var verified = _tracker.VerifyChallenge(request.ChallengeToken, request.Answer, ipAddress);
        if (verified is null)
            throw new BadRequestException("Incorrect or expired verification answer. Please try again.");

        _tracker.ClearKey($"rpm:{ipAddress}");
        _tracker.ClearKey($"write:{ipAddress}");
        _tracker.ClearKey($"script:{ipAddress}");
        _tracker.ClearKey($"authfail:ip:{ipAddress}");

        await RecordSecurityEventInternalAsync(
            eventType: "ChallengePassed",
            severity: "Low",
            riskScore: 10,
            actionTaken: "Verified",
            ipAddress: ipAddress,
            userAgent: _ctx.GetUserAgent(),
            method: "POST",
            path: "/api/security/challenge/verify",
            userId: _ctx.GetCurrentUserId(),
            targetEmail: null,
            signals: new[] { "User solved verification challenge successfully" },
            details: $"Temporary clearance issued for {ipAddress}.",
            ct: ct);

        return verified;
    }

    public async Task<SecurityOverviewDto> GetOverviewAsync(string dataScope = "all", CancellationToken ct = default)
    {
        var scope = NormalizeScope(dataScope);
        var settings = await LoadSettingsAsync(ct);
        var allEvents = await _db.SecurityEvents.AsNoTracking().ToListAsync(ct);
        var events = scope switch
        {
            "live" => allEvents.Where(e => !e.IsSampleData).ToList(),
            "sample" => allEvents.Where(e => e.IsSampleData).ToList(),
            _ => allEvents
        };

        var now = DateTime.UtcNow;
        var last24h = now.AddHours(-24);
        var activeBlockedIps = await _db.BlockedIpRules.AsNoTracking()
            .Where(b => b.IsActive && (b.ExpiresAt == null || b.ExpiresAt > now))
            .ToListAsync(ct);

        var blockedIpSet = activeBlockedIps.Select(b => b.IpAddress).ToHashSet(StringComparer.OrdinalIgnoreCase);

        var total = Math.Max(1, events.Count);
        var byType = events.GroupBy(e => e.EventType)
            .Select(g => new BreakdownItemDto
            {
                Label = g.Key,
                Count = g.Count(),
                Percentage = Math.Round(g.Count() * 100m / total, 1)
            })
            .OrderByDescending(x => x.Count)
            .ToList();

        var bySeverity = events.GroupBy(e => e.Severity)
            .Select(g => new BreakdownItemDto
            {
                Label = g.Key,
                Count = g.Count(),
                Percentage = Math.Round(g.Count() * 100m / total, 1)
            })
            .OrderByDescending(x => x.Count)
            .ToList();

        var trend = Enumerable.Range(-6, 7).Select(offset =>
        {
            var day = now.Date.AddDays(offset);
            var dayEvents = events.Where(e => e.DetectedAt.Date == day).ToList();
            return new TimeSeriesPointDto
            {
                Label = day.ToString("MMM dd"),
                Value = dayEvents.Count,
                SecondaryValue = dayEvents.Count(e => e.ActionTaken == "Blocked")
            };
        }).ToList();

        var topIps = events.GroupBy(e => e.IpAddress)
            .Select(g => new SuspiciousIpSummaryDto
            {
                IpAddress = g.Key,
                Location = g.Select(x => x.Location).FirstOrDefault() ?? "Unknown",
                EventCount = g.Count(),
                MaxRiskScore = g.Max(x => x.RiskScore),
                LastSeenAt = g.Max(x => x.DetectedAt),
                IsCurrentlyBlocked = blockedIpSet.Contains(g.Key)
            })
            .OrderByDescending(x => x.EventCount)
            .ThenByDescending(x => x.MaxRiskScore)
            .Take(8)
            .ToList();

        return new SecurityOverviewDto
        {
            TotalEvents = events.Count,
            DetectionsLast24Hours = events.Count(e => e.DetectedAt >= last24h),
            BlockedRequestsCount = events.Count(e => e.ActionTaken == "Blocked"),
            ChallengedCount = events.Count(e => e.ActionTaken is "Challenged" or "RateLimited"),
            OpenCriticalHighCount = events.Count(e => e.Status == "Open" && (e.Severity is "High" or "Critical")),
            ActiveBlockedIpsCount = activeBlockedIps.Count,
            Settings = settings,
            ByEventType = byType,
            BySeverity = bySeverity,
            TrendSeries = trend,
            TopSuspiciousIps = topIps
        };
    }

    public async Task<PagedResult<SecurityEventDto>> GetEventsAsync(SecurityFilterQuery query, CancellationToken ct = default)
    {
        var q = _db.SecurityEvents.AsNoTracking().AsQueryable();

        if (string.Equals(query.DataScope, "live", StringComparison.OrdinalIgnoreCase))
            q = q.Where(e => !e.IsSampleData);
        else if (string.Equals(query.DataScope, "sample", StringComparison.OrdinalIgnoreCase))
            q = q.Where(e => e.IsSampleData);

        if (!string.IsNullOrWhiteSpace(query.Severity))
            q = q.Where(e => e.Severity == query.Severity);

        if (!string.IsNullOrWhiteSpace(query.EventType))
            q = q.Where(e => e.EventType == query.EventType);

        if (!string.IsNullOrWhiteSpace(query.Status))
            q = q.Where(e => e.Status == query.Status);

        if (!string.IsNullOrWhiteSpace(query.ActionTaken))
            q = q.Where(e => e.ActionTaken == query.ActionTaken);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim().ToLower();
            q = q.Where(e =>
                e.IpAddress.ToLower().Contains(term) ||
                e.RequestPath.ToLower().Contains(term) ||
                e.Details.ToLower().Contains(term) ||
                e.EventType.ToLower().Contains(term) ||
                (e.TargetEmail != null && e.TargetEmail.ToLower().Contains(term)));
        }

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(e => e.DetectedAt)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .ToListAsync(ct);

        return new PagedResult<SecurityEventDto>
        {
            Items = items.Select(MapEvent).ToList(),
            Pagination = new PaginationMeta
            {
                Page = query.Page,
                PageSize = query.PageSize,
                TotalCount = total,
                TotalPages = (int)Math.Ceiling(total / (double)query.PageSize)
            }
        };
    }

    public async Task<SecurityEventDto> UpdateEventStatusAsync(int eventId, string status, int adminUserId, CancellationToken ct = default)
    {
        var entity = await _db.SecurityEvents.FirstOrDefaultAsync(e => e.Id == eventId, ct)
            ?? throw new NotFoundException("Security event not found.");

        var allowed = new[] { "Open", "Investigating", "Resolved", "FalsePositive" };
        if (!allowed.Contains(status, StringComparer.OrdinalIgnoreCase))
            throw new BadRequestException("Invalid security event status.");

        entity.Status = allowed.First(s => s.Equals(status, StringComparison.OrdinalIgnoreCase));
        if (entity.Status is "Resolved" or "FalsePositive")
        {
            entity.ResolvedByAdminId = adminUserId;
            entity.ResolvedAt = DateTime.UtcNow;
        }
        await _db.SaveChangesAsync(ct);
        return MapEvent(entity);
    }

    public async Task<IReadOnlyList<BlockedIpRuleDto>> GetBlockedIpsAsync(CancellationToken ct = default)
    {
        return await _db.BlockedIpRules.AsNoTracking()
            .OrderByDescending(b => b.IsActive)
            .ThenByDescending(b => b.BlockedAt)
            .Select(b => new BlockedIpRuleDto
            {
                Id = b.Id,
                IpAddress = b.IpAddress,
                Reason = b.Reason,
                Severity = b.Severity,
                BlockedAt = b.BlockedAt,
                ExpiresAt = b.ExpiresAt,
                IsActive = b.IsActive,
                HitCount = b.HitCount,
                LastHitAt = b.LastHitAt
            })
            .ToListAsync(ct);
    }

    public async Task<BlockedIpRuleDto> BlockIpAsync(CreateBlockedIpRequest request, int adminUserId, CancellationToken ct = default)
    {
        var ip = request.IpAddress.Trim();
        var existing = await _db.BlockedIpRules.FirstOrDefaultAsync(b => b.IpAddress == ip && b.IsActive, ct);
        if (existing is not null)
        {
            existing.Reason = request.Reason.Trim();
            existing.Severity = string.IsNullOrWhiteSpace(request.Severity) ? "High" : request.Severity;
            existing.ExpiresAt = request.DurationHours is > 0 ? DateTime.UtcNow.AddHours(request.DurationHours.Value) : null;
            await _db.SaveChangesAsync(ct);
            return MapBlockedIp(existing);
        }

        var rule = new BlockedIpRule
        {
            IpAddress = ip,
            Reason = request.Reason.Trim(),
            Severity = string.IsNullOrWhiteSpace(request.Severity) ? "High" : request.Severity,
            BlockedByAdminId = adminUserId,
            BlockedAt = DateTime.UtcNow,
            ExpiresAt = request.DurationHours is > 0 ? DateTime.UtcNow.AddHours(request.DurationHours.Value) : null,
            IsActive = true
        };
        await _db.BlockedIpRules.AddAsync(rule, ct);

        await _db.SecurityEvents.AddAsync(new SecurityEvent
        {
            EventType = "ManualIpBlock",
            Severity = rule.Severity,
            RiskScore = 90,
            ActionTaken = "Blocked",
            IpAddress = ip,
            Location = _ctx.ApproximateLocationFromIp(ip),
            UserAgent = _ctx.GetUserAgent(),
            RequestMethod = "POST",
            RequestPath = "/api/security/blocked-ips",
            SignalsJson = JsonSerializer.Serialize(new[] { $"Manual administrator block: {rule.Reason}" }),
            Details = $"IP {ip} added to active blocklist.",
            Status = "Resolved",
            ResolvedByAdminId = adminUserId,
            ResolvedAt = DateTime.UtcNow,
            DetectedAt = DateTime.UtcNow
        }, ct);

        await _db.SaveChangesAsync(ct);
        return MapBlockedIp(rule);
    }

    public async Task UnblockIpAsync(int ruleId, int adminUserId, CancellationToken ct = default)
    {
        var rule = await _db.BlockedIpRules.FirstOrDefaultAsync(b => b.Id == ruleId, ct)
            ?? throw new NotFoundException("Blocked IP rule not found.");
        rule.IsActive = false;
        rule.ExpiresAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    public async Task<BotDetectorSettingsDto> UpdateSettingsAsync(BotDetectorSettingsDto request, int adminUserId, CancellationToken ct = default)
    {
        var updates = new Dictionary<string, string>
        {
            ["Security.BotDetectorEnabled"] = request.Enabled ? "true" : "false",
            ["Security.AutoBlockOnCritical"] = request.AutoBlockOnCritical ? "true" : "false",
            ["Security.ChallengeEnabled"] = request.ChallengeEnabled ? "true" : "false",
            ["Security.FailedLoginThreshold"] = Math.Clamp(request.FailedLoginThreshold, 3, 25).ToString(),
            ["Security.MaxRequestsPerMinute"] = Math.Clamp(request.MaxRequestsPerMinute, 30, 1000).ToString()
        };

        var existing = await _db.PlatformSettings
            .Where(s => updates.Keys.Contains(s.SettingKey))
            .ToListAsync(ct);

        foreach (var kv in updates)
        {
            var found = existing.FirstOrDefault(s => s.SettingKey == kv.Key);
            if (found is null)
            {
                await _db.PlatformSettings.AddAsync(new PlatformSetting
                {
                    SettingKey = kv.Key,
                    SettingValue = kv.Value,
                    Category = "Security",
                    Description = "Bot & Suspicious Activity Detector configuration"
                }, ct);
            }
            else
            {
                found.SettingValue = kv.Value;
            }
        }

        await _db.SaveChangesAsync(ct);
        return await LoadSettingsAsync(ct);
    }

    private async Task<BotDetectorSettingsDto> LoadSettingsAsync(CancellationToken ct)
    {
        var map = await _db.PlatformSettings.AsNoTracking()
            .Where(s => s.Category == "Security")
            .ToDictionaryAsync(s => s.SettingKey, s => s.SettingValue, ct);

        return new BotDetectorSettingsDto
        {
            Enabled = !string.Equals(map.GetValueOrDefault("Security.BotDetectorEnabled"), "false", StringComparison.OrdinalIgnoreCase),
            AutoBlockOnCritical = !string.Equals(map.GetValueOrDefault("Security.AutoBlockOnCritical"), "false", StringComparison.OrdinalIgnoreCase),
            ChallengeEnabled = !string.Equals(map.GetValueOrDefault("Security.ChallengeEnabled"), "false", StringComparison.OrdinalIgnoreCase),
            FailedLoginThreshold = int.TryParse(map.GetValueOrDefault("Security.FailedLoginThreshold"), out var ft) ? ft : 5,
            MaxRequestsPerMinute = int.TryParse(map.GetValueOrDefault("Security.MaxRequestsPerMinute"), out var rpm) ? rpm : 120
        };
    }

    private async Task RecordIncidentAndMaybeAutoBlockAsync(
        BotDetectorSettingsDto settings,
        string eventType,
        string severity,
        int riskScore,
        string actionTaken,
        string ipAddress,
        string userAgent,
        string method,
        string path,
        int? userId,
        string? targetEmail,
        IReadOnlyList<string> signals,
        string details,
        CancellationToken ct)
    {
        await RecordSecurityEventInternalAsync(
            eventType, severity, riskScore, actionTaken, ipAddress, userAgent,
            method, path, userId, targetEmail, signals, details, ct);

        await CreateThrottledAdminAlertAsync(eventType, ipAddress, severity, details, ct);

        // Auto-block external/non-loopback IPs on Critical threats so local dev stays usable
        if (settings.AutoBlockOnCritical && severity == "Critical" && !IsLoopbackIp(ipAddress))
        {
            var exists = await _db.BlockedIpRules.AnyAsync(b => b.IsActive && b.IpAddress == ipAddress, ct);
            if (!exists)
            {
                await _db.BlockedIpRules.AddAsync(new BlockedIpRule
                {
                    IpAddress = ipAddress,
                    Reason = $"Auto-blocked ({eventType}): {details}",
                    Severity = severity,
                    BlockedAt = DateTime.UtcNow,
                    ExpiresAt = DateTime.UtcNow.AddHours(24),
                    IsActive = true
                }, ct);
                await _db.SaveChangesAsync(ct);
            }
        }
    }

    private async Task RecordSecurityEventInternalAsync(
        string eventType,
        string severity,
        int riskScore,
        string actionTaken,
        string ipAddress,
        string userAgent,
        string method,
        string path,
        int? userId,
        string? targetEmail,
        IReadOnlyList<string> signals,
        string details,
        CancellationToken ct)
    {
        await _db.SecurityEvents.AddAsync(new SecurityEvent
        {
            EventType = eventType,
            Severity = severity,
            RiskScore = Math.Clamp(riskScore, 0, 100),
            ActionTaken = actionTaken,
            IpAddress = ipAddress,
            Location = _ctx.ApproximateLocationFromIp(ipAddress),
            UserAgent = userAgent.Length > 480 ? userAgent[..480] : userAgent,
            RequestMethod = method,
            RequestPath = path.Length > 280 ? path[..280] : path,
            UserId = userId,
            TargetEmail = targetEmail,
            SignalsJson = JsonSerializer.Serialize(signals),
            Details = details.Length > 950 ? details[..950] : details,
            Status = actionTaken == "Verified" ? "Resolved" : "Open",
            DetectedAt = DateTime.UtcNow,
            IsSampleData = false
        }, ct);
        await _db.SaveChangesAsync(ct);
    }

    private async Task CreateThrottledAdminAlertAsync(string eventType, string ipAddress, string severity, string details, CancellationToken ct)
    {
        if (!_tracker.TryClaimCooldown($"alert:{eventType}:{ipAddress}", TimeSpan.FromMinutes(5)))
            return;

        await _notifications.CreateNotificationAsync(
            title: $"{severity} Bot Alert: {eventType}",
            message: $"{details} (Source IP: {ipAddress})",
            type: "Security",
            targetRole: "Admin",
            actionUrl: "/admin/security",
            ct: ct);
    }

    private static List<string> EvaluateClientSignals(string headerJson)
    {
        var flags = new List<string>();
        try
        {
            using var doc = JsonDocument.Parse(headerJson);
            var root = doc.RootElement;
            var dwellMs = root.TryGetProperty("dwellMs", out var d) && d.TryGetInt64(out var dv) ? dv : 1000;
            var interactions = root.TryGetProperty("interactions", out var i) && i.TryGetInt32(out var iv) ? iv : 1;
            var webdriver = root.TryGetProperty("webdriver", out var w) && w.ValueKind == JsonValueKind.True;

            if (dwellMs < 350 && interactions == 0)
                flags.Add($"Ultra-fast form submission ({dwellMs} ms) with 0 user interactions");
            if (webdriver && interactions == 0)
                flags.Add("Automated browser session with zero human input events");
        }
        catch
        {
            flags.Add("Malformed client telemetry signature");
        }
        return flags;
    }

    private static bool IsSensitiveWriteEndpoint(string method, string pathLower)
    {
        if (!string.Equals(method, "POST", StringComparison.OrdinalIgnoreCase))
            return false;

        return pathLower.StartsWith("/api/auth/") ||
               pathLower.StartsWith("/api/support") ||
               pathLower.StartsWith("/api/reviews") ||
               pathLower.StartsWith("/api/coffee/donations") ||
               pathLower.EndsWith("/download");
    }

    private static bool IsLoopbackIp(string ip)
        => string.IsNullOrWhiteSpace(ip) || ip == "127.0.0.1" || ip == "::1" || ip.Equals("localhost", StringComparison.OrdinalIgnoreCase);

    private static string BuildAuthFailKey(string ip, string email)
        => $"authfail:pair:{ip}:{email.Trim().ToLowerInvariant()}";

    private static string NormalizeScope(string? scope)
        => scope?.ToLowerInvariant() is "live" or "sample" ? scope.ToLowerInvariant() : "all";

    private static BotInspectionResult Allow()
        => new(false, false, 200, "OK", string.Empty, 0, null);

    private static SecurityEventDto MapEvent(SecurityEvent e)
    {
        IReadOnlyList<string> signals;
        try
        {
            signals = JsonSerializer.Deserialize<List<string>>(e.SignalsJson) ?? new List<string>();
        }
        catch
        {
            signals = Array.Empty<string>();
        }

        return new SecurityEventDto
        {
            Id = e.Id,
            EventType = e.EventType,
            Severity = e.Severity,
            RiskScore = e.RiskScore,
            ActionTaken = e.ActionTaken,
            IpAddress = e.IpAddress,
            Location = e.Location,
            UserAgent = e.UserAgent,
            RequestMethod = e.RequestMethod,
            RequestPath = e.RequestPath,
            UserId = e.UserId,
            TargetEmail = e.TargetEmail,
            Signals = signals,
            Details = e.Details,
            Status = e.Status,
            DetectedAt = e.DetectedAt,
            ResolvedAt = e.ResolvedAt,
            IsSampleData = e.IsSampleData
        };
    }

    private static BlockedIpRuleDto MapBlockedIp(BlockedIpRule b) => new()
    {
        Id = b.Id,
        IpAddress = b.IpAddress,
        Reason = b.Reason,
        Severity = b.Severity,
        BlockedAt = b.BlockedAt,
        ExpiresAt = b.ExpiresAt,
        IsActive = b.IsActive,
        HitCount = b.HitCount,
        LastHitAt = b.LastHitAt
    };
}
