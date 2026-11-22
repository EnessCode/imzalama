# Architecture Decision Records (ADR)

## ADR-001: Monorepo with Dual Backend (.NET 9 + Python FastAPI)
- **Date:** 2026-11-22
- **Status:** Accepted
- **Context:** The application requires both enterprise-grade authentication, quota management, and relational persistence alongside OCR, PII redaction, and LLM orchestration.
- **Decision:** Use `.NET 9 Web API` for core business logic, authentication, and PostgreSQL persistence, and `Python FastAPI` for the document/AI processing pipeline. Host both services and the mobile client in a single monorepo orchestrated via Docker Compose.
- **Consequences:** Each stack handles what it does best. The mobile client communicates with a single entry point (.NET API), keeping the AI service isolated from public traffic.

---

## ADR-002: Zero-Retention Document Handling & Deterministic PII Masking
- **Date:** 2026-11-22
- **Status:** Accepted
- **Context:** Rental and employment contracts contain high-sensitivity personal data (TCKN, IBAN, home addresses, salaries). Storing raw files or sending unmasked text to external LLM APIs creates severe KVKK compliance risks and erodes user trust.
- **Decision:** Process uploaded PDFs and images strictly in-memory without writing to disk or object storage. Apply a deterministic regex and checksum-based PII masking layer immediately after text extraction and before any LLM invocation.
- **Consequences:** Eliminates file storage costs, minimizes the data breach surface, and provides users with a verifiable privacy guarantee.

---

## ADR-003: Deterministic Risk Score Calculation
- **Date:** 2026-11-22
- **Status:** Accepted
- **Context:** Asking LLMs to directly output a 0–100 numerical risk score produces inconsistent results across identical runs of the same contract.
- **Decision:** Restrict the LLM to classifying findings into `CRITICAL`, `WARNING`, and `SAFE` categories. Compute the overall risk score deterministically in Python using `max(10, min(100, 100 - CRITICAL*20 - WARNING*8))`.
- **Consequences:** Scores remain consistent, explainable, and unit-testable.

---

## ADR-004: Pydantic v2 Structured Output & Prompt Injection Isolation
- **Date:** 2026-11-22
- **Status:** Accepted
- **Context:** Free-form LLM responses risk JSON parsing failures in the .NET API, and malicious instructions embedded inside uploaded contracts could attempt prompt injection.
- **Decision:** Enforce strict Pydantic v2 structured output (`LlmAnalysisResult`) on all LLM responses and isolate extracted contract text inside `<contract_text>` tags with explicit system instructions to treat it strictly as data.
- **Consequences:** Guarantees contract-safe payloads for the mobile UI and mitigates prompt injection vectors.

---

## ADR-005: Focused MVP Scope & Credit-Based Cost Control
- **Date:** 2026-11-22
- **Status:** Accepted
- **Context:** Each contract analysis incurs OCR compute and LLM token costs. Unlimited free usage is vulnerable to abuse, while supporting every contract type in v1.0 would dilute analysis accuracy.
- **Decision:** Scope v1.0 strictly to Rental (Turkish Code of Obligations), Employment (Labor Law No. 4857), and General contracts. Grant each user 3 free analysis credits upon registration, with no credit deduction on unreadable documents (`422`) or system failures (`5xx`).
- **Consequences:** Keeps operational costs predictable while delivering high accuracy on the two most common consumer contract types in Türkiye.