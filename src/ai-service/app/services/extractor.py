import base64
from dataclasses import dataclass
import io
import logging
from pathlib import Path
import re
from typing import Any, Sequence

from fastapi import HTTPException, status
import fitz  # PyMuPDF
import numpy as np
from openai import OpenAI
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import Settings

logger = logging.getLogger(__name__)

UNREADABLE_DOCUMENT_MESSAGE = (
    "Belge net okunamadı, lütfen daha aydınlık bir fotoğraf çekin veya net bir PDF yükleyin."
)
UNSUPPORTED_FORMAT_MESSAGE = (
    "Desteklenmeyen dosya formatı. Lütfen PDF, JPG, PNG veya WEBP formatında bir belge yükleyin."
)
MIXED_UPLOAD_MESSAGE = (
    "PDF ve fotoğraf dosyaları aynı anda yüklenemez. Lütfen ya tek bir PDF ya da en fazla 10 fotoğraf yükleyin."
)
TOO_MANY_PDFS_MESSAGE = "Tek seferde en fazla 1 adet PDF dosyası yüklenebilir."
TOO_MANY_IMAGES_MESSAGE = "Tek seferde en fazla 10 adet fotoğraf yüklenebilir."
EMPTY_FILES_MESSAGE = "Analiz için en az bir dosya yüklenmelidir."

_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
_IMAGE_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
_MEANINGFUL_CHAR_PATTERN = re.compile(r"[A-Za-zÇĞİÖŞÜçğıöşü0-9]")

_ocr_backend: str | None = None
_ocr_engine: Any | None = None

_MAX_IMAGE_LONGEST_SIDE = 2000
_JPEG_QUALITY = 85
_MIN_LOCAL_OCR_PAGE_CHARS = 50
_VISION_OCR_PROMPT = (
    "Bu Türkçe sözleşme sayfasındaki tüm yazıları okuma sırasına göre eksiksiz ve aynen metne dök. "
    "Yorum, özet, markdown veya açıklama ekleme; yalnızca belgede görünen metni döndür. "
    "Eğer görselde okunabilir metin yoksa boş yanıt döndür."
)


@dataclass(frozen=True)
class ExtractionResult:
    text: str
    page_count: int


@dataclass(frozen=True)
class UploadedFilePayload:
    content: bytes
    filename: str | None
    content_type: str | None


def _get_local_ocr_engine() -> tuple[str | None, Any | None]:
    """
    Lazily initialize a local OCR engine once per process.
    Tries rapidocr-onnxruntime, then PaddleOCR, then pytesseract (if available).
    Returns ("vision_llm", None) when no local engine is available so the caller
    falls back directly to the configured multimodal vision LLM.
    """
    global _ocr_backend, _ocr_engine
    if _ocr_backend is not None:
        return _ocr_backend, _ocr_engine

    try:
        from rapidocr_onnxruntime import RapidOCR

        _ocr_engine = RapidOCR()
        _ocr_backend = "rapidocr"
        logger.info("Initialized RapidOCR local engine for image OCR.")
        return _ocr_backend, _ocr_engine
    except Exception:
        logger.debug("rapidocr_onnxruntime is unavailable; trying paddleocr.", exc_info=True)

    try:
        from paddleocr import PaddleOCR

        try:
            _ocr_engine = PaddleOCR(use_angle_cls=True, lang="tr", show_log=False)
        except TypeError:
            _ocr_engine = PaddleOCR(lang="tr")
        _ocr_backend = "paddleocr"
        logger.info("Initialized PaddleOCR local engine for image OCR.")
        return _ocr_backend, _ocr_engine
    except Exception:
        logger.debug("paddleocr is unavailable; trying pytesseract.", exc_info=True)

    try:
        import pytesseract

        pytesseract.get_tesseract_version()
        _ocr_engine = pytesseract
        _ocr_backend = "tesseract"
        logger.info("Initialized Tesseract local engine for image OCR.")
        return _ocr_backend, _ocr_engine
    except Exception:
        logger.info(
            "No local OCR engine available (RapidOCR/PaddleOCR/Tesseract); "
            "using multimodal Vision LLM fallback."
        )
        _ocr_backend = "vision_llm"
        _ocr_engine = None
        return _ocr_backend, _ocr_engine


def _preprocess_image_for_ocr(image: Image.Image) -> tuple[Image.Image, bytes]:
    """
    Apply EXIF orientation correction, convert to RGB, proportionally resize
    oversized camera photos to max 2000px on the longest side, and compress
    as JPEG (quality=85) in memory.
    """
    transposed = ImageOps.exif_transpose(image)
    if transposed is None:
        transposed = image

    rgb_image = transposed.convert("RGB") if transposed.mode != "RGB" else transposed.copy()

    if max(rgb_image.size) > _MAX_IMAGE_LONGEST_SIDE:
        rgb_image.thumbnail(
            (_MAX_IMAGE_LONGEST_SIDE, _MAX_IMAGE_LONGEST_SIDE),
            Image.Resampling.LANCZOS,
        )

    buffer = io.BytesIO()
    rgb_image.save(buffer, format="JPEG", quality=_JPEG_QUALITY, optimize=True)
    jpeg_bytes = buffer.getvalue()
    return rgb_image, jpeg_bytes


def _run_rapidocr(engine: Any, rgb_image: Image.Image) -> str:
    img_array = np.array(rgb_image)
    result, _ = engine(img_array)
    if not result:
        return ""

    lines: list[str] = []
    for item in result:
        if item and len(item) >= 2 and item[1]:
            text_piece = str(item[1]).strip()
            if text_piece:
                lines.append(text_piece)
    return "\n".join(lines)


def _run_paddleocr(engine: Any, rgb_image: Image.Image) -> str:
    img_array = np.array(rgb_image)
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


def _run_tesseract(engine: Any, rgb_image: Image.Image) -> str:
    try:
        return str(engine.image_to_string(rgb_image, lang="tur+eng")).strip()
    except Exception:
        return str(engine.image_to_string(rgb_image)).strip()


def _extract_message_text(content: Any) -> str:
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and item.get("type") == "text":
                text_val = item.get("text")
                if isinstance(text_val, str):
                    parts.append(text_val)
        return "\n".join(p.strip() for p in parts if p and p.strip()).strip()
    return ""


def _run_vision_llm_ocr(
    jpeg_bytes: bytes,
    settings: Settings | None,
    *,
    image_label: str = "image",
) -> str:
    """
    Extract Turkish contract text from a preprocessed JPEG image using the
    configured OpenAI-compatible multimodal LLM (e.g., gemini-2.5-flash via
    Gemini's /v1beta/openai/ endpoint).
    """
    if settings is None or not settings.LLM_API_KEY:
        logger.warning(
            "Vision LLM OCR fallback unavailable for %s: LLM_API_KEY is not configured.",
            image_label,
        )
        return ""

    encoded = base64.b64encode(jpeg_bytes).decode("ascii")
    client = OpenAI(
        api_key=settings.LLM_API_KEY,
        base_url=settings.LLM_BASE_URL or None,
    )

    completion = client.chat.completions.create(
        model=settings.LLM_MODEL,
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": _VISION_OCR_PROMPT},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/jpeg;base64,{encoded}"},
                    },
                ],
            }
        ],
        temperature=0.0,
    )

    if not completion.choices:
        logger.warning("Vision LLM OCR returned no choices for %s.", image_label)
        return ""
    return _extract_message_text(completion.choices[0].message.content)


def _run_ocr_on_image(
    image: Image.Image,
    settings: Settings | None = None,
    *,
    filename: str | None = None,
    content_type: str | None = None,
) -> str:
    """
    Preprocess an in-memory PIL image and extract text using local OCR,
    automatically falling back to the configured multimodal Vision LLM
    if local OCR is unavailable, fails, or extracts fewer than 50 characters.
    """
    orig_w, orig_h = image.size
    rgb_image, jpeg_bytes = _preprocess_image_for_ocr(image)
    proc_w, proc_h = rgb_image.size
    label = filename or "<in-memory-image>"

    logger.info(
        "Image OCR start: filename=%s content_type=%s original=%dx%d processed=%dx%d jpeg_bytes=%d",
        label,
        content_type or "unknown",
        orig_w,
        orig_h,
        proc_w,
        proc_h,
        len(jpeg_bytes),
    )

    backend, engine = _get_local_ocr_engine()
    local_text = ""

    if backend == "rapidocr" and engine is not None:
        try:
            local_text = _run_rapidocr(engine, rgb_image).strip()
            logger.info(
                "Image OCR result: filename=%s engine=RapidOCR chars=%d meaningful_chars=%d",
                label,
                len(local_text),
                _count_meaningful_chars(local_text),
            )
        except Exception:
            logger.exception("RapidOCR failed on filename=%s; falling back to Vision LLM.", label)
    elif backend == "paddleocr" and engine is not None:
        try:
            local_text = _run_paddleocr(engine, rgb_image).strip()
            logger.info(
                "Image OCR result: filename=%s engine=PaddleOCR chars=%d meaningful_chars=%d",
                label,
                len(local_text),
                _count_meaningful_chars(local_text),
            )
        except Exception:
            logger.exception("PaddleOCR failed on filename=%s; falling back to Vision LLM.", label)
    elif backend == "tesseract" and engine is not None:
        try:
            local_text = _run_tesseract(engine, rgb_image).strip()
            logger.info(
                "Image OCR result: filename=%s engine=Tesseract chars=%d meaningful_chars=%d",
                label,
                len(local_text),
                _count_meaningful_chars(local_text),
            )
        except Exception:
            logger.exception("Tesseract failed on filename=%s; falling back to Vision LLM.", label)

    if len(local_text) >= _MIN_LOCAL_OCR_PAGE_CHARS and _count_meaningful_chars(local_text) >= _MIN_LOCAL_OCR_PAGE_CHARS:
        return local_text

    if local_text:
        logger.info(
            "Local OCR extracted fewer than %d chars (%d chars) for filename=%s; invoking Vision LLM fallback.",
            _MIN_LOCAL_OCR_PAGE_CHARS,
            len(local_text),
            label,
        )

    try:
        vision_text = _run_vision_llm_ocr(jpeg_bytes, settings, image_label=label).strip()
        logger.info(
            "Image OCR result: filename=%s engine=VisionLLM(%s) chars=%d meaningful_chars=%d",
            label,
            settings.LLM_MODEL if settings else "unconfigured",
            len(vision_text),
            _count_meaningful_chars(vision_text),
        )
        if _count_meaningful_chars(vision_text) >= _count_meaningful_chars(local_text):
            return vision_text
        return local_text
    except Exception:
        logger.exception(
            "Vision LLM OCR fallback failed on filename=%s (model=%s).",
            label,
            settings.LLM_MODEL if settings else "unconfigured",
        )
        return local_text


def _count_meaningful_chars(text: str) -> int:
    return len(_MEANINGFUL_CHAR_PATTERN.findall(text))


def is_pdf_file(filename: str | None, content_type: str | None) -> bool:
    ext = Path(filename).suffix.lower() if filename else ""
    mime = (content_type or "").split(";")[0].strip().lower()
    return ext == ".pdf" or mime == "application/pdf"


def is_image_file(filename: str | None, content_type: str | None) -> bool:
    ext = Path(filename).suffix.lower() if filename else ""
    mime = (content_type or "").split(";")[0].strip().lower()
    return ext in _IMAGE_EXTENSIONS or mime in _IMAGE_MIME_TYPES


def _extract_from_pdf(file_bytes: bytes, settings: Settings) -> ExtractionResult:
    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        logger.exception("Failed to open PDF document in memory.")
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
        for idx, page in enumerate(doc, start=1):
            pixmap = page.get_pixmap(dpi=200)
            mode = "RGBA" if pixmap.alpha else "RGB"
            page_image = Image.frombytes(mode, (pixmap.width, pixmap.height), pixmap.samples)
            ocr_pages.append(
                _run_ocr_on_image(
                    page_image,
                    settings,
                    filename=f"pdf-page-{idx}",
                    content_type="application/pdf",
                )
            )

        ocr_text = "\n".join(ocr_pages).strip()
        return ExtractionResult(text=ocr_text, page_count=page_count)


def _extract_single_image_text(item: UploadedFilePayload, settings: Settings) -> str:
    try:
        with Image.open(io.BytesIO(item.content)) as img:
            return _run_ocr_on_image(
                img,
                settings,
                filename=item.filename,
                content_type=item.content_type,
            ).strip()
    except (UnidentifiedImageError, OSError) as exc:
        logger.exception(
            "Failed to decode uploaded image: filename=%s content_type=%s size_bytes=%d",
            item.filename,
            item.content_type,
            len(item.content),
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=UNREADABLE_DOCUMENT_MESSAGE,
        ) from exc
    except Exception as exc:
        logger.exception(
            "Unexpected error during image OCR extraction: filename=%s content_type=%s",
            item.filename,
            item.content_type,
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=UNREADABLE_DOCUMENT_MESSAGE,
        ) from exc


def extract_text_from_files(
    files: Sequence[UploadedFilePayload],
    settings: Settings,
) -> ExtractionResult:
    """
    Extract text and page count from either 1 PDF or 1-10 images strictly in memory.

    Raises:
    - HTTP 400 for empty upload, mixed PDF + image uploads, >1 PDF, or >10 images
    - HTTP 413 when size limits are exceeded
    - HTTP 415 for unsupported file types
    - HTTP 422 if extracted text falls below the readability threshold
    """
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=EMPTY_FILES_MESSAGE,
        )

    pdf_count = 0
    image_count = 0
    for item in files:
        if is_pdf_file(item.filename, item.content_type):
            pdf_count += 1
        elif is_image_file(item.filename, item.content_type):
            image_count += 1
        else:
            logger.warning(
                "Rejected unsupported file: filename=%s content_type=%s",
                item.filename,
                item.content_type,
            )
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=UNSUPPORTED_FORMAT_MESSAGE,
            )

    if pdf_count > 0 and image_count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=MIXED_UPLOAD_MESSAGE,
        )

    if pdf_count > 0:
        if pdf_count > 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=TOO_MANY_PDFS_MESSAGE,
            )
        pdf_file = files[0]
        if not pdf_file.content:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=UNREADABLE_DOCUMENT_MESSAGE,
            )
        if len(pdf_file.content) > settings.MAX_FILE_SIZE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="PDF dosya boyutu izin verilen sınırı aşıyor (en fazla 10 MB).",
            )
        result = _extract_from_pdf(pdf_file.content, settings)
        if _count_meaningful_chars(result.text) < settings.MIN_MEANINGFUL_CHARS:
            logger.warning(
                "PDF extraction below readability threshold: filename=%s meaningful_chars=%d min=%d",
                pdf_file.filename,
                _count_meaningful_chars(result.text),
                settings.MIN_MEANINGFUL_CHARS,
            )
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=UNREADABLE_DOCUMENT_MESSAGE,
            )
        return result

    # Image upload (1 to MAX_IMAGE_COUNT images)
    if image_count > settings.MAX_IMAGE_COUNT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=TOO_MANY_IMAGES_MESSAGE,
        )

    total_size = sum(len(item.content) for item in files)
    if total_size > settings.MAX_TOTAL_IMAGES_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Fotoğrafların toplam boyutu izin verilen sınırı aşıyor (en fazla 20 MB).",
        )

    raw_page_texts: list[str] = []
    formatted_sections: list[str] = []

    for index, item in enumerate(files, start=1):
        if not item.content:
            logger.warning("Uploaded image #%d is empty: filename=%s", index, item.filename)
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=UNREADABLE_DOCUMENT_MESSAGE,
            )
        page_text = _extract_single_image_text(item, settings)
        raw_page_texts.append(page_text)
        formatted_sections.append(f"--- Sayfa {index} ---\n{page_text}")

    combined_raw = "\n".join(raw_page_texts).strip()
    combined_meaningful = _count_meaningful_chars(combined_raw)
    if combined_meaningful < settings.MIN_MEANINGFUL_CHARS:
        logger.warning(
            "Multi-image OCR below readability threshold: pages=%d total_chars=%d meaningful_chars=%d min=%d",
            len(files),
            len(combined_raw),
            combined_meaningful,
            settings.MIN_MEANINGFUL_CHARS,
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=UNREADABLE_DOCUMENT_MESSAGE,
        )

    unified_text = "\n\n".join(formatted_sections).strip()
    return ExtractionResult(text=unified_text, page_count=len(files))


def extract_text_from_bytes(
    file_bytes: bytes,
    filename: str | None,
    content_type: str | None,
    settings: Settings,
) -> ExtractionResult:
    """Backward-compatible single-file extraction helper."""
    return extract_text_from_files(
        [UploadedFilePayload(content=file_bytes, filename=filename, content_type=content_type)],
        settings,
    )
