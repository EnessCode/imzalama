using FluentValidation;

namespace Imzalama.Application.Features.Analyses.Commands.CreateAnalysis;

public sealed class CreateAnalysisCommandValidator : AbstractValidator<CreateAnalysisCommand>
{
    public CreateAnalysisCommandValidator()
    {
        RuleFor(x => x.UserId)
            .NotEmpty();

        RuleFor(x => x.Title)
            .MaximumLength(300)
            .When(x => !string.IsNullOrWhiteSpace(x.Title))
            .WithMessage("Başlık en fazla 300 karakter olabilir.");

        RuleFor(x => x.ContractType)
            .IsInEnum()
            .WithMessage("Geçersiz sözleşme türü.");

        RuleFor(x => x.UserRole)
            .IsInEnum()
            .WithMessage("Geçersiz kullanıcı rolü.");

        RuleFor(x => x.FileStream)
            .NotNull()
            .WithMessage("Dosya yüklenmesi zorunludur.");

        RuleFor(x => x.FileSize)
            .GreaterThan(0)
            .WithMessage("Yüklenen dosya boş olamaz.")
            .LessThanOrEqualTo(AnalysisConstants.MaxFileSizeBytes)
            .WithMessage("Dosya boyutu en fazla 10 MB olabilir.");

        RuleFor(x => x.FileName)
            .NotEmpty()
            .WithMessage("Dosya adı zorunludur.")
            .Must(HaveAllowedExtension)
            .WithMessage("Yalnızca .pdf, .jpg, .jpeg, .png ve .webp uzantılı dosyalar desteklenmektedir.");

        RuleFor(x => x.ContentType)
            .NotEmpty()
            .WithMessage("Dosya içerik türü (MIME type) zorunludur.")
            .Must(BeAllowedContentType)
            .WithMessage("Desteklenmeyen dosya türü. Yalnızca PDF, JPEG, PNG ve WEBP dosyaları kabul edilir.");
    }

    private static bool HaveAllowedExtension(string? fileName)
    {
        if (string.IsNullOrWhiteSpace(fileName))
        {
            return false;
        }

        var extension = Path.GetExtension(fileName);
        return !string.IsNullOrWhiteSpace(extension)
            && AnalysisConstants.AllowedExtensions.Contains(extension);
    }

    private static bool BeAllowedContentType(string? contentType)
    {
        if (string.IsNullOrWhiteSpace(contentType))
        {
            return false;
        }

        var mediaType = contentType.Split(';')[0].Trim();
        return AnalysisConstants.AllowedContentTypes.Contains(mediaType);
    }
}
