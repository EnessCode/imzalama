using Imzalama.Application.Common.Models;
using Imzalama.Application.Features.Analyses;
using Imzalama.Application.Features.Analyses.Commands.CreateAnalysis;
using Imzalama.Domain.Enums;
using Xunit;

namespace Imzalama.API.Tests.Features.Analyses;

public sealed class CreateAnalysisCommandValidatorTests
{
    private readonly CreateAnalysisCommandValidator _validator = new();

    [Fact]
    public void Validate_SinglePdfUnderLimit_IsValid()
    {
        var command = new CreateAnalysisCommand(
            Guid.NewGuid(),
            "Kira Sözleşmesi",
            ContractType.RENTAL,
            UserRole.TENANT,
            [new AnalysisFileUpload(Stream.Null, "sozlesme.pdf", "application/pdf", 1024)]);

        var result = _validator.Validate(command);
        Assert.True(result.IsValid);
    }

    [Fact]
    public void Validate_MultipleImagesWithinLimits_IsValid()
    {
        var files = Enumerable.Range(1, 3)
            .Select(i => new AnalysisFileUpload(Stream.Null, $"sayfa{i}.jpg", "image/jpeg", 2 * 1024 * 1024))
            .ToList();

        var command = new CreateAnalysisCommand(
            Guid.NewGuid(),
            null,
            ContractType.GENERAL,
            UserRole.SIGNER,
            files);

        var result = _validator.Validate(command);
        Assert.True(result.IsValid);
    }

    [Fact]
    public void Validate_MixedPdfAndImage_FailsWithClearMessage()
    {
        var command = new CreateAnalysisCommand(
            Guid.NewGuid(),
            null,
            ContractType.RENTAL,
            UserRole.TENANT,
            [
                new AnalysisFileUpload(Stream.Null, "sozlesme.pdf", "application/pdf", 1024),
                new AnalysisFileUpload(Stream.Null, "sayfa1.jpg", "image/jpeg", 1024)
            ]);

        var result = _validator.Validate(command);
        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.ErrorMessage.Contains("PDF ve fotoğraf dosyaları aynı anda yüklenemez"));
    }

    [Fact]
    public void Validate_MoreThanTenImages_Fails()
    {
        var files = Enumerable.Range(1, 11)
            .Select(i => new AnalysisFileUpload(Stream.Null, $"sayfa{i}.png", "image/png", 1024))
            .ToList();

        var command = new CreateAnalysisCommand(
            Guid.NewGuid(),
            null,
            ContractType.GENERAL,
            UserRole.SIGNER,
            files);

        var result = _validator.Validate(command);
        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.ErrorMessage.Contains("en fazla 10 adet fotoğraf"));
    }

    [Fact]
    public void Validate_TotalImagesOver20Mb_Fails()
    {
        var files = Enumerable.Range(1, 5)
            .Select(i => new AnalysisFileUpload(Stream.Null, $"sayfa{i}.jpg", "image/jpeg", 5 * 1024 * 1024))
            .ToList();

        var command = new CreateAnalysisCommand(
            Guid.NewGuid(),
            null,
            ContractType.GENERAL,
            UserRole.SIGNER,
            files);

        var result = _validator.Validate(command);
        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.ErrorMessage.Contains("en fazla 20 MB"));
    }

    [Fact]
    public void Validate_EmptyFiles_Fails()
    {
        var command = new CreateAnalysisCommand(
            Guid.NewGuid(),
            null,
            ContractType.GENERAL,
            UserRole.SIGNER,
            []);

        var result = _validator.Validate(command);
        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.ErrorMessage.Contains("en az bir dosya"));
    }

    [Fact]
    public void Validate_PdfOver10Mb_Fails()
    {
        var command = new CreateAnalysisCommand(
            Guid.NewGuid(),
            null,
            ContractType.RENTAL,
            UserRole.TENANT,
            [new AnalysisFileUpload(Stream.Null, "buyuk.pdf", "application/pdf", AnalysisConstants.MaxFileSizeBytes + 1)]);

        var result = _validator.Validate(command);
        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.ErrorMessage.Contains("en fazla 10 MB"));
    }
}
