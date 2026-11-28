using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;
using Imzalama.Application.Common.Exceptions;
using Imzalama.Application.Common.Interfaces;
using Imzalama.Application.Common.Models;
using Imzalama.Domain.Enums;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Imzalama.Infrastructure.AiService;

public sealed class AiServiceClient(
    HttpClient httpClient,
    IOptions<AiServiceSettings> options,
    ILogger<AiServiceClient> logger) : IAiServiceClient
{
    private const string InternalApiKeyHeader = "X-Internal-Api-Key";
    private const string DefaultUnprocessableMessage =
        "Belge okunamadı veya analiz edilemedi. Lütfen daha net bir PDF veya fotoğraf yükleyiniz.";
    private const string DefaultUnavailableMessage =
        "Analiz servisine şu anda ulaşılamıyor. Lütfen daha sonra tekrar deneyiniz.";

    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    public async Task<AiAnalysisResponse> AnalyzeContractAsync(
        IReadOnlyList<AnalysisFileUpload> files,
        ContractType contractType,
        UserRole userRole,
        CancellationToken cancellationToken = default)
    {
        var settings = options.Value;

        if (string.IsNullOrWhiteSpace(settings.BaseUrl) || string.IsNullOrWhiteSpace(settings.InternalApiKey))
        {
            logger.LogError("AiService configuration is missing BaseUrl or InternalApiKey.");
            throw new AiServiceUnavailableException(DefaultUnavailableMessage);
        }

        var endpointUri = new Uri(
            new Uri(settings.BaseUrl.TrimEnd('/') + "/"),
            "analyze");

        using var formContent = new MultipartFormDataContent();

        foreach (var file in files)
        {
            var streamContent = new StreamContent(file.FileStream);
            if (MediaTypeHeaderValue.TryParse(file.ContentType, out var parsedMediaType))
            {
                streamContent.Headers.ContentType = parsedMediaType;
            }

            formContent.Add(streamContent, "files", file.FileName);
        }

        formContent.Add(new StringContent(contractType.ToString()), "contract_type");
        formContent.Add(new StringContent(userRole.ToString()), "user_role");

        using var request = new HttpRequestMessage(HttpMethod.Post, endpointUri)
        {
            Content = formContent
        };
        request.Headers.Add(InternalApiKeyHeader, settings.InternalApiKey);

        HttpResponseMessage response;
        try
        {
            response = await httpClient.SendAsync(
                request,
                HttpCompletionOption.ResponseHeadersRead,
                cancellationToken);
        }
        catch (OperationCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogError(ex, "AI service request timed out after {TimeoutSeconds}s.", settings.TimeoutSeconds);
            throw new AiServiceUnavailableException(
                "Analiz işlemi zaman aşımına uğradı. Lütfen daha sonra tekrar deneyiniz.",
                ex);
        }
        catch (HttpRequestException ex)
        {
            logger.LogError(ex, "Failed to connect to AI service at {EndpointUri}.", endpointUri);
            throw new AiServiceUnavailableException(DefaultUnavailableMessage, ex);
        }

        using (response)
        {
            if (response.StatusCode == HttpStatusCode.UnprocessableEntity)
            {
                var errorBody = await response.Content.ReadAsStringAsync(cancellationToken);
                var detail = ExtractFastApiDetail(errorBody) ?? DefaultUnprocessableMessage;
                logger.LogWarning("AI service rejected document with 422: {Detail}", detail);
                throw new UnprocessableDocumentException(detail);
            }

            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync(cancellationToken);
                logger.LogError(
                    "AI service returned unexpected status {StatusCode}: {Body}",
                    (int)response.StatusCode,
                    errorBody);
                throw new AiServiceUnavailableException(DefaultUnavailableMessage);
            }

            await using var responseStream = await response.Content.ReadAsStreamAsync(cancellationToken);
            var parsedResponse = await JsonSerializer.DeserializeAsync<AiAnalysisResponse>(
                responseStream,
                SerializerOptions,
                cancellationToken);

            if (parsedResponse is null)
            {
                logger.LogError("AI service returned an empty JSON response.");
                throw new AiServiceUnavailableException(DefaultUnavailableMessage);
            }

            return parsedResponse;
        }
    }

    private static string? ExtractFastApiDetail(string body)
    {
        if (string.IsNullOrWhiteSpace(body))
        {
            return null;
        }

        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("detail", out var detailElement) &&
                detailElement.ValueKind == JsonValueKind.String)
            {
                return detailElement.GetString();
            }
        }
        catch (JsonException)
        {
            // Ignore malformed error body and fall back to default Turkish message.
        }

        return null;
    }
}
