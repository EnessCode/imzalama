using Imzalama.Application.Common.Exceptions;
using Imzalama.Application.Common.Interfaces;
using Imzalama.Application.Features.Auth.DTOs;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Imzalama.Application.Features.Auth.Queries.GetCurrentUser;

public sealed class GetCurrentUserQueryHandler(
    IApplicationDbContext dbContext) : IRequestHandler<GetCurrentUserQuery, UserProfileDto>
{
    public async Task<UserProfileDto> Handle(GetCurrentUserQuery request, CancellationToken cancellationToken)
    {
        var profile = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == request.UserId)
            .Select(u => new UserProfileDto(u.Id, u.Email, u.RemainingCredits))
            .FirstOrDefaultAsync(cancellationToken);

        if (profile is null)
        {
            throw new NotFoundException("User account not found.");
        }

        return profile;
    }
}
