using FluentValidation;

namespace Imzalama.Application.Features.Analyses.Queries.GetUserAnalyses;

public sealed class GetUserAnalysesQueryValidator : AbstractValidator<GetUserAnalysesQuery>
{
    public GetUserAnalysesQueryValidator()
    {
        RuleFor(x => x.UserId)
            .NotEmpty();

        RuleFor(x => x.Page)
            .GreaterThanOrEqualTo(1)
            .WithMessage("Sayfa numarası en az 1 olmalıdır.");

        RuleFor(x => x.PageSize)
            .InclusiveBetween(1, 100)
            .WithMessage("Sayfa boyutu 1 ile 100 arasında olmalıdır.");
    }
}
