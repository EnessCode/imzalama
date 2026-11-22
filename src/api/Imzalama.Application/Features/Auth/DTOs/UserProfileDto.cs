namespace Imzalama.Application.Features.Auth.DTOs;

public sealed record UserProfileDto(
    Guid Id,
    string Email,
    int RemainingCredits);
