namespace Imzalama.Application.Common.Models;

public sealed record AnalysisFileUpload(
    Stream FileStream,
    string FileName,
    string ContentType,
    long FileSize);
