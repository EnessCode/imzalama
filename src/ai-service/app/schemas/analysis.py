from enum import Enum

from pydantic import BaseModel, Field


class RiskSeverity(str, Enum):
    CRITICAL = "CRITICAL"
    WARNING = "WARNING"
    SAFE = "SAFE"


class ContractType(str, Enum):
    RENTAL = "RENTAL"
    EMPLOYMENT = "EMPLOYMENT"
    GENERAL = "GENERAL"


class UserRole(str, Enum):
    TENANT = "TENANT"
    LANDLORD = "LANDLORD"
    EMPLOYEE = "EMPLOYEE"
    EMPLOYER = "EMPLOYER"
    SIGNER = "SIGNER"


LEGAL_DISCLAIMER = (
    "Bu rapor yapay zeka destekli ön bilgilendirmedir; hukuki danışmanlık yerine geçmez."
)


class RiskFinding(BaseModel):
    severity: RiskSeverity = Field(
        ...,
        description="Risk seviyesi: CRITICAL (kritik risk), WARNING (dikkat edilmesi gereken), SAFE (lehte/güvenli).",
    )
    category: str = Field(
        ...,
        min_length=1,
        description="Bulgunun kategorisi (ör. Depozito, Kira Artışı, Fazla Mesai, Cezai Şart).",
    )
    title: str = Field(
        ...,
        min_length=1,
        description="Sade Türkçe kısa başlık.",
    )
    quoted_clause: str = Field(
        ...,
        min_length=1,
        description="Sözleşmeden maskelenmiş olarak alıntılanan ilgili madde veya ifade.",
    )
    explanation: str = Field(
        ...,
        min_length=1,
        description="Hukuk jargonu kullanmadan, kullanıcının rolüne göre sade Türkçe açıklama.",
    )
    suggested_action: str | None = Field(
        default=None,
        description="Kullanıcının karşı tarafa iletebileceği kopyalanabilir somut değişiklik/karşı teklif metni.",
    )


class LlmAnalysisResult(BaseModel):
    title: str = Field(
        ...,
        min_length=1,
        description="Sözleşmeyi özetleyen kısa başlık (ör. Konut Kira Sözleşmesi Analizi).",
    )
    summary: str = Field(
        ...,
        min_length=1,
        description="Kullanıcı için 2-4 cümlelik sade Türkçe genel değerlendirme özeti.",
    )
    findings: list[RiskFinding] = Field(
        default_factory=list,
        description="Tespit edilen risk, uyarı ve güvenli maddeler listesi.",
    )


class AnalysisResponse(BaseModel):
    title: str
    contract_type: ContractType
    user_role: UserRole
    risk_score: int = Field(..., ge=10, le=100)
    summary: str
    masked_pii_count: int = Field(..., ge=0)
    page_count: int = Field(..., ge=1)
    disclaimer: str = LEGAL_DISCLAIMER
    findings: list[RiskFinding] = Field(default_factory=list)
