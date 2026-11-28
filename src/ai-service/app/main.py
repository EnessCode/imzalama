import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.routers.analyze import router as analyze_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="İmzalama AI & Document Processing Service",
    version="1.0.0",
    description="Zero-retention OCR, deterministic PII masking, and Turkish legal contract analysis service.",
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    sanitized_errors = [
        {"loc": err.get("loc"), "type": err.get("type"), "msg": err.get("msg")}
        for err in exc.errors()
    ]
    logger.warning(
        "Request validation error on %s %s: %s",
        request.method,
        request.url.path,
        sanitized_errors,
    )
    return JSONResponse(
        status_code=422,
        content={"detail": exc.errors()},
    )


app.include_router(analyze_router)


@app.get("/health", tags=["Health"])
async def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "ai-service"}
