using System.Text;
using Imzalama.API.Tests.Fakes;
using Imzalama.Application.Common.Exceptions;
using Imzalama.Application.Common.Models;
using Imzalama.Application.Features.Analyses;
using Imzalama.Application.Features.Analyses.Commands.CreateAnalysis;
using Imzalama.Domain.Entities;
using Imzalama.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Imzalama.API.Tests.Features.Analyses;

public sealed class CreateAnalysisCommandHandlerTests
{
    [Fact]
    public async Task Handle_WithValidRequestAndCredits_PersistsAnalysisAndDecrementsCredit()
    {
        await using var dbContext = TestDbContextFactory.Create();
        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = "tenant@example.com",
            PasswordHash = "hashed",
            RemainingCredits = 3
        };
        dbContext.Users.Add(user);
        await dbContext.SaveChangesAsync();

        var aiClient = new FakeAiServiceClient
        {
            Handler = (_, contractType, userRole, _) => Task.FromResult(new AiAnalysisResponse(
                Title: "AI Generated Title",
                ContractType: contractType,
                UserRole: userRole,
                RiskScore: 72,
                Summary: "Kira artış oranı ve depozito maddeleri dikkat gerektiriyor.",
                MaskedPiiCount: 2,
                PageCount: 3,
                Disclaimer: AnalysisConstants.LegalDisclaimer,
                Findings:
                [
                    new AiRiskFindingDto(
                        RiskSeverity.CRITICAL,
                        "Depozito",
                        "Yüksek depozito bedeli",
                        "Kiracı 5 aylık kira bedeli depozito öder.",
                        "TBK m. 342 uyarınca depozito en fazla 3 aylık kira bedeli olabilir.",
                        "Depozito bedelinin en fazla 3 aylık kira ile sınırlandırılmasını talep ediyorum."),
                    new AiRiskFindingDto(
                        RiskSeverity.WARNING,
                        "Kira Artışı",
                        "Belirsiz artış oranı",
                        "Kira her yıl piyasa koşullarına göre artırılır.",
                        "Konut kiralarında artış TÜFE 12 aylık ortalamasını geçemez.",
                        "Artış oranının yasal TÜFE sınırına bağlanmasını öneriyorum.")
                ]))
        };

        var handler = new CreateAnalysisCommandHandler(dbContext, aiClient);
        await using var stream = new MemoryStream(Encoding.UTF8.GetBytes("%PDF-1.4 fake contract"));

        var command = new CreateAnalysisCommand(
            user.Id,
            "Kadıköy Kira Sözleşmesi",
            ContractType.RENTAL,
            UserRole.TENANT,
            [new AnalysisFileUpload(stream, "sozlesme.pdf", "application/pdf", stream.Length)]);

        var result = await handler.Handle(command, CancellationToken.None);

        Assert.Equal(1, aiClient.CallCount);
        Assert.Single(aiClient.LastFiles!);
        Assert.Equal("Kadıköy Kira Sözleşmesi", result.Title);
        Assert.Equal(72, result.RiskScore);
        Assert.Equal(2, result.Findings.Count);
        Assert.Equal(2, result.RemainingCredits);

        var updatedUser = await dbContext.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id);
        Assert.Equal(2, updatedUser.RemainingCredits);

        var savedAnalysis = await dbContext.ContractAnalyses
            .AsNoTracking()
            .Include(a => a.RiskFindings)
            .SingleAsync(a => a.Id == result.Id);
        Assert.Equal(user.Id, savedAnalysis.UserId);
        Assert.Equal(2, savedAnalysis.RiskFindings.Count);
    }

    [Fact]
    public async Task Handle_WhenRemainingCreditsIsZero_ThrowsInsufficientCreditsWithoutCallingAiService()
    {
        await using var dbContext = TestDbContextFactory.Create();
        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = "nocredits@example.com",
            PasswordHash = "hashed",
            RemainingCredits = 0
        };
        dbContext.Users.Add(user);
        await dbContext.SaveChangesAsync();

        var aiClient = new FakeAiServiceClient();
        var handler = new CreateAnalysisCommandHandler(dbContext, aiClient);
        await using var stream = new MemoryStream(Encoding.UTF8.GetBytes("%PDF-1.4 fake contract"));

        var command = new CreateAnalysisCommand(
            user.Id,
            "Test",
            ContractType.RENTAL,
            UserRole.TENANT,
            [new AnalysisFileUpload(stream, "sozlesme.pdf", "application/pdf", stream.Length)]);

        await Assert.ThrowsAsync<InsufficientCreditsException>(
            () => handler.Handle(command, CancellationToken.None));

        Assert.Equal(0, aiClient.CallCount);
        Assert.Equal(0, await dbContext.ContractAnalyses.CountAsync());
    }

    [Fact]
    public async Task Handle_WhenAiServiceThrowsUnprocessableDocument_DoesNotDecrementCreditOrPersistAnalysis()
    {
        await using var dbContext = TestDbContextFactory.Create();
        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = "blurry@example.com",
            PasswordHash = "hashed",
            RemainingCredits = 3
        };
        dbContext.Users.Add(user);
        await dbContext.SaveChangesAsync();

        var aiClient = new FakeAiServiceClient
        {
            Handler = (_, _, _, _) =>
                throw new UnprocessableDocumentException("Belgeden yeterli metin çıkarılamadı.")
        };

        var handler = new CreateAnalysisCommandHandler(dbContext, aiClient);
        await using var stream = new MemoryStream(Encoding.UTF8.GetBytes("blurry image bytes"));

        var command = new CreateAnalysisCommand(
            user.Id,
            null,
            ContractType.GENERAL,
            UserRole.SIGNER,
            [new AnalysisFileUpload(stream, "blurry.jpg", "image/jpeg", stream.Length)]);

        var exception = await Assert.ThrowsAsync<UnprocessableDocumentException>(
            () => handler.Handle(command, CancellationToken.None));

        Assert.Equal("Belgeden yeterli metin çıkarılamadı.", exception.Message);
        Assert.Equal(1, aiClient.CallCount);

        var unchangedUser = await dbContext.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id);
        Assert.Equal(3, unchangedUser.RemainingCredits);
        Assert.Equal(0, await dbContext.ContractAnalyses.CountAsync());
    }
}
