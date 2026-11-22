namespace Imzalama.Infrastructure.AiService;

public sealed class AiServiceSettings
{
    public const string SectionName = "AiService";

    public string BaseUrl { get; init; } = string.Empty;
    public string InternalApiKey { get; init; } = string.Empty;
    public int TimeoutSeconds { get; init; } = 120;
}
