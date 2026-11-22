using Imzalama.Domain.Enums;

namespace Imzalama.Domain.Entities;

public class RiskFinding
{
    public Guid Id { get; set; }
    public Guid AnalysisId { get; set; }
    public RiskSeverity Severity { get; set; }
    public string Category { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string QuotedClause { get; set; } = string.Empty;
    public string Explanation { get; set; } = string.Empty;
    public string? SuggestedAction { get; set; }

    public ContractAnalysis Analysis { get; set; } = null!;
}
