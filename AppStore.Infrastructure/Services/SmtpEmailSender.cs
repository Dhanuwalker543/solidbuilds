using System.Net;
using System.Net.Mail;
using AppStore.Application.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace AppStore.Infrastructure.Services;

public class SmtpEmailSender : IEmailSender
{
    private readonly IConfiguration _config;
    private readonly ILogger<SmtpEmailSender> _logger;

    public SmtpEmailSender(IConfiguration config, ILogger<SmtpEmailSender> logger)
    {
        _config = config;
        _logger = logger;
    }

    public async Task<bool> SendEmailAsync(string toEmail, string subject, string plainTextBody, CancellationToken ct = default)
    {
        var host = _config["Smtp:Host"];
        var user = _config["Smtp:Username"];
        var pass = _config["Smtp:Password"];
        var from = _config["Smtp:FromEmail"] ?? user;
        var port = int.TryParse(_config["Smtp:Port"], out var p) ? p : 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(user) || string.IsNullOrWhiteSpace(pass) || string.IsNullOrWhiteSpace(from))
        {
            _logger.LogInformation("SMTP not configured. Email preview for {Recipient}: [{Subject}] {Body}", toEmail, subject, plainTextBody);
            return false;
        }

        try
        {
            using var client = new SmtpClient(host, port)
            {
                EnableSsl = true,
                Credentials = new NetworkCredential(user, pass)
            };
            using var msg = new MailMessage(from, toEmail, subject, plainTextBody);
            await client.SendMailAsync(msg, ct);
            return true;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SMTP delivery failed for {Recipient}; falling back to dev preview.", toEmail);
            return false;
        }
    }
}
