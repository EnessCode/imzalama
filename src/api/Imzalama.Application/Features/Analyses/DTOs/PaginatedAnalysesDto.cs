namespace Imzalama.Application.Features.Analyses.DTOs;

public sealed record PaginatedAnalysesDto(
    IReadOnlyList<AnalysisSummaryDto> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages);
