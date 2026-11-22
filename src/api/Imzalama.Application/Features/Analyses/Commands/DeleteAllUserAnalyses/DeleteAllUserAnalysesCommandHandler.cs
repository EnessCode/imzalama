using Imzalama.Application.Common.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.Application.Features.Analyses.Commands.DeleteAllUserAnalyses;

public sealed class DeleteAllUserAnalysesCommandHandler(
    IApplicationDbContext dbContext) : IRequestHandler<DeleteAllUserAnalysesCommand>
{
    public async Task Handle(DeleteAllUserAnalysesCommand request, CancellationToken cancellationToken)
    {
        var analyses = await dbContext.ContractAnalyses
            .Where(a => a.UserId == request.UserId)
            .ToListAsync(cancellationToken);

        if (analyses.Count == 0)
        {
            return;
        }

        dbContext.ContractAnalyses.RemoveRange(analyses);
        await dbContext.SaveChangesAsync(cancellationToken);
    }
}
