using Imzalama.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Imzalama.Infrastructure.Persistence.Configurations;

public sealed class ContractAnalysisConfiguration : IEntityTypeConfiguration<ContractAnalysis>
{
    public void Configure(EntityTypeBuilder<ContractAnalysis> builder)
    {
        builder.ToTable("ContractAnalyses");

        builder.HasKey(a => a.Id);

        builder.Property(a => a.Title)
            .IsRequired()
            .HasMaxLength(300);

        builder.Property(a => a.ContractType)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(a => a.UserRole)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(a => a.RiskScore)
            .IsRequired();

        builder.Property(a => a.Summary)
            .IsRequired();

        builder.Property(a => a.MaskedPiiCount)
            .IsRequired();

        builder.Property(a => a.PageCount)
            .IsRequired();

        builder.Property(a => a.CreatedAt)
            .IsRequired();

        builder.HasIndex(a => new { a.UserId, a.CreatedAt })
            .HasDatabaseName("IX_ContractAnalyses_UserId_CreatedAt");

        builder.HasMany(a => a.RiskFindings)
            .WithOne(f => f.Analysis)
            .HasForeignKey(f => f.AnalysisId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
