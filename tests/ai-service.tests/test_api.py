import io
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient
import fitz
from PIL import Image

from app.core.config import Settings, get_settings
from app.main import app
from app.schemas.analysis import (
    LEGAL_DISCLAIMER,
    LlmAnalysisResult,
    RiskFinding,
    RiskSeverity,
)
from app.services.extractor import (
    MIXED_UPLOAD_MESSAGE,
    TOO_MANY_IMAGES_MESSAGE,
    UNREADABLE_DOCUMENT_MESSAGE,
    _run_ocr_on_image,
)

TEST_INTERNAL_KEY = "test-internal-secret-key"


def _override_settings() -> Settings:
    return Settings(
        INTERNAL_API_KEY=TEST_INTERNAL_KEY,
        LLM_API_KEY="test-llm-key",
        LLM_BASE_URL="https://api.openai.com/v1",
        LLM_MODEL="gemini-2.5-flash",
    )


def _create_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    if text:
        page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _create_image_bytes(
    fmt: str = "JPEG",
    mode: str = "RGB",
    size: tuple[int, int] = (120, 80),
) -> bytes:
    image = Image.new(mode, size, color=(255, 255, 255) if mode == "RGB" else (255, 255, 255, 255))
    buf = io.BytesIO()
    image.save(buf, format=fmt)
    return buf.getvalue()


client = TestClient(app)


def test_health_endpoint_returns_200_without_auth() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "ai-service"}


def test_analyze_rejects_missing_or_invalid_api_key() -> None:
    app.dependency_overrides[get_settings] = _override_settings
    try:
        pdf_bytes = _create_pdf_bytes("Örnek metin")
        files = [("files", ("contract.pdf", pdf_bytes, "application/pdf"))]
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
        pdf_bytes = _create_pdf_bytes("Kısa")
        files = [("files", ("blurry.pdf", pdf_bytes, "application/pdf"))]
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
                files=[("files", ("kira.pdf", pdf_bytes, "application/pdf"))],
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

        sent_masked_text = mock_llm.call_args.kwargs["masked_text"]
        assert "10000000146" not in sent_masked_text
        assert "TR330006100519786457841326" not in sent_masked_text
        assert "[TC_NO]" in sent_masked_text
        assert "[IBAN]" in sent_masked_text
    finally:
        app.dependency_overrides.clear()


def test_analyze_multi_image_concatenates_pages_and_sets_page_count() -> None:
    app.dependency_overrides[get_settings] = _override_settings
    try:
        img1 = _create_image_bytes(fmt="JPEG", mode="RGB")
        img2 = _create_image_bytes(fmt="PNG", mode="RGBA")

        page_texts = [
            "KONUT KIRA SOZLESMESI MADDE 1. Kiraci TC 10000000146 adresinde ikamet edecektir.",
            "MADDE 2. Kiraci 5 aylik depozito bedelini pesin olarak odeyecektir.",
        ]

        mocked_llm_result = LlmAnalysisResult(
            title="Çok Sayfalı Kira Sözleşmesi",
            summary="Depozito maddesi yasal sınırı aşmaktadır.",
            findings=[
                RiskFinding(
                    severity=RiskSeverity.CRITICAL,
                    category="Depozito",
                    title="Yüksek Depozito",
                    quoted_clause="5 aylik depozito bedelini pesin olarak odeyecektir.",
                    explanation="TBK m. 342 gereği depozito en fazla 3 aylık kira bedeli olabilir.",
                    suggested_action="Depozito tutarının 3 aylık kira bedeli ile sınırlandırılmasını talep ederim.",
                )
            ],
        )

        with (
            patch("app.services.extractor._run_ocr_on_image", side_effect=page_texts),
            patch(
                "app.routers.analyze.analyze_contract_with_llm",
                new=AsyncMock(return_value=mocked_llm_result),
            ) as mock_llm,
        ):
            response = client.post(
                "/analyze",
                files=[
                    ("files", ("sayfa1.jpg", img1, "image/jpeg")),
                    ("files", ("sayfa2.png", img2, "image/png")),
                ],
                data={"contract_type": "RENTAL", "user_role": "TENANT"},
                headers={"X-Internal-Api-Key": TEST_INTERNAL_KEY},
            )

        assert response.status_code == 200
        body = response.json()
        assert body["page_count"] == 2
        assert body["masked_pii_count"] == 1
        assert body["risk_score"] == 80

        sent_masked_text = mock_llm.call_args.kwargs["masked_text"]
        assert "--- Sayfa 1 ---" in sent_masked_text
        assert "--- Sayfa 2 ---" in sent_masked_text
        assert sent_masked_text.index("--- Sayfa 1 ---") < sent_masked_text.index("--- Sayfa 2 ---")
        assert "10000000146" not in sent_masked_text
        assert "[TC_NO]" in sent_masked_text
    finally:
        app.dependency_overrides.clear()


def test_analyze_rejects_mixed_pdf_and_image_uploads() -> None:
    app.dependency_overrides[get_settings] = _override_settings
    try:
        pdf_bytes = _create_pdf_bytes("Örnek kira sözleşmesi metni yeterince uzun olacak şekilde.")
        img_bytes = _create_image_bytes()

        response = client.post(
            "/analyze",
            files=[
                ("files", ("sozlesme.pdf", pdf_bytes, "application/pdf")),
                ("files", ("sayfa1.jpg", img_bytes, "image/jpeg")),
            ],
            data={"contract_type": "RENTAL", "user_role": "TENANT"},
            headers={"X-Internal-Api-Key": TEST_INTERNAL_KEY},
        )

        assert response.status_code == 400
        assert response.json()["detail"] == MIXED_UPLOAD_MESSAGE
    finally:
        app.dependency_overrides.clear()


def test_analyze_rejects_more_than_ten_images() -> None:
    app.dependency_overrides[get_settings] = _override_settings
    try:
        img_bytes = _create_image_bytes()
        files = [
            ("files", (f"sayfa{i}.jpg", img_bytes, "image/jpeg"))
            for i in range(1, 12)
        ]

        response = client.post(
            "/analyze",
            files=files,
            data={"contract_type": "GENERAL", "user_role": "SIGNER"},
            headers={"X-Internal-Api-Key": TEST_INTERNAL_KEY},
        )

        assert response.status_code == 400
        assert response.json()["detail"] == TOO_MANY_IMAGES_MESSAGE
    finally:
        app.dependency_overrides.clear()


def test_analyze_returns_422_when_multi_images_have_no_readable_text() -> None:
    app.dependency_overrides[get_settings] = _override_settings
    try:
        img1 = _create_image_bytes()
        img2 = _create_image_bytes()

        with patch("app.services.extractor._run_ocr_on_image", return_value=""):
            response = client.post(
                "/analyze",
                files=[
                    ("files", ("sayfa1.jpg", img1, "image/jpeg")),
                    ("files", ("sayfa2.jpg", img2, "image/jpeg")),
                ],
                data={"contract_type": "GENERAL", "user_role": "SIGNER"},
                headers={"X-Internal-Api-Key": TEST_INTERNAL_KEY},
            )

        assert response.status_code == 422
        assert response.json()["detail"] == UNREADABLE_DOCUMENT_MESSAGE
    finally:
        app.dependency_overrides.clear()


def test_vision_llm_ocr_fallback_runs_when_local_ocr_unavailable() -> None:
    settings = _override_settings()
    image = Image.new("RGBA", (100, 100), color=(255, 255, 255, 255))

    fake_completion = SimpleNamespace(
        choices=[
            SimpleNamespace(
                message=SimpleNamespace(content="MADDE 1. İşbu sözleşme taraflar arasında akdedilmiştir.")
            )
        ]
    )
    fake_client = MagicMock()
    fake_client.chat.completions.create.return_value = fake_completion

    with (
        patch("app.services.extractor._get_local_ocr_engine", return_value=("vision_llm", None)),
        patch("app.services.extractor.OpenAI", return_value=fake_client),
    ):
        extracted = _run_ocr_on_image(image, settings)

    assert extracted == "MADDE 1. İşbu sözleşme taraflar arasında akdedilmiştir."
    fake_client.chat.completions.create.assert_called_once()
