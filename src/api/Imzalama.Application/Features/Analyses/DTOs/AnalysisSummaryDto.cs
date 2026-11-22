using Imzalama.Domain.Enums;

namespace Imzalama.Application.Features.Analyses.DTOs;

public sealed record AnalysisSummaryDto(
    Guid Id,
    string Title,
    ContractType ContractType,
    UserRole UserRole,
    int RiskScore,
    int MaskedPiiCount,
    int PageCount,
    DateTime CreatedAt);
