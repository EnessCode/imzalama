import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.concurrency import run_in_threadpool

from app.core.config import Settings, get_settings
from app.core.security import verify_internal_api_key
from app.schemas.analysis import (
    LEGAL_DISCLAIMER,
    AnalysisResponse,
    ContractType,
    UserRole,
)
from app.services.extractor import (
    UNREADABLE_DOCUMENT_MESSAGE,
    UploadedFilePayload,
    extract_text_from_files,
)
from app.services.llm_analyzer import analyze_contract_with_llm
from app.services.pii_masker import mask_pii
from app.services.scorer import calculate_risk_score

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Analysis"])


@router.post(
    "/analyze",
    response_model=AnalysisResponse,
    dependencies=[Depends(verify_internal_api_key)],
    summary="Analyze an uploaded contract (1 PDF or 1-10 images) in memory",
)
async def analyze_contract(
    files: list[UploadFile] = File(
        ...,
        description="Contract PDF (1 file) or contract page photos (1-10 JPG, PNG, WEBP images)",
    ),
    contract_type: ContractType = Form(..., description="RENTAL, EMPLOYMENT, or GENERAL"),
    user_role: UserRole = Form(..., description="TENANT, LANDLORD, EMPLOYEE, EMPLOYER, or SIGNER"),
    settings: Settings = Depends(get_settings),
) -> AnalysisResponse:
    # Read strictly in memory (zero-retention: never write raw files to disk)
    payloads: list[UploadedFilePayload] = []
    try:
        for upload in files:
            content = await upload.read()
            logger.info(
                "Received upload for /analyze: filename=%s content_type=%s size_bytes=%d",
                upload.filename,
                upload.content_type,
                len(content),
            )
            payloads.append(
                UploadedFilePayload(
                    content=content,
                    filename=upload.filename,
                    content_type=upload.content_type,
                )
            )
    finally:
        for upload in files:
            await upload.close()

    try:
        extraction = await run_in_threadpool(
            extract_text_from_files,
            payloads,
            settings,
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Unhandled error during contract text extraction.")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=UNREADABLE_DOCUMENT_MESSAGE,
        ) from exc

    masked_text, masked_pii_count = mask_pii(extraction.text)

    llm_result = await analyze_contract_with_llm(
        masked_text=masked_text,
        contract_type=contract_type,
        user_role=user_role,
        settings=settings,
    )

    risk_score = calculate_risk_score(llm_result.findings)

    return AnalysisResponse(
        title=llm_result.title,
        contract_type=contract_type,
        user_role=user_role,
        risk_score=risk_score,
        summary=llm_result.summary,
        masked_pii_count=masked_pii_count,
        page_count=extraction.page_count,
        disclaimer=LEGAL_DISCLAIMER,
        findings=llm_result.findings,
    )
