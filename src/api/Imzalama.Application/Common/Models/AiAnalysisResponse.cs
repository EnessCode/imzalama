using Imzalama.Domain.Enums;

namespace Imzalama.Application.Common.Models;

public sealed record AiRiskFindingDto(
    RiskSeverity Severity,
    string Category,
    string Title,
    string QuotedClause,
    string Explanation,
    string? SuggestedAction);

public sealed record AiAnalysisResponse(
    string Title,
    ContractType ContractType,
    UserRole UserRole,
    int RiskScore,
    string Summary,
    int MaskedPiiCount,
    int PageCount,
    string Disclaimer,
    IReadOnlyList<AiRiskFindingDto> Findings);
