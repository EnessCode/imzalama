from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
import fitz

from app.core.config import Settings, get_settings
from app.main import app
from app.schemas.analysis import (
    LEGAL_DISCLAIMER,
    LlmAnalysisResult,
    RiskFinding,
    RiskSeverity,
)
from app.services.extractor import UNREADABLE_DOCUMENT_MESSAGE

TEST_INTERNAL_KEY = "test-internal-secret-key"


def _override_settings() -> Settings:
    return Settings(
        INTERNAL_API_KEY=TEST_INTERNAL_KEY,
        LLM_API_KEY="test-llm-key",
        LLM_BASE_URL="https://api.openai.com/v1",
        LLM_MODEL="gpt-4o-mini",
    )


def _create_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    if text:
        page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


client = TestClient(app)


def test_health_endpoint_returns_200_without_auth() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "ai-service"}


def test_analyze_rejects_missing_or_invalid_api_key() -> None:
    app.dependency_overrides[get_settings] = _override_settings
    try:
        pdf_bytes = _create_pdf_bytes("Örnek metin")
        files = {"file": ("contract.pdf", pdf_bytes, "application/pdf")}
        data = {"contract_type": "RENTAL", "user_role": "TENANT"}

        res_missing = client.post("/analyze", files=files, data=data)
        assert res_missing.status_code == 401

        res_invalid = client.post(
            "/analyze",
            files=files,
            data=data,
            headers={"X-Internal-Api-Key": "wrong-key"},
        )
        assert res_invalid.status_code == 401
    finally:
        app.dependency_overrides.clear()


def test_analyze_returns_422_for_unreadable_document() -> None:
    app.dependency_overrides[get_settings] = _override_settings
    try:
        # Empty/near-empty PDF where OCR fallback also returns too little text
        pdf_bytes = _create_pdf_bytes("Kısa")
        files = {"file": ("blurry.pdf", pdf_bytes, "application/pdf")}
        data = {"contract_type": "RENTAL", "user_role": "TENANT"}

        with patch("app.services.extractor._run_ocr_on_image", return_value="abc"):
            response = client.post(
                "/analyze",
                files=files,
                data=data,
                headers={"X-Internal-Api-Key": TEST_INTERNAL_KEY},
            )

        assert response.status_code == 422
        assert response.json()["detail"] == UNREADABLE_DOCUMENT_MESSAGE
    finally:
        app.dependency_overrides.clear()


def test_analyze_pipeline_masks_pii_and_scores_deterministically() -> None:
    app.dependency_overrides[get_settings] = _override_settings
    try:
        contract_text = (
            "KONUT KIRA SOZLESMESI. Kiraci TC 10000000146 ve IBAN TR330006100519786457841326 "
            "ile aylik kira bedeli yuzde 100 artirilacaktir ve 6 aylik depozito alinacaktir."
        )
        pdf_bytes = _create_pdf_bytes(contract_text)
        mocked_llm_result = LlmAnalysisResult(
            title="Konut Kira Sözleşmesi Analizi",
            summary="Sözleşmede kiracı aleyhine kritik riskler bulunmaktadır.",
            findings=[
                RiskFinding(
                    severity=RiskSeverity.CRITICAL,
                    category="Depozito",
                    title="Yasal Sınırı Aşan Depozito",
                    quoted_clause="6 aylik depozito alinacaktir.",
                    explanation="TBK uyarınca depozito en fazla 3 aylık kira bedeli olabilir.",
                    suggested_action="Depozito tutarının en fazla 3 aylık kira bedeli olarak güncellenmesini rica ederim.",
                ),
                RiskFinding(
                    severity=RiskSeverity.WARNING,
                    category="Kira Artışı",
                    title="Yüksek Kira Artış Oranı",
                    quoted_clause="aylik kira bedeli yuzde 100 artirilacaktir",
                    explanation="Kira artışı 12 aylık TÜFE ortalamasını aşamaz.",
                    suggested_action="Artış oranının 12 aylık TÜFE ortalaması ile sınırlandırılmasını öneririm.",
                ),
            ],
        )

        with patch(
            "app.routers.analyze.analyze_contract_with_llm",
            new=AsyncMock(return_value=mocked_llm_result),
        ) as mock_llm:
            response = client.post(
                "/analyze",
                files={"file": ("kira.pdf", pdf_bytes, "application/pdf")},
                data={"contract_type": "RENTAL", "user_role": "TENANT"},
                headers={"X-Internal-Api-Key": TEST_INTERNAL_KEY},
            )

        assert response.status_code == 200
        body = response.json()
        # 100 - 20 (CRITICAL) - 8 (WARNING) = 72
        assert body["risk_score"] == 72
        assert body["masked_pii_count"] == 2
        assert body["page_count"] == 1
        assert body["contract_type"] == "RENTAL"
        assert body["user_role"] == "TENANT"
        assert body["disclaimer"] == LEGAL_DISCLAIMER
        assert len(body["findings"]) == 2

        # Verify raw PII never reached the LLM
        sent_masked_text = mock_llm.call_args.kwargs["masked_text"]
        assert "10000000146" not in sent_masked_text
        assert "TR330006100519786457841326" not in sent_masked_text
        assert "[TC_NO]" in sent_masked_text
        assert "[IBAN]" in sent_masked_text
    finally:
        app.dependency_overrides.clear()
