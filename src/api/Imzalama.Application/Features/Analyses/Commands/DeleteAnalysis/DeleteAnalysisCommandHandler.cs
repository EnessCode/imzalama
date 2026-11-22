using Imzalama.Application.Common.Exceptions;
using Imzalama.Application.Common.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.Application.Features.Analyses.Commands.DeleteAnalysis;

public sealed class DeleteAnalysisCommandHandler(
    IApplicationDbContext dbContext) : IRequestHandler<DeleteAnalysisCommand>
{
    public async Task Handle(DeleteAnalysisCommand request, CancellationToken cancellationToken)
    {
        var analysis = await dbContext.ContractAnalyses
            .FirstOrDefaultAsync(
                a => a.Id == request.AnalysisId && a.UserId == request.UserId,
                cancellationToken);

        if (analysis is null)
        {
            throw new NotFoundException("Analiz kaydı bulunamadı.");
        }

        dbContext.ContractAnalyses.Remove(analysis);
        await dbContext.SaveChangesAsync(cancellationToken);
    }
}
