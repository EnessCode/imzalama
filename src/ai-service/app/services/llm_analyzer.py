from fastapi import HTTPException, status
from openai import AsyncOpenAI, OpenAIError

from app.core.config import Settings
from app.prompts.legal_rules import build_system_prompt, build_user_prompt
from app.schemas.analysis import ContractType, LlmAnalysisResult, UserRole


async def analyze_contract_with_llm(
    masked_text: str,
    contract_type: ContractType,
    user_role: UserRole,
    settings: Settings,
) -> LlmAnalysisResult:
    """
    Send masked contract text to the configured OpenAI-compatible LLM endpoint
    and enforce Pydantic v2 structured output (LlmAnalysisResult).
    """
    if not settings.LLM_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="LLM API key is not configured on the AI service.",
        )

    client = AsyncOpenAI(
        api_key=settings.LLM_API_KEY,
        base_url=settings.LLM_BASE_URL or None,
    )

    system_prompt = build_system_prompt(contract_type, user_role)
    user_prompt = build_user_prompt(masked_text)

    try:
        completion = await client.beta.chat.completions.parse(
            model=settings.LLM_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            response_format=LlmAnalysisResult,
            temperature=0.1,
        )
    except OpenAIError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Yapay zeka servisinden yanıt alınamadı: {exc}",
        ) from exc

    parsed = completion.choices[0].message.parsed if completion.choices else None
    if parsed is None:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Yapay zeka servisi beklenen yapılandırılmış formatta yanıt döndürmedi.",
        )

    return parsed
