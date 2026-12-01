namespace AppStore.Application.Exceptions;

public abstract class AppException : Exception
{
    public int StatusCode { get; }
    public IReadOnlyList<string>? Errors { get; }

    protected AppException(string message, int statusCode, IReadOnlyList<string>? errors = null) : base(message)
    {
        StatusCode = statusCode;
        Errors = errors;
    }
}

public class BadRequestException : AppException
{
    public BadRequestException(string message, IReadOnlyList<string>? errors = null) : base(message, 400, errors) { }
}

public class UnauthorizedException : AppException
{
    public UnauthorizedException(string message = "Authentication is required.") : base(message, 401) { }
}

public class ForbiddenException : AppException
{
    public ForbiddenException(string message = "You do not have permission to perform this action.") : base(message, 403) { }
}

public class NotFoundException : AppException
{
    public NotFoundException(string message) : base(message, 404) { }
}

public class ConflictException : AppException
{
    public ConflictException(string message) : base(message, 409) { }
}

public class BotBlockedException : AppException
{
    public object? Payload { get; }
    public BotBlockedException(string message, object? payload = null) : base(message, 403)
    {
        Payload = payload;
    }
}

public class TooManyRequestsException : AppException
{
    public object? Payload { get; }
    public TooManyRequestsException(string message, object? payload = null) : base(message, 429)
    {
        Payload = payload;
    }
}
