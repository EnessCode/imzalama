import re

# Turkish IBAN: TR followed by 24 digits (with optional spaces or hyphens)
_IBAN_PATTERN = re.compile(r"(?i)(?<![A-Za-z0-9])TR[\s-]*(?:\d[\s-]*){23}\d(?![A-Za-z0-9])")

# Standard email addresses
_EMAIL_PATTERN = re.compile(
    r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"
)

# Turkish mobile & landline phone formats:
#   +90 532 123 45 67, +905321234567, 0090 532 123 45 67,
#   0532 123 45 67, 05321234567, 0 (212) 444 55 66, 0212-345-67-89,
#   (532) 123 45 67, 532 123 45 67
_PHONE_PATTERN = re.compile(
    r"(?<!\d)"
    r"(?:"
    r"(?:\+90|0090|90)[\s.-]*\(?[2-5]\d{2}\)?[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}"
    r"|"
    r"0[\s.-]*\(?[2-5]\d{2}\)?[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}"
    r"|"
    r"\(?[2-5]\d{2}\)?[\s.-]+\d{3}[\s.-]+\d{2}[\s.-]*\d{2}"
    r")"
    r"(?!\d)"
)

# Candidate 11-digit Turkish Identity Numbers (TCKN) starting with 1-9
_TCKN_CANDIDATE_PATTERN = re.compile(r"(?<!\d)([1-9]\d{10})(?!\d)")


def is_valid_tckn(value: str) -> bool:
    """Validate an 11-digit Turkish Republic Identity Number (TCKN) using the official checksum."""
    if len(value) != 11 or not value.isdigit() or value[0] == "0":
        return False

    digits = [int(ch) for ch in value]
    odd_sum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8]
    even_sum = digits[1] + digits[3] + digits[5] + digits[7]

    digit_10 = ((odd_sum * 7) - even_sum) % 10
    if digits[9] != digit_10:
        return False

    digit_11 = sum(digits[:10]) % 10
    return digits[10] == digit_11


def mask_pii(text: str) -> tuple[str, int]:
    """
    Deterministically mask Turkish sensitive personal data before any LLM call.

    Returns:
        (masked_text, masked_pii_count)
    """
    if not text:
        return text, 0

    masked_count = 0

    def _replace_iban(match: re.Match[str]) -> str:
        nonlocal masked_count
        digits_only = re.sub(r"\D", "", match.group(0))
        if len(digits_only) == 24:
            masked_count += 1
            return "[IBAN]"
        return match.group(0)

    def _replace_email(_match: re.Match[str]) -> str:
        nonlocal masked_count
        masked_count += 1
        return "[EPOSTA]"

    def _replace_phone(_match: re.Match[str]) -> str:
        nonlocal masked_count
        masked_count += 1
        return "[TELEFON]"

    def _replace_tckn(match: re.Match[str]) -> str:
        nonlocal masked_count
        candidate = match.group(1)
        if is_valid_tckn(candidate):
            masked_count += 1
            return "[TC_NO]"
        return candidate

    # Order prevents overlapping matches (e.g. IBAN digits vs TCKN/phone).
    result = _IBAN_PATTERN.sub(_replace_iban, text)
    result = _EMAIL_PATTERN.sub(_replace_email, result)
    result = _PHONE_PATTERN.sub(_replace_phone, result)
    result = _TCKN_CANDIDATE_PATTERN.sub(_replace_tckn, result)

    return result, masked_count
