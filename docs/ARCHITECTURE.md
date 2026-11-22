# İmzalama — System Architecture

## 1. Overview
**İmzalama** is a mobile application that enables users to upload rental, employment, and general contracts (via PDF or camera capture) before signing, surfacing critical risks, ambiguous clauses, and actionable counter-proposals within 60 seconds.

The system follows a **monorepo** structure with strict separation of concerns across three primary layers:
- **Mobile Client (`src/mobile`):** React Native (Expo) + TypeScript
- **Core Backend (`src/api`):** .NET 9 Web API (Clean Architecture + CQRS)
- **AI & Document Processing Service (`src/ai-service`):** Python FastAPI (OCR + PII Masking + LLM)

---

## 2. High-Level System Flow

The mobile client never communicates directly with the Python AI service. All authentication, quota enforcement, and persistence are orchestrated by the `.NET 9 Web API`.

```text
[React Native (Expo)]
        │  HTTPS (JWT + Multipart File + ContractType + UserRole)
        ▼
[.NET 9 Web API] ──────────────► [PostgreSQL] (Users, ContractAnalyses, RiskFindings)
        │  Internal Docker Network (X-Internal-Api-Key + File Stream)
        ▼
[Python FastAPI (ai-service)]
   ├── 1. Extraction   : PyMuPDF (digital PDF) / PaddleOCR (scanned PDF & images)
   ├── 2. PII Masking  : Deterministic Regex + Validation (TCKN, IBAN, Phone, Email)
   ├── 3. LLM Analysis : Isolated Prompt + Turkish Legal Rules + Pydantic v2 JSON
   └── 4. Risk Scoring : Deterministic calculation (10-100)
```

---

## 3. Monorepo Directory Structure

```text
imzalama/
├── .antigravity/
│   └── rules.md
├── docs/
│   ├── ARCHITECTURE.md
│   └── DECISIONS.md
├── src/
│   ├── api/                 # .NET 9 Web API (Domain, Application, Infrastructure, WebAPI)
│   ├── ai-service/          # Python 3.11+ FastAPI (routers, services, schemas, prompts)
│   └── mobile/              # React Native (Expo Router, TanStack Query)
├── tests/
│   ├── api.tests/
│   └── ai-service.tests/
└── docker-compose.yml       # postgres, api, ai-service
```

---

## 4. Layer Details

### 4.1. Core Backend (`src/api` — .NET 9 Web API)
- **Architecture:** Clean Architecture (`Domain`, `Application`, `Infrastructure`, `API`).
- **Data Access:** Entity Framework Core + PostgreSQL. Read queries use `.AsNoTracking()`; business workflows use CQRS via MediatR.
- **Zero-Retention File Handling:** Uploaded PDFs and images are received as `IFormFile` streams and forwarded directly to `ai-service` via `HttpClient`. Raw files are never persisted to disk or object storage (e.g., S3).
- **Quota Management:** New users receive `RemainingCredits = 3` by default. Credits are not deducted if `ai-service` returns a readability error (`422`) or a server error (`5xx`).
- **Configuration & Secrets:** Database connection strings, JWT keys, and the internal API key are stored in `.NET User Secrets` locally and injected via environment variables in production.

**Core Endpoints:**
- `POST /api/auth/register` & `POST /api/auth/login`
- `POST /api/analyses` (Multipart file + `contractType` + `userRole` -> Analysis Report)
- `GET /api/analyses` (User's analysis history)
- `GET /api/analyses/{id}` (Single report detail)
- `DELETE /api/analyses` (Permanently delete all user analysis history — KVKK compliance)

### 4.2. AI & Document Processing Service (`src/ai-service` — Python FastAPI)
Isolated from the public internet; accepts requests exclusively over the internal Docker network authenticated with the `X-Internal-Api-Key` header.
1. **Text Extraction:** Digital PDFs are parsed with `PyMuPDF (fitz)`; images and scanned PDFs are processed with `PaddleOCR` (Turkish language support). Documents falling below readability thresholds return `422 Unprocessable Entity`.
2. **PII Masking:** Prior to any LLM call, sensitive Turkish personal identifiers—TCKN (11-digit with checksum validation), IBAN (`TR` + 24 digits), phone numbers, and emails—are replaced with `[TC_NO]`, `[IBAN]`, `[TELEFON]`, and `[EPOSTA]`.
3. **LLM Analysis & Structured Output:** Based on the selected `contract_type` (`RENTAL`, `EMPLOYMENT`, `GENERAL`) and `user_role` (`TENANT`, `LANDLORD`, `EMPLOYEE`, `EMPLOYER`, `SIGNER`), the corresponding Turkish legal checklist (Turkish Code of Obligations / Labor Law No. 4857) is injected into the system prompt. Contract text is strictly isolated inside `<contract_text>` tags. Output is enforced via Pydantic v2 (`LlmAnalysisResult`).
4. **Deterministic Scoring:** Computed as `max(10, min(100, 100 - (CRITICAL * 20) - (WARNING * 8)))`.

### 4.3. Mobile Application (`src/mobile` — React Native / Expo)
- **Navigation & State:** Expo Router, TypeScript, TanStack Query.
- **Document Capture:** `expo-document-picker` for PDFs; `expo-camera` + `expo-image-manipulator` for client-side resizing and compression prior to upload.
- **Core Screens:** Onboarding/Auth, Dashboard, Document Upload & Context Selection, Step-by-Step Analysis Progress, Report Detail (Traffic-Light Cards + Copyable Counter-Proposal Text), Profile & Data Deletion.

---

## 5. Database Schema (PostgreSQL)

Raw documents and full contract texts are never stored in the database.

| Table | Columns | Description |
|---|---|---|
| `Users` | `Id (UUID)`, `Email`, `PasswordHash`, `RemainingCredits (int)`, `CreatedAt` | User accounts and credit balance |
| `ContractAnalyses` | `Id (UUID)`, `UserId (FK)`, `Title`, `ContractType`, `UserRole`, `RiskScore (int)`, `Summary`, `MaskedPiiCount (int)`, `PageCount (int)`, `CreatedAt` | High-level analysis metadata |
| `RiskFindings` | `Id (UUID)`, `AnalysisId (FK)`, `Severity`, `Category`, `Title`, `QuotedClause`, `Explanation`, `SuggestedAction` | Individual traffic-light report cards |

---

## 6. Security & KVKK Principles
- **Data Minimization:** Zero retention of raw files; only masked excerpts and structured findings are stored.
- **Prompt Injection Defense:** System instructions are strictly separated from untrusted contract text using explicit `<contract_text>` delimiters.
- **Legal Disclaimer:** Every report must prominently display the Turkish legal disclaimer (*"Bu rapor yapay zeka destekli ön bilgilendirmedir; hukuki danışmanlık yerine geçmez"*).