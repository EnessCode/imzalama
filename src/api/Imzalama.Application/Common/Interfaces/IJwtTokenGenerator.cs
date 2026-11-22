using Imzalama.Domain.Entities;

namespace Imzalama.Application.Common.Interfaces;

public interface IJwtTokenGenerator
{
    string GenerateToken(User user);
}
