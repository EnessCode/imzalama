from dataclasses import dataclass
import io
from pathlib import Path
import re
from typing import Any

from fastapi import HTTPException, status
import fitz  # PyMuPDF
import numpy as np
from PIL import Image, UnidentifiedImageError

from app.core.config import Settings

UNREADABLE_DOCUMENT_MESSAGE = (
    "Belge net okunamadı, lütfen daha aydınlık bir fotoğraf çekin veya net bir PDF yükleyin."
)
UNSUPPORTED_FORMAT_MESSAGE = (
    "Desteklenmeyen dosya formatı. Lütfen PDF, JPG, PNG veya WEBP formatında bir belge yükleyin."
)

_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
_IMAGE_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
_MEANINGFUL_CHAR_PATTERN = re.compile(r"[A-Za-zÇĞİÖŞÜçğıöşü0-9]")

_ocr_engine: Any | None = None


@dataclass(frozen=True)
class ExtractionResult:
    text: str
    page_count: int


def _get_ocr_engine() -> Any:
    """Lazily initialize PaddleOCR (Turkish) once per process."""
    global _ocr_engine
    if _ocr_engine is None:
        from paddleocr import PaddleOCR

        try:
            _ocr_engine = PaddleOCR(use_angle_cls=True, lang="tr", show_log=False)
        except TypeError:
            # PaddleOCR v3 removed show_log and deprecated use_angle_cls
            _ocr_engine = PaddleOCR(lang="tr")
    return _ocr_engine


def _run_ocr_on_image(image: Image.Image) -> str:
    """Run PaddleOCR on an in-memory PIL image and join recognized lines."""
    engine = _get_ocr_engine()
    img_array = np.array(image.convert("RGB"))

    lines: list[str] = []
    if hasattr(engine, "ocr"):
        result = engine.ocr(img_array, cls=True)
        if result:
            for page_block in result:
                if not page_block:
                    continue
                for line in page_block:
                    if line and len(line) >= 2 and isinstance(line[1], (list, tuple)) and line[1]:
                        text_piece = str(line[1][0]).strip()
                        if text_piece:
                            lines.append(text_piece)
    elif hasattr(engine, "predict"):
        result = engine.predict(img_array)
        for item in result or []:
            rec_texts = item.get("rec_texts", []) if isinstance(item, dict) else []
            for text_piece in rec_texts:
                cleaned = str(text_piece).strip()
                if cleaned:
                    lines.append(cleaned)

    return "\n".join(lines)


def _count_meaningful_chars(text: str) -> int:
    return len(_MEANINGFUL_CHAR_PATTERN.findall(text))


def _is_pdf(filename: str | None, content_type: str | None) -> bool:
    ext = Path(filename).suffix.lower() if filename else ""
    mime = (content_type or "").lower()
    return ext == ".pdf" or mime == "application/pdf"


def _is_image(filename: str | None, content_type: str | None) -> bool:
    ext = Path(filename).suffix.lower() if filename else ""
    mime = (content_type or "").lower()
    return ext in _IMAGE_EXTENSIONS or mime in _IMAGE_MIME_TYPES


def _extract_from_pdf(file_bytes: bytes, settings: Settings) -> ExtractionResult:
    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=UNREADABLE_DOCUMENT_MESSAGE,
        ) from exc

    with doc:
        page_count = len(doc)
        if page_count == 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=UNREADABLE_DOCUMENT_MESSAGE,
            )

        selectable_pages = [page.get_text("text") for page in doc]
        selectable_text = "\n".join(selectable_pages).strip()
        meaningful_count = _count_meaningful_chars(selectable_text)
        avg_per_page = meaningful_count / page_count

        if (
            meaningful_count >= settings.MIN_MEANINGFUL_CHARS
            and avg_per_page >= settings.SCANNED_PDF_MIN_CHARS_PER_PAGE
        ):
            return ExtractionResult(text=selectable_text, page_count=page_count)

        # Fallback to OCR in memory for scanned/image-only PDFs
        ocr_pages: list[str] = []
        for page in doc:
            pixmap = page.get_pixmap(dpi=200)
            mode = "RGBA" if pixmap.alpha else "RGB"
            page_image = Image.frombytes(mode, (pixmap.width, pixmap.height), pixmap.samples)
            ocr_pages.append(_run_ocr_on_image(page_image))

        ocr_text = "\n".join(ocr_pages).strip()
        return ExtractionResult(text=ocr_text, page_count=page_count)


def _extract_from_image(file_bytes: bytes) -> ExtractionResult:
    try:
        with Image.open(io.BytesIO(file_bytes)) as img:
            text = _run_ocr_on_image(img).strip()
    except UnidentifiedImageError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=UNREADABLE_DOCUMENT_MESSAGE,
        ) from exc

    return ExtractionResult(text=text, page_count=1)


def extract_text_from_bytes(
    file_bytes: bytes,
    filename: str | None,
    content_type: str | None,
    settings: Settings,
) -> ExtractionResult:
    """
    Extract text and page count strictly in memory (zero-retention).

    Raises HTTP 415 for unsupported file types and HTTP 422 if extracted text
    falls below the readability threshold.
    """
    if not file_bytes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=UNREADABLE_DOCUMENT_MESSAGE,
        )

    if _is_pdf(filename, content_type):
        result = _extract_from_pdf(file_bytes, settings)
    elif _is_image(filename, content_type):
        result = _extract_from_image(file_bytes)
    else:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=UNSUPPORTED_FORMAT_MESSAGE,
        )

    if _count_meaningful_chars(result.text) < settings.MIN_MEANINGFUL_CHARS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=UNREADABLE_DOCUMENT_MESSAGE,
        )

    return result
