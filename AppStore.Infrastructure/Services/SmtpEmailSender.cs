using System.Net;
using System.Net.Mail;
using AppStore.Application.Interfaces;
using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace AppStore.Infrastructure.Services;

public class SmtpEmailSender : IEmailSender
{
    private readonly IConfiguration _config;
    private readonly IUnitOfWork _uow;
    private readonly ILogger<SmtpEmailSender> _logger;

    public SmtpEmailSender(IConfiguration config, IUnitOfWork uow, ILogger<SmtpEmailSender> logger)
    {
        _config = config;
        _uow = uow;
        _logger = logger;
    }

    public async Task<bool> SendEmailAsync(string toEmail, string subject, string plainTextBody, CancellationToken ct = default)
    {
        var (sent, _) = await SendDetailedEmailAsync(toEmail, subject, plainTextBody, ct);
        return sent;
    }

    public async Task<(bool Sent, string Diagnostic)> SendDetailedEmailAsync(string toEmail, string subject, string plainTextBody, CancellationToken ct = default)
    {
        var dbMap = await _uow.Repository<PlatformSetting>().Query()
            .Where(s => s.SettingKey.StartsWith("Smtp."))
            .ToDictionaryAsync(s => s.SettingKey, s => s.SettingValue, ct);

        var host = Pick(dbMap.GetValueOrDefault("Smtp.Host"), _config["Smtp:Host"]);
        var user = Pick(dbMap.GetValueOrDefault("Smtp.Username"), _config["Smtp:Username"]);
        var pass = Pick(dbMap.GetValueOrDefault("Smtp.Password"), _config["Smtp:Password"]);
        var from = Pick(dbMap.GetValueOrDefault("Smtp.FromEmail"), _config["Smtp:FromEmail"]) ?? user;
        var fromName = Pick(dbMap.GetValueOrDefault("Smtp.FromName"), "SolidBuilds") ?? "SolidBuilds";
        var portStr = Pick(dbMap.GetValueOrDefault("Smtp.Port"), _config["Smtp:Port"]);
        var port = int.TryParse(portStr, out var p) && p > 0 ? p : 587;
        var sslStr = Pick(dbMap.GetValueOrDefault("Smtp.EnableSsl"), _config["Smtp:EnableSsl"]);
        var enableSsl = !string.Equals(sslStr, "false", StringComparison.OrdinalIgnoreCase);

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(user) || string.IsNullOrWhiteSpace(pass) || string.IsNullOrWhiteSpace(from))
        {
            _logger.LogInformation("SMTP not configured. Email preview for {Recipient}: [{Subject}] {Body}", toEmail, subject, plainTextBody);
            return (false, "SMTP is not fully configured (host, username, password, and sender email are required).");
        }

        try
        {
            using var client = new SmtpClient(host, port)
            {
                EnableSsl = enableSsl,
                DeliveryMethod = SmtpDeliveryMethod.Network,
                UseDefaultCredentials = false,
                Credentials = new NetworkCredential(user, pass),
                Timeout = 12000
            };
            using var msg = new MailMessage
            {
                From = new MailAddress(from, fromName),
                Subject = subject,
                Body = plainTextBody,
                IsBodyHtml = false
            };
            msg.To.Add(toEmail);
            await client.SendMailAsync(msg, ct);
            return (true, $"Test email delivered via {host}:{port}.");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SMTP delivery failed for {Recipient}; falling back to dev preview.", toEmail);
            return (false, $"SMTP connection failed: {ex.Message}");
        }
    }

    private static string? Pick(string? primary, string? fallback)
        => !string.IsNullOrWhiteSpace(primary) ? primary.Trim() : (!string.IsNullOrWhiteSpace(fallback) ? fallback.Trim() : null);
}
