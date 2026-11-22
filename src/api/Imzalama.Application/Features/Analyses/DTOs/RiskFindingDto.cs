using Imzalama.Domain.Enums;

namespace Imzalama.Application.Features.Analyses.DTOs;

public sealed record RiskFindingDto(
    Guid Id,
    RiskSeverity Severity,
    string Category,
    string Title,
    string QuotedClause,
    string Explanation,
    string? SuggestedAction);
