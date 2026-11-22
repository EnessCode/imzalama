namespace Imzalama.Application.Features.Auth.DTOs;

public sealed record AuthResponseDto(
    string Token,
    UserProfileDto User);
