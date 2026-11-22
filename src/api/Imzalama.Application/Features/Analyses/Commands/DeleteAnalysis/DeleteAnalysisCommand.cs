using MediatR;

namespace Imzalama.Application.Features.Analyses.Commands.DeleteAnalysis;

public sealed record DeleteAnalysisCommand(Guid UserId, Guid AnalysisId) : IRequest;
