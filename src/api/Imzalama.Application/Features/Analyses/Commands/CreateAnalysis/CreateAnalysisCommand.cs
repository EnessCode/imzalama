using Imzalama.Application.Common.Models;
using Imzalama.Application.Features.Analyses.DTOs;
using Imzalama.Domain.Enums;
using MediatR;

namespace Imzalama.Application.Features.Analyses.Commands.CreateAnalysis;

public sealed record CreateAnalysisCommand(
    Guid UserId,
    string? Title,
    ContractType ContractType,
    UserRole UserRole,
    IReadOnlyList<AnalysisFileUpload> Files) : IRequest<CreateAnalysisResponseDto>;
