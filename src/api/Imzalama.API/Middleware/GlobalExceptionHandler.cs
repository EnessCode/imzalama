using FluentValidation;
using Imzalama.Application.Common.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Imzalama.API.Middleware;

public sealed class GlobalExceptionHandler(
    ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var problemDetails = exception switch
        {
            ValidationException validationException => CreateValidationProblemDetails(httpContext, validationException),
            ConflictException conflictException => CreateProblemDetails(
                httpContext,
                StatusCodes.Status409Conflict,
                "Conflict",
                conflictException.Message),
            UnauthorizedException unauthorizedException => CreateProblemDetails(
                httpContext,
                StatusCodes.Status401Unauthorized,
                "Unauthorized",
                unauthorizedException.Message),
            NotFoundException notFoundException => CreateProblemDetails(
                httpContext,
                StatusCodes.Status404NotFound,
                "Not Found",
                notFoundException.Message),
            InsufficientCreditsException insufficientCreditsException => CreateProblemDetails(
                httpContext,
                StatusCodes.Status402PaymentRequired,
                "Payment Required",
                insufficientCreditsException.Message),
            UnprocessableDocumentException unprocessableDocumentException => CreateProblemDetails(
                httpContext,
                StatusCodes.Status422UnprocessableEntity,
                "Unprocessable Entity",
                unprocessableDocumentException.Message),
            AiServiceUnavailableException aiServiceUnavailableException => CreateProblemDetails(
                httpContext,
                StatusCodes.Status502BadGateway,
                "Bad Gateway",
                aiServiceUnavailableException.Message),
            DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } } =>
                CreateProblemDetails(
                    httpContext,
                    StatusCodes.Status409Conflict,
                    "Conflict",
                    "A resource with the same unique identifier already exists."),
            _ => HandleUnexpectedException(httpContext, exception)
        };

        httpContext.Response.StatusCode = problemDetails.Status ?? StatusCodes.Status500InternalServerError;
        await httpContext.Response.WriteAsJsonAsync(problemDetails, cancellationToken);

        return true;
    }

    private ProblemDetails HandleUnexpectedException(HttpContext httpContext, Exception exception)
    {
        logger.LogError(exception, "Unhandled exception occurred while processing {Path}", httpContext.Request.Path);

        return CreateProblemDetails(
            httpContext,
            StatusCodes.Status500InternalServerError,
            "Internal Server Error",
            "An unexpected error occurred while processing your request.");
    }

    private static ProblemDetails CreateProblemDetails(
        HttpContext httpContext,
        int statusCode,
        string title,
        string detail)
    {
        return new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = detail,
            Instance = httpContext.Request.Path
        };
    }

    private static ValidationProblemDetails CreateValidationProblemDetails(
        HttpContext httpContext,
        ValidationException validationException)
    {
        var errors = validationException.Errors
            .GroupBy(e => e.PropertyName)
            .ToDictionary(
                g => g.Key,
                g => g.Select(e => e.ErrorMessage).Distinct().ToArray());

        return new ValidationProblemDetails(errors)
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Validation Failed",
            Detail = "One or more validation errors occurred.",
            Instance = httpContext.Request.Path
        };
    }
}
