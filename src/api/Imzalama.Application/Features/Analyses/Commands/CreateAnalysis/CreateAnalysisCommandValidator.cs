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

        RuleFor(x => x.Files)
            .NotNull()
            .WithMessage("Analiz için en az bir dosya yüklenmesi zorunludur.")
            .Must(files => files is not null && files.Count > 0)
            .WithMessage("Analiz için en az bir dosya yüklenmesi zorunludur.");

        RuleForEach(x => x.Files).ChildRules(file =>
        {
            file.RuleFor(f => f.FileStream)
                .NotNull()
                .WithMessage("Dosya içeriği okunamadı.");

            file.RuleFor(f => f.FileSize)
                .GreaterThan(0)
                .WithMessage("Yüklenen dosya boş olamaz.");

            file.RuleFor(f => f.FileName)
                .NotEmpty()
                .WithMessage("Dosya adı zorunludur.")
                .Must(HaveAllowedExtension)
                .WithMessage("Yalnızca .pdf, .jpg, .jpeg, .png ve .webp uzantılı dosyalar desteklenmektedir.");

            file.RuleFor(f => f.ContentType)
                .NotEmpty()
                .WithMessage("Dosya içerik türü (MIME type) zorunludur.")
                .Must(BeAllowedContentType)
                .WithMessage("Desteklenmeyen dosya türü. Yalnızca PDF, JPEG, PNG ve WEBP dosyaları kabul edilir.");
        });

        RuleFor(x => x.Files)
            .Custom((files, context) =>
            {
                if (files is null || files.Count == 0)
                {
                    return;
                }

                var pdfCount = 0;
                var imageCount = 0;

                foreach (var file in files)
                {
                    var isPdf = AnalysisConstants.IsPdf(file.FileName, file.ContentType);
                    var isImage = AnalysisConstants.IsImage(file.FileName, file.ContentType);

                    if (isPdf && isImage)
                    {
                        context.AddFailure(
                            nameof(CreateAnalysisCommand.Files),
                            "Dosya uzantısı ve içerik türü birbiriyle uyuşmuyor.");
                        return;
                    }

                    if (isPdf)
                    {
                        pdfCount++;
                    }
                    else if (isImage)
                    {
                        imageCount++;
                    }
                }

                if (pdfCount > 0 && imageCount > 0)
                {
                    context.AddFailure(
                        nameof(CreateAnalysisCommand.Files),
                        "PDF ve fotoğraf dosyaları aynı anda yüklenemez. Lütfen ya tek bir PDF ya da en fazla 10 fotoğraf yükleyin.");
                    return;
                }

                if (pdfCount > 0)
                {
                    if (pdfCount > 1)
                    {
                        context.AddFailure(
                            nameof(CreateAnalysisCommand.Files),
                            "Tek seferde en fazla 1 adet PDF dosyası yüklenebilir.");
                        return;
                    }

                    if (files[0].FileSize > AnalysisConstants.MaxFileSizeBytes)
                    {
                        context.AddFailure(
                            nameof(CreateAnalysisCommand.Files),
                            "PDF dosya boyutu en fazla 10 MB olabilir.");
                    }

                    return;
                }

                if (imageCount > AnalysisConstants.MaxImageCount)
                {
                    context.AddFailure(
                        nameof(CreateAnalysisCommand.Files),
                        "Tek seferde en fazla 10 adet fotoğraf yüklenebilir.");
                }

                var totalSize = files.Sum(f => f.FileSize);
                if (totalSize > AnalysisConstants.MaxTotalImagesSizeBytes)
                {
                    context.AddFailure(
                        nameof(CreateAnalysisCommand.Files),
                        "Fotoğrafların toplam boyutu en fazla 20 MB olabilir.");
                }
            });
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
        var mediaType = AnalysisConstants.NormalizeMediaType(contentType);
        return !string.IsNullOrWhiteSpace(mediaType)
            && AnalysisConstants.AllowedContentTypes.Contains(mediaType);
    }
}
