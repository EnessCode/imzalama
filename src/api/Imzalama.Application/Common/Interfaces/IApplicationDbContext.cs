using Imzalama.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.Application.Common.Interfaces;

public interface IApplicationDbContext
{
    DbSet<User> Users { get; }
    DbSet<ContractAnalysis> ContractAnalyses { get; }
    DbSet<RiskFinding> RiskFindings { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
