using Imzalama.Application.Common.Exceptions;
using Imzalama.Application.Common.Interfaces;
using Imzalama.Application.Features.Analyses.DTOs;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.Application.Features.Analyses.Queries.GetAnalysisById;

public sealed class GetAnalysisByIdQueryHandler(
    IApplicationDbContext dbContext) : IRequestHandler<GetAnalysisByIdQuery, AnalysisDetailDto>
{
    public async Task<AnalysisDetailDto> Handle(
        GetAnalysisByIdQuery request,
        CancellationToken cancellationToken)
    {
        var analysis = await dbContext.ContractAnalyses
            .AsNoTracking()
            .Where(a => a.Id == request.AnalysisId && a.UserId == request.UserId)
            .Select(a => new AnalysisDetailDto(
                a.Id,
                a.Title,
                a.ContractType,
                a.UserRole,
                a.RiskScore,
                a.Summary,
                a.MaskedPiiCount,
                a.PageCount,
                AnalysisConstants.LegalDisclaimer,
                a.CreatedAt,
                a.RiskFindings
                    .OrderBy(f => f.Severity)
                    .Select(f => new RiskFindingDto(
                        f.Id,
                        f.Severity,
                        f.Category,
                        f.Title,
                        f.QuotedClause,
                        f.Explanation,
                        f.SuggestedAction))
                    .ToList()))
            .FirstOrDefaultAsync(cancellationToken);

        if (analysis is null)
        {
            throw new NotFoundException("Analiz kaydı bulunamadı.");
        }

        return analysis;
    }
}
