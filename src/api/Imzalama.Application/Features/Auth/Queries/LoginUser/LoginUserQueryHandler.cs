using Imzalama.Application.Common.Exceptions;
using Imzalama.Application.Common.Interfaces;
using Imzalama.Application.Features.Auth.DTOs;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.Application.Features.Auth.Queries.LoginUser;

public sealed class LoginUserQueryHandler(
    IApplicationDbContext dbContext,
    IPasswordHasher passwordHasher,
    IJwtTokenGenerator jwtTokenGenerator) : IRequestHandler<LoginUserQuery, AuthResponseDto>
{
    public async Task<AuthResponseDto> Handle(LoginUserQuery request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

        var user = await dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Email == normalizedEmail, cancellationToken);

        if (user is null || !passwordHasher.VerifyPassword(user, user.PasswordHash, request.Password))
        {
            throw new UnauthorizedException("Invalid email or password.");
        }

        var token = jwtTokenGenerator.GenerateToken(user);
        var profile = new UserProfileDto(user.Id, user.Email, user.RemainingCredits);

        return new AuthResponseDto(token, profile);
    }
}
