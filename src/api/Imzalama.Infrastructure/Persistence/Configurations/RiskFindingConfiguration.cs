using Imzalama.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Imzalama.Infrastructure.Persistence.Configurations;

public sealed class RiskFindingConfiguration : IEntityTypeConfiguration<RiskFinding>
{
    public void Configure(EntityTypeBuilder<RiskFinding> builder)
    {
        builder.ToTable("RiskFindings");

        builder.HasKey(f => f.Id);

        builder.Property(f => f.Severity)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(f => f.Category)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(f => f.Title)
            .IsRequired()
            .HasMaxLength(300);

        builder.Property(f => f.QuotedClause)
            .IsRequired();

        builder.Property(f => f.Explanation)
            .IsRequired();

        builder.Property(f => f.SuggestedAction)
            .IsRequired(false);

        builder.HasIndex(f => f.AnalysisId)
            .HasDatabaseName("IX_RiskFindings_AnalysisId");
    }
}
