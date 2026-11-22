using Imzalama.Application.Common.Interfaces;
using Imzalama.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.Infrastructure.Persistence;

public sealed class ImzalamaDbContext(DbContextOptions<ImzalamaDbContext> options)
    : DbContext(options), IApplicationDbContext
{
    public DbSet<User> Users => Set<User>();
    public DbSet<ContractAnalysis> ContractAnalyses => Set<ContractAnalysis>();
    public DbSet<RiskFinding> RiskFindings => Set<RiskFinding>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ImzalamaDbContext).Assembly);
    }
}
