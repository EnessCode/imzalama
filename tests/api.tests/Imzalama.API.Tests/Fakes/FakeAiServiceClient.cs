using Imzalama.Application.Common.Interfaces;
using Imzalama.Application.Common.Models;
using Imzalama.Domain.Enums;

namespace Imzalama.API.Tests.Fakes;

public sealed class FakeAiServiceClient : IAiServiceClient
{
    public int CallCount { get; private set; }
    public Func<Stream, string, string, ContractType, UserRole, CancellationToken, Task<AiAnalysisResponse>>? Handler { get; set; }

    public Task<AiAnalysisResponse> AnalyzeContractAsync(
        Stream fileStream,
        string fileName,
        string contentType,
        ContractType contractType,
        UserRole userRole,
        CancellationToken cancellationToken = default)
    {
        CallCount++;

        if (Handler is not null)
        {
            return Handler(fileStream, fileName, contentType, contractType, userRole, cancellationToken);
        }

        throw new InvalidOperationException("FakeAiServiceClient.Handler was not configured.");
    }
}
