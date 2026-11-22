using Imzalama.Application.Common.Interfaces;
using Imzalama.Infrastructure.AiService;
using Imzalama.Infrastructure.Authentication;
using Imzalama.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Imzalama.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection");

        services.AddDbContext<ImzalamaDbContext>(options =>
            options.UseNpgsql(
                connectionString,
                npgsqlOptions => npgsqlOptions.MigrationsAssembly(typeof(ImzalamaDbContext).Assembly.FullName)));

        services.AddScoped<IApplicationDbContext>(provider =>
            provider.GetRequiredService<ImzalamaDbContext>());

        services.Configure<JwtSettings>(configuration.GetSection(JwtSettings.SectionName));
        services.AddSingleton<IPasswordHasher, PasswordHasherService>();
        services.AddSingleton<IJwtTokenGenerator, JwtTokenGenerator>();

        services.Configure<AiServiceSettings>(configuration.GetSection(AiServiceSettings.SectionName));
        services.AddHttpClient<IAiServiceClient, AiServiceClient>((provider, client) =>
        {
            var settings = provider.GetRequiredService<IOptions<AiServiceSettings>>().Value;
            var timeoutSeconds = settings.TimeoutSeconds > 0 ? settings.TimeoutSeconds : 120;
            client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);
        });

        return services;
    }
}
