using Imzalama.Application.Features.Analyses.DTOs;
using MediatR;

namespace Imzalama.Application.Features.Analyses.Queries.GetUserAnalyses;

public sealed record GetUserAnalysesQuery(
    Guid UserId,
    int Page = 1,
    int PageSize = 20) : IRequest<PaginatedAnalysesDto>;
