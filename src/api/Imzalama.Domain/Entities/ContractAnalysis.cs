using Imzalama.Domain.Enums;

namespace Imzalama.Domain.Entities;

public class ContractAnalysis
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Title { get; set; } = string.Empty;
    public ContractType ContractType { get; set; }
    public UserRole UserRole { get; set; }
    public int RiskScore { get; set; }
    public string Summary { get; set; } = string.Empty;
    public int MaskedPiiCount { get; set; }
    public int PageCount { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public User User { get; set; } = null!;
    public ICollection<RiskFinding> RiskFindings { get; set; } = new List<RiskFinding>();
}
