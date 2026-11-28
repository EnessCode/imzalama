using Imzalama.Application.Common.Models;
using Imzalama.Domain.Enums;

namespace Imzalama.Application.Common.Interfaces;

public interface IAiServiceClient
{
    Task<AiAnalysisResponse> AnalyzeContractAsync(
        IReadOnlyList<AnalysisFileUpload> files,
        ContractType contractType,
        UserRole userRole,
        CancellationToken cancellationToken = default);
}
