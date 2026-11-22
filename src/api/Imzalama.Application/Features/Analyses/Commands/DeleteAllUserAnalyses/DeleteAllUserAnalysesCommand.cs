using MediatR;

namespace Imzalama.Application.Features.Analyses.Commands.DeleteAllUserAnalyses;

public sealed record DeleteAllUserAnalysesCommand(Guid UserId) : IRequest;
