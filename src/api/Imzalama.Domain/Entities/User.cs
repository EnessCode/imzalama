namespace Imzalama.Domain.Entities;

public class User
{
    public const int DefaultInitialCredits = 3;

    public Guid Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public int RemainingCredits { get; set; } = DefaultInitialCredits;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<ContractAnalysis> ContractAnalyses { get; set; } = new List<ContractAnalysis>();
}
