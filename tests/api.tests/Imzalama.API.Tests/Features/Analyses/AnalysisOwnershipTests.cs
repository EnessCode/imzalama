using Imzalama.API.Tests.Fakes;
using Imzalama.Application.Common.Exceptions;
using Imzalama.Application.Features.Analyses.Commands.DeleteAllUserAnalyses;
using Imzalama.Application.Features.Analyses.Commands.DeleteAnalysis;
using Imzalama.Application.Features.Analyses.Queries.GetAnalysisById;
using Imzalama.Domain.Entities;
using Imzalama.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Imzalama.API.Tests.Features.Analyses;

public sealed class AnalysisOwnershipTests
{
    [Fact]
    public async Task GetAnalysisById_WhenOwnedByAnotherUser_ThrowsNotFoundException()
    {
        await using var dbContext = TestDbContextFactory.Create();
        var ownerId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        var analysisId = Guid.NewGuid();

        dbContext.ContractAnalyses.Add(CreateSampleAnalysis(analysisId, ownerId));
        await dbContext.SaveChangesAsync();

        var handler = new GetAnalysisByIdQueryHandler(dbContext);

        await Assert.ThrowsAsync<NotFoundException>(
            () => handler.Handle(new GetAnalysisByIdQuery(otherUserId, analysisId), CancellationToken.None));
    }

    [Fact]
    public async Task GetAnalysisById_WhenOwnedByCurrentUser_ReturnsAnalysisWithFindings()
    {
        await using var dbContext = TestDbContextFactory.Create();
        var ownerId = Guid.NewGuid();
        var analysisId = Guid.NewGuid();

        dbContext.ContractAnalyses.Add(CreateSampleAnalysis(analysisId, ownerId));
        await dbContext.SaveChangesAsync();

        var handler = new GetAnalysisByIdQueryHandler(dbContext);

        var result = await handler.Handle(new GetAnalysisByIdQuery(ownerId, analysisId), CancellationToken.None);

        Assert.Equal(analysisId, result.Id);
        Assert.Single(result.Findings);
        Assert.Equal(RiskSeverity.CRITICAL, result.Findings[0].Severity);
    }

    [Fact]
    public async Task DeleteAnalysis_WhenOwnedByAnotherUser_ThrowsNotFoundExceptionAndDoesNotDelete()
    {
        await using var dbContext = TestDbContextFactory.Create();
        var ownerId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        var analysisId = Guid.NewGuid();

        dbContext.ContractAnalyses.Add(CreateSampleAnalysis(analysisId, ownerId));
        await dbContext.SaveChangesAsync();

        var handler = new DeleteAnalysisCommandHandler(dbContext);

        await Assert.ThrowsAsync<NotFoundException>(
            () => handler.Handle(new DeleteAnalysisCommand(otherUserId, analysisId), CancellationToken.None));

        Assert.Equal(1, await dbContext.ContractAnalyses.CountAsync());
    }

    [Fact]
    public async Task DeleteAnalysis_WhenOwnedByCurrentUser_DeletesAnalysis()
    {
        await using var dbContext = TestDbContextFactory.Create();
        var ownerId = Guid.NewGuid();
        var analysisId = Guid.NewGuid();

        dbContext.ContractAnalyses.Add(CreateSampleAnalysis(analysisId, ownerId));
        await dbContext.SaveChangesAsync();

        var handler = new DeleteAnalysisCommandHandler(dbContext);

        await handler.Handle(new DeleteAnalysisCommand(ownerId, analysisId), CancellationToken.None);

        Assert.Equal(0, await dbContext.ContractAnalyses.CountAsync());
    }

    [Fact]
    public async Task DeleteAllUserAnalyses_DeletesOnlyCurrentUsersAnalyses()
    {
        await using var dbContext = TestDbContextFactory.Create();
        var userA = Guid.NewGuid();
        var userB = Guid.NewGuid();

        dbContext.ContractAnalyses.AddRange(
            CreateSampleAnalysis(Guid.NewGuid(), userA),
            CreateSampleAnalysis(Guid.NewGuid(), userA),
            CreateSampleAnalysis(Guid.NewGuid(), userB));
        await dbContext.SaveChangesAsync();

        var handler = new DeleteAllUserAnalysesCommandHandler(dbContext);

        await handler.Handle(new DeleteAllUserAnalysesCommand(userA), CancellationToken.None);

        Assert.Equal(0, await dbContext.ContractAnalyses.CountAsync(a => a.UserId == userA));
        Assert.Equal(1, await dbContext.ContractAnalyses.CountAsync(a => a.UserId == userB));
    }

    private static ContractAnalysis CreateSampleAnalysis(Guid analysisId, Guid userId)
    {
        return new ContractAnalysis
        {
            Id = analysisId,
            UserId = userId,
            Title = "Örnek İş Sözleşmesi",
            ContractType = ContractType.EMPLOYMENT,
            UserRole = UserRole.EMPLOYEE,
            RiskScore = 80,
            Summary = "Özet değerlendirme.",
            MaskedPiiCount = 1,
            PageCount = 2,
            CreatedAt = DateTime.UtcNow,
            RiskFindings =
            [
                new RiskFinding
                {
                    Id = Guid.NewGuid(),
                    AnalysisId = analysisId,
                    Severity = RiskSeverity.CRITICAL,
                    Category = "Cezai Şart",
                    Title = "Tek taraflı cezai şart",
                    QuotedClause = "İşçi ayrılırsa 12 maaş tazminat öder.",
                    Explanation = "Tek taraflı işçi aleyhine cezai şart geçersizdir.",
                    SuggestedAction = "Bu maddenin çıkarılmasını talep ediyorum."
                }
            ]
        };
    }
}
