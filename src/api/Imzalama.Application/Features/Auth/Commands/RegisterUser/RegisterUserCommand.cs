using Imzalama.Application.Features.Auth.DTOs;
using MediatR;

namespace Imzalama.Application.Features.Auth.Commands.RegisterUser;

public sealed record RegisterUserCommand(
    string Email,
    string Password) : IRequest<AuthResponseDto>;
