using Imzalama.Application.Features.Analyses.DTOs;
using MediatR;

namespace Imzalama.Application.Features.Analyses.Queries.GetAnalysisById;

public sealed record GetAnalysisByIdQuery(Guid UserId, Guid AnalysisId) : IRequest<AnalysisDetailDto>;
