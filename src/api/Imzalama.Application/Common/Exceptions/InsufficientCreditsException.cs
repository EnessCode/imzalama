namespace Imzalama.Application.Common.Exceptions;

public sealed class InsufficientCreditsException(string message) : Exception(message);
