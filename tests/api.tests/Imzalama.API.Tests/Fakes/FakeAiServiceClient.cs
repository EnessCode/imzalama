using Imzalama.Application.Common.Interfaces;
using Imzalama.Application.Common.Models;
using Imzalama.Domain.Enums;

namespace Imzalama.API.Tests.Fakes;

public sealed class FakeAiServiceClient : IAiServiceClient
{
    public int CallCount { get; private set; }
    public IReadOnlyList<AnalysisFileUpload>? LastFiles { get; private set; }
    public Func<IReadOnlyList<AnalysisFileUpload>, ContractType, UserRole, CancellationToken, Task<AiAnalysisResponse>>? Handler { get; set; }

    public Task<AiAnalysisResponse> AnalyzeContractAsync(
        IReadOnlyList<AnalysisFileUpload> files,
        ContractType contractType,
        UserRole userRole,
        CancellationToken cancellationToken = default)
    {
        CallCount++;
        LastFiles = files;

        if (Handler is not null)
        {
            return Handler(files, contractType, userRole, cancellationToken);
        }

        throw new InvalidOperationException("FakeAiServiceClient.Handler was not configured.");
    }
}
