import logging

from fastapi import HTTPException, status
from fastapi.concurrency import run_in_threadpool
from openai import AsyncOpenAI, OpenAIError

from app.core.config import Settings
from app.prompts.legal_rules import build_system_prompt, build_user_prompt
from app.rag_service import search_articles
from app.schemas.analysis import ContractType, LlmAnalysisResult, UserRole

logger = logging.getLogger(__name__)

RAG_QUERY_CHAR_LIMIT = 2000
RAG_TOP_K = 5


def _format_rag_reference_block(articles: list[dict]) -> str:
    if not articles:
        return ""

    lines = [
        f"[{article['law_code']} Md. {article['article_no']}] {article['title']}: {article['content']}"
        for article in articles
    ]
    reference_block = "\n".join(lines)
    return (
        "\n\n### Güncel Mevzuat Referansları (Öncelikli Kanun Maddeleri)\n"
        "Riskleri değerlendirirken ve madde numaralarına atıf yaparken "
        "öncelikle aşağıdaki güncel kanun metinlerini esas al. "
        "Tespit ettiğin bir bulgu aşağıdaki kanun maddelerinden birine dayanıyorsa, "
        "ilgili bulgunun `explanation` alanında sade Türkçe açıklamayla birlikte "
        "kanun kodunu ve madde numarasını mutlaka açıkça belirt "
        '(ör. "TBK Md. 342 uyarınca...", "4857 sayılı İş Kanunu Md. 41 uyarınca..."):\n'
        f"{reference_block}"
    )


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

    rag_context = ""
    try:
        rag_articles = await run_in_threadpool(
            search_articles,
            masked_text[:RAG_QUERY_CHAR_LIMIT],
            top_k=RAG_TOP_K,
        )
        rag_context = _format_rag_reference_block(rag_articles)
    except Exception as exc:
        logger.warning(
            "RAG legal article lookup failed; falling back to standard analysis: %s",
            exc,
        )

    client = AsyncOpenAI(
        api_key=settings.LLM_API_KEY,
        base_url=settings.LLM_BASE_URL or None,
    )

    system_prompt = build_system_prompt(contract_type, user_role)
    if rag_context:
        system_prompt = f"{system_prompt}{rag_context}"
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
