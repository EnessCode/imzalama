namespace Imzalama.Application.Features.Analyses;

public static class AnalysisConstants
{
    public const string LegalDisclaimer =
        "Bu rapor yapay zeka destekli ön bilgilendirmedir; hukuki danışmanlık yerine geçmez.";

    public const long MaxFileSizeBytes = 10 * 1024 * 1024; // 10 MB (single PDF)
    public const long MaxTotalImagesSizeBytes = 20 * 1024 * 1024; // 20 MB (1-10 images total)
    public const int MaxImageCount = 10;

    public const string PdfExtension = ".pdf";
    public const string PdfContentType = "application/pdf";

    public static readonly IReadOnlySet<string> AllowedImageExtensions =
        new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            ".jpg",
            ".jpeg",
            ".png",
            ".webp"
        };

    public static readonly IReadOnlySet<string> AllowedImageContentTypes =
        new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp"
        };

    public static readonly IReadOnlySet<string> AllowedExtensions =
        new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            ".pdf",
            ".jpg",
            ".jpeg",
            ".png",
            ".webp"
        };

    public static readonly IReadOnlySet<string> AllowedContentTypes =
        new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "application/pdf",
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp"
        };

    public static string NormalizeMediaType(string? contentType) =>
        string.IsNullOrWhiteSpace(contentType)
            ? string.Empty
            : contentType.Split(';')[0].Trim();

    public static bool IsPdf(string? fileName, string? contentType)
    {
        var extension = string.IsNullOrWhiteSpace(fileName) ? string.Empty : Path.GetExtension(fileName);
        var mediaType = NormalizeMediaType(contentType);
        return string.Equals(extension, PdfExtension, StringComparison.OrdinalIgnoreCase)
            || string.Equals(mediaType, PdfContentType, StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsImage(string? fileName, string? contentType)
    {
        var extension = string.IsNullOrWhiteSpace(fileName) ? string.Empty : Path.GetExtension(fileName);
        var mediaType = NormalizeMediaType(contentType);
        return (!string.IsNullOrWhiteSpace(extension) && AllowedImageExtensions.Contains(extension))
            || (!string.IsNullOrWhiteSpace(mediaType) && AllowedImageContentTypes.Contains(mediaType));
    }
}
