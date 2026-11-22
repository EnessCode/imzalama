namespace Imzalama.Application.Common.Exceptions;

public sealed class UnprocessableDocumentException(string message) : Exception(message);
