using Imzalama.Application.Features.Auth.DTOs;
using MediatR;

namespace Imzalama.Application.Features.Auth.Queries.LoginUser;

public sealed record LoginUserQuery(
    string Email,
    string Password) : IRequest<AuthResponseDto>;
