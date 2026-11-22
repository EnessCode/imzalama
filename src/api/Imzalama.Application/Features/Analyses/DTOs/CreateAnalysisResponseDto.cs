using Imzalama.Domain.Enums;

namespace Imzalama.Application.Features.Analyses.DTOs;

public sealed record CreateAnalysisResponseDto(
    Guid Id,
    string Title,
    ContractType ContractType,
    UserRole UserRole,
    int RiskScore,
    string Summary,
    int MaskedPiiCount,
    int PageCount,
    string Disclaimer,
    DateTime CreatedAt,
    IReadOnlyList<RiskFindingDto> Findings,
    int RemainingCredits);
