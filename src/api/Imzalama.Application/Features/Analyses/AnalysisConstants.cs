namespace Imzalama.Application.Features.Analyses;

public static class AnalysisConstants
{
    public const string LegalDisclaimer =
        "Bu rapor yapay zeka destekli ön bilgilendirmedir; hukuki danışmanlık yerine geçmez.";

    public const long MaxFileSizeBytes = 10 * 1024 * 1024; // 10 MB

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
}
