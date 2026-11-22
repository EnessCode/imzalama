using Imzalama.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.API.Tests.Fakes;

public static class TestDbContextFactory
{
    public static ImzalamaDbContext Create()
    {
        var options = new DbContextOptionsBuilder<ImzalamaDbContext>()
            .UseInMemoryDatabase(databaseName: $"ImzalamaTests_{Guid.NewGuid()}")
            .Options;

        return new ImzalamaDbContext(options);
    }
}
