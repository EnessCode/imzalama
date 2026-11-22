using Imzalama.Application.Features.Auth.DTOs;
using MediatR;

namespace Imzalama.Application.Features.Auth.Queries.GetCurrentUser;

public sealed record GetCurrentUserQuery(Guid UserId) : IRequest<UserProfileDto>;
