using Imzalama.Application.Common.Interfaces;
using Imzalama.Application.Features.Analyses.DTOs;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.Application.Features.Analyses.Queries.GetUserAnalyses;

public sealed class GetUserAnalysesQueryHandler(
    IApplicationDbContext dbContext) : IRequestHandler<GetUserAnalysesQuery, PaginatedAnalysesDto>
{
    public async Task<PaginatedAnalysesDto> Handle(
        GetUserAnalysesQuery request,
        CancellationToken cancellationToken)
    {
        var baseQuery = dbContext.ContractAnalyses
            .AsNoTracking()
            .Where(a => a.UserId == request.UserId);

        var totalCount = await baseQuery.CountAsync(cancellationToken);

        var items = await baseQuery
            .OrderByDescending(a => a.CreatedAt)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(a => new AnalysisSummaryDto(
                a.Id,
                a.Title,
                a.ContractType,
                a.UserRole,
                a.RiskScore,
                a.MaskedPiiCount,
                a.PageCount,
                a.CreatedAt))
            .ToListAsync(cancellationToken);

        var totalPages = totalCount == 0
            ? 0
            : (int)Math.Ceiling(totalCount / (double)request.PageSize);

        return new PaginatedAnalysesDto(
            items,
            request.Page,
            request.PageSize,
            totalCount,
            totalPages);
    }
}
