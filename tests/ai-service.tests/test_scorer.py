from app.schemas.analysis import RiskFinding, RiskSeverity
from app.services.scorer import calculate_risk_score


def _make_finding(severity: RiskSeverity) -> RiskFinding:
    return RiskFinding(
        severity=severity,
        category="Genel",
        title="Örnek Bulgu",
        quoted_clause="Örnek sözleşme maddesi.",
        explanation="Örnek açıklama.",
        suggested_action=None,
    )


class TestDeterministicRiskScoring:
    def test_no_findings_returns_100(self) -> None:
        assert calculate_risk_score([]) == 100

    def test_safe_findings_do_not_reduce_score(self) -> None:
        findings = [_make_finding(RiskSeverity.SAFE) for _ in range(5)]
        assert calculate_risk_score(findings) == 100

    def test_single_critical_reduces_by_20(self) -> None:
        findings = [_make_finding(RiskSeverity.CRITICAL)]
        assert calculate_risk_score(findings) == 80

    def test_single_warning_reduces_by_8(self) -> None:
        findings = [_make_finding(RiskSeverity.WARNING)]
        assert calculate_risk_score(findings) == 92

    def test_mixed_findings_exact_formula(self) -> None:
        # 100 - (2 * 20) - (3 * 8) = 100 - 40 - 24 = 36
        findings = [
            _make_finding(RiskSeverity.CRITICAL),
            _make_finding(RiskSeverity.CRITICAL),
            _make_finding(RiskSeverity.WARNING),
            _make_finding(RiskSeverity.WARNING),
            _make_finding(RiskSeverity.WARNING),
            _make_finding(RiskSeverity.SAFE),
        ]
        assert calculate_risk_score(findings) == 36

    def test_floor_clamped_at_10(self) -> None:
        # 100 - (5 * 20) = 0 -> clamped to 10
        findings = [_make_finding(RiskSeverity.CRITICAL) for _ in range(5)]
        assert calculate_risk_score(findings) == 10

    def test_extreme_findings_still_clamped_at_10(self) -> None:
        findings = [_make_finding(RiskSeverity.CRITICAL) for _ in range(12)] + [
            _make_finding(RiskSeverity.WARNING) for _ in range(10)
        ]
        assert calculate_risk_score(findings) == 10
