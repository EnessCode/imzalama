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
from app.services.extractor import extract_text_from_bytes
from app.services.llm_analyzer import analyze_contract_with_llm
from app.services.pii_masker import mask_pii
from app.services.scorer import calculate_risk_score

router = APIRouter(tags=["Analysis"])


@router.post(
    "/analyze",
    response_model=AnalysisResponse,
    dependencies=[Depends(verify_internal_api_key)],
    summary="Analyze an uploaded contract (PDF or image) in memory",
)
async def analyze_contract(
    file: UploadFile = File(..., description="Contract PDF or image (JPG, PNG, WEBP)"),
    contract_type: ContractType = Form(..., description="RENTAL, EMPLOYMENT, or GENERAL"),
    user_role: UserRole = Form(..., description="TENANT, LANDLORD, EMPLOYEE, EMPLOYER, or SIGNER"),
    settings: Settings = Depends(get_settings),
) -> AnalysisResponse:
    # Read strictly in memory (zero-retention: never write raw files to disk)
    file_bytes = await file.read()
    await file.close()

    if len(file_bytes) > settings.MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Dosya boyutu izin verilen sınırı aşıyor (en fazla 15 MB).",
        )

    extraction = await run_in_threadpool(
        extract_text_from_bytes,
        file_bytes,
        file.filename,
        file.content_type,
        settings,
    )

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
