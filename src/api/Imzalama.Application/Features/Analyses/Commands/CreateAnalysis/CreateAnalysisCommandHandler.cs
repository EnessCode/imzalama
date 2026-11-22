using Imzalama.Application.Common.Exceptions;
using Imzalama.Application.Common.Interfaces;
using Imzalama.Application.Features.Analyses.DTOs;
using Imzalama.Domain.Entities;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.Application.Features.Analyses.Commands.CreateAnalysis;

public sealed class CreateAnalysisCommandHandler(
    IApplicationDbContext dbContext,
    IAiServiceClient aiServiceClient) : IRequestHandler<CreateAnalysisCommand, CreateAnalysisResponseDto>
{
    public async Task<CreateAnalysisResponseDto> Handle(
        CreateAnalysisCommand request,
        CancellationToken cancellationToken)
    {
        var user = await dbContext.Users
            .FirstOrDefaultAsync(u => u.Id == request.UserId, cancellationToken);

        if (user is null)
        {
            throw new NotFoundException("Kullanıcı hesabı bulunamadı.");
        }

        if (user.RemainingCredits <= 0)
        {
            throw new InsufficientCreditsException(
                "Analiz krediniz tükenmiştir. Yeni analiz yapabilmek için kredi yüklemeniz gerekmektedir.");
        }

        var aiResult = await aiServiceClient.AnalyzeContractAsync(
            request.FileStream,
            request.FileName,
            request.ContentType,
            request.ContractType,
            request.UserRole,
            cancellationToken);

        var resolvedTitle = !string.IsNullOrWhiteSpace(request.Title)
            ? request.Title.Trim()
            : aiResult.Title.Trim();

        var analysisId = Guid.NewGuid();
        var createdAt = DateTime.UtcNow;

        var findings = aiResult.Findings.Select(f => new RiskFinding
        {
            Id = Guid.NewGuid(),
            AnalysisId = analysisId,
            Severity = f.Severity,
            Category = Truncate(f.Category.Trim(), 100),
            Title = Truncate(f.Title.Trim(), 300),
            QuotedClause = f.QuotedClause,
            Explanation = f.Explanation,
            SuggestedAction = string.IsNullOrWhiteSpace(f.SuggestedAction) ? null : f.SuggestedAction.Trim()
        }).ToList();

        var analysis = new ContractAnalysis
        {
            Id = analysisId,
            UserId = user.Id,
            Title = Truncate(resolvedTitle, 300),
            ContractType = request.ContractType,
            UserRole = request.UserRole,
            RiskScore = aiResult.RiskScore,
            Summary = aiResult.Summary,
            MaskedPiiCount = aiResult.MaskedPiiCount,
            PageCount = aiResult.PageCount,
            CreatedAt = createdAt,
            RiskFindings = findings
        };

        user.RemainingCredits -= 1;
        dbContext.ContractAnalyses.Add(analysis);

        await dbContext.SaveChangesAsync(cancellationToken);

        var disclaimer = string.IsNullOrWhiteSpace(aiResult.Disclaimer)
            ? AnalysisConstants.LegalDisclaimer
            : aiResult.Disclaimer;

        var findingDtos = findings
            .Select(f => new RiskFindingDto(
                f.Id,
                f.Severity,
                f.Category,
                f.Title,
                f.QuotedClause,
                f.Explanation,
                f.SuggestedAction))
            .ToList();

        return new CreateAnalysisResponseDto(
            analysis.Id,
            analysis.Title,
            analysis.ContractType,
            analysis.UserRole,
            analysis.RiskScore,
            analysis.Summary,
            analysis.MaskedPiiCount,
            analysis.PageCount,
            disclaimer,
            analysis.CreatedAt,
            findingDtos,
            user.RemainingCredits);
    }

    private static string Truncate(string value, int maxLength) =>
        value.Length <= maxLength ? value : value[..maxLength];
}
