using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Imzalama.Application.Common.Exceptions;
using Imzalama.Application.Features.Analyses.Commands.CreateAnalysis;
using Imzalama.Application.Features.Analyses.Commands.DeleteAllUserAnalyses;
using Imzalama.Application.Features.Analyses.Commands.DeleteAnalysis;
using Imzalama.Application.Features.Analyses.DTOs;
using Imzalama.Application.Features.Analyses.Queries.GetAnalysisById;
using Imzalama.Application.Features.Analyses.Queries.GetUserAnalyses;
using Imzalama.Domain.Enums;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Imzalama.API.Controllers;

[ApiController]
[Authorize]
[Route("api/analyses")]
public sealed class AnalysesController(ISender sender) : ControllerBase
{
    [HttpPost]
    [Consumes("multipart/form-data")]
    [ProducesResponseType(typeof(CreateAnalysisResponseDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status402PaymentRequired)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status502BadGateway)]
    public async Task<ActionResult<CreateAnalysisResponseDto>> Create(
        [FromForm] CreateAnalysisFormRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();

        await using var fileStream = request.File is not null
            ? request.File.OpenReadStream()
            : Stream.Null;

        var command = new CreateAnalysisCommand(
            userId,
            request.Title,
            request.ContractType,
            request.UserRole,
            fileStream,
            request.File?.FileName ?? string.Empty,
            request.File?.ContentType ?? string.Empty,
            request.File?.Length ?? 0);

        var result = await sender.Send(command, cancellationToken);

        return CreatedAtAction(nameof(GetById), new { id = result.Id }, result);
    }

    [HttpGet]
    [ProducesResponseType(typeof(PaginatedAnalysesDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PaginatedAnalysesDto>> GetAll(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var userId = GetAuthenticatedUserId();
        var result = await sender.Send(new GetUserAnalysesQuery(userId, page, pageSize), cancellationToken);
        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(AnalysisDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AnalysisDetailDto>> GetById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var result = await sender.Send(new GetAnalysisByIdQuery(userId, id), cancellationToken);
        return Ok(result);
    }

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(
        Guid id,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        await sender.Send(new DeleteAnalysisCommand(userId, id), cancellationToken);
        return NoContent();
    }

    [HttpDelete]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> DeleteAll(CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        await sender.Send(new DeleteAllUserAnalysesCommand(userId), cancellationToken);
        return NoContent();
    }

    private Guid GetAuthenticatedUserId()
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);

        if (!Guid.TryParse(userIdClaim, out var userId))
        {
            throw new UnauthorizedException("Invalid authentication token.");
        }

        return userId;
    }
}

public sealed class CreateAnalysisFormRequest
{
    public IFormFile? File { get; init; }
    public string? Title { get; init; }
    public ContractType ContractType { get; init; }
    public UserRole UserRole { get; init; }
}
