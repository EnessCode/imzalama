from collections.abc import Sequence

from app.schemas.analysis import RiskFinding, RiskSeverity


def calculate_risk_score(findings: Sequence[RiskFinding]) -> int:
    """
    Deterministically compute the contract risk score (10-100).

    Formula (ADR-003):
        max(10, min(100, 100 - (critical_count * 20) - (warning_count * 8)))
    """
    critical_count = sum(1 for item in findings if item.severity == RiskSeverity.CRITICAL)
    warning_count = sum(1 for item in findings if item.severity == RiskSeverity.WARNING)

    raw_score = 100 - (critical_count * 20) - (warning_count * 8)
    return max(10, min(100, raw_score))
