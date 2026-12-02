import asyncio
import logging
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import psycopg2
import pytest

from app.core.config import Settings
from app.schemas.analysis import (
    ContractType,
    LlmAnalysisResult,
    RiskFinding,
    RiskSeverity,
    UserRole,
)
from app.services.llm_analyzer import analyze_contract_with_llm


def _make_settings() -> Settings:
    return Settings(
        INTERNAL_API_KEY="test-internal-key",
        LLM_API_KEY="test-llm-key",
        LLM_BASE_URL="https://api.openai.com/v1",
        LLM_MODEL="gemini-2.5-flash",
    )


def _make_fake_openai_client(parsed_result: LlmAnalysisResult) -> MagicMock:
    completion = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(parsed=parsed_result))]
    )
    fake_client = MagicMock()
    fake_client.beta.chat.completions.parse = AsyncMock(return_value=completion)
    return fake_client


def test_rag_articles_formatted_and_injected_into_prompt() -> None:
    long_contract_text = ("Kira depozitosu 6 aylik kira bedelidir. " * 80)  # > 2000 chars
    expected_result = LlmAnalysisResult(
        title="Konut Kira Sözleşmesi Analizi",
        summary="Depozito sınırı aşılmıştır.",
        findings=[
            RiskFinding(
                severity=RiskSeverity.CRITICAL,
                category="Depozito",
                title="Yüksek Depozito",
                quoted_clause="Kira depozitosu 6 aylik kira bedelidir.",
                explanation="TBK Md. 342 uyarınca depozito en fazla 3 aylık kira bedeli olabilir.",
                suggested_action="Depozito bedelinin 3 aylık kira tutarına indirilmesini rica ederim.",
            )
        ],
    )
    rag_rows = [
        {
            "law_code": "TBK",
            "article_no": "342",
            "title": "Kiracının Güvence Vermesi (Depozito)",
            "content": "Konut ve çatılı işyeri kiralarında depozito bedeli en fazla üç aylık kira tutarı kadar olabilir.",
            "similarity": 0.9123,
        },
        {
            "law_code": "TBK",
            "article_no": "344",
            "title": "Kira Bedelinin Belirlenmesi",
            "content": "Yenilenen kira dönemlerinde uygulanacak artış oranı TÜFE on iki aylık ortalamasını geçemez.",
            "similarity": 0.8011,
        },
    ]
    fake_openai = _make_fake_openai_client(expected_result)

    with (
        patch("app.services.llm_analyzer.search_articles", return_value=rag_rows) as mock_search,
        patch("app.services.llm_analyzer.AsyncOpenAI", return_value=fake_openai),
    ):
        result = asyncio.run(
            analyze_contract_with_llm(
                masked_text=long_contract_text,
                contract_type=ContractType.RENTAL,
                user_role=UserRole.TENANT,
                settings=_make_settings(),
            )
        )

    assert result == expected_result
    mock_search.assert_called_once_with(long_contract_text[:2000], top_k=5)

    parse_call = fake_openai.beta.chat.completions.parse.call_args
    messages = parse_call.kwargs["messages"]
    system_message = messages[0]["content"]
    assert "[TBK Md. 342] Kiracının Güvence Vermesi (Depozito): Konut ve çatılı işyeri kiralarında" in system_message
    assert "[TBK Md. 344] Kira Bedelinin Belirlenmesi:" in system_message
    assert "öncelikle aşağıdaki güncel kanun metinlerini esas al" in system_message
    assert "`explanation` alanında" in system_message
    assert "TBK Md. 342 uyarınca..." in system_message
    assert "4857 sayılı İş Kanunu Md. 41 uyarınca..." in system_message


def test_rag_database_failure_logs_warning_and_falls_back_gracefully(
    caplog: pytest.LogCaptureFixture,
) -> None:
    contract_text = "Is sozlesmesi deneme suresi 4 aydir."
    expected_result = LlmAnalysisResult(
        title="İş Sözleşmesi Analizi",
        summary="Deneme süresi yasal sınırı aşmaktadır.",
        findings=[],
    )
    fake_openai = _make_fake_openai_client(expected_result)

    with (
        patch(
            "app.services.llm_analyzer.search_articles",
            side_effect=psycopg2.OperationalError("connection to server refused"),
        ) as mock_search,
        patch("app.services.llm_analyzer.AsyncOpenAI", return_value=fake_openai),
        caplog.at_level(logging.WARNING, logger="app.services.llm_analyzer"),
    ):
        result = asyncio.run(
            analyze_contract_with_llm(
                masked_text=contract_text,
                contract_type=ContractType.EMPLOYMENT,
                user_role=UserRole.EMPLOYEE,
                settings=_make_settings(),
            )
        )

    assert result == expected_result
    mock_search.assert_called_once_with(contract_text[:2000], top_k=5)
    assert any("falling back to standard analysis" in rec.message for rec in caplog.records)

    messages = fake_openai.beta.chat.completions.parse.call_args.kwargs["messages"]
    assert "Güncel Mevzuat Referansları" not in messages[0]["content"]
