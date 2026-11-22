from fastapi import FastAPI

from app.routers.analyze import router as analyze_router

app = FastAPI(
    title="İmzalama AI & Document Processing Service",
    version="1.0.0",
    description="Zero-retention OCR, deterministic PII masking, and Turkish legal contract analysis service.",
)

app.include_router(analyze_router)


@app.get("/health", tags=["Health"])
async def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "ai-service"}
