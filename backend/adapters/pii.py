"""Layered offline PII Redactor for all 6 languages (REQ-PII-01 .. REQ-PII-05)."""

from __future__ import annotations

import re
from typing import Any

# International phone numbers (e.g. +49 170 1234567, 0048 22 123 45 67, 030-123456)
PHONE_RE = re.compile(
    r"(?<!\w)(?:\+|00)?\d{1,3}[\s.-]?(?:\(?\d{2,4}\)?[\s.-]?){1,3}\d{3,6}(?!\w)"
)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
IBAN_RE = re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b")
CARD_RE = re.compile(r"\b(?:\d[ -]*?){13,19}\b")

# Multilingual honorific + name patterns (Layer 3 offline NER heuristic across DE/IT/PL/NL/ES/SE)
HONORIFIC_NAME_RE = re.compile(
    r"\b(?:Herr|Frau|Signor|Signora|Sig\.|Pan|Pani|Dhr\.|Mevr\.|Meneer|Mevrouw|"
    r"Sr\.|Sra\.|Señor|Señora|Fru)\s+([A-ZÄÖÜŁŚŻŹĆŃÓ][a-zäöüßąćęłńóśźżàèéìòùáéíóúñå]+"
    r"(?:\s+[A-ZÄÖÜŁŚŻŹĆŃÓ][a-zäöüßąćęłńóśźżàèéìòùáéíóúñå]+)?)",
    re.UNICODE,
)
SELF_INTRO_NAME_RE = re.compile(
    r"(?:mein name ist|ich bin|ich heiße|mi chiamo|sono|nazywam się|jestem|"
    r"mijn naam is|ik ben|me llamo|soy|jag heter)\s+"
    r"([A-ZÄÖÜŁŚŻŹĆŃÓ][a-zäöüßąćęłńóśźżàèéìòùáéíóúñå]+"
    r"(?:\s+[A-ZÄÖÜŁŚŻŹĆŃÓ][a-zäöüßąćęłńóśźżàèéìòùáéíóúñå]+)?)",
    re.IGNORECASE | re.UNICODE,
)


class PIIRedactor:
    """Masks person names, phone numbers, emails, IBANs, and card numbers in free text."""

    def __init__(self, known_names: set[str] | None = None) -> None:
        self.known_names: list[str] = sorted(
            {n.strip() for n in (known_names or set()) if len(n.strip()) >= 3},
            key=len,
            reverse=True,
        )

    def add_known_names(self, names: list[str]) -> None:
        merged = set(self.known_names) | {n.strip() for n in names if len(n.strip()) >= 3}
        self.known_names = sorted(merged, key=len, reverse=True)

    def redact_text(self, text: str) -> str:
        if not text:
            return text
        out = EMAIL_RE.sub("[EMAIL]", text)
        out = IBAN_RE.sub("[IBAN]", out)
        out = CARD_RE.sub(lambda m: "[CARD]" if len(re.sub(r"\D", "", m.group(0))) >= 13 else m.group(0), out)
        out = PHONE_RE.sub(lambda m: "[PHONE]" if len(re.sub(r"\D", "", m.group(0))) >= 7 else m.group(0), out)

        # Layer 2: Dictionary match against known contact names from customer DB
        for name in self.known_names:
            pattern = re.compile(r"\b" + re.escape(name) + r"\b", re.IGNORECASE)
            out = pattern.sub("[PERSON]", out)

        # Layer 3: Multilingual honorific & self-intro person name patterns
        out = HONORIFIC_NAME_RE.sub(lambda m: m.group(0).replace(m.group(1), "[PERSON]"), out)
        out = SELF_INTRO_NAME_RE.sub(lambda m: m.group(0).replace(m.group(1), "[PERSON]"), out)
        return out

    def redact_dict(self, data: Any) -> Any:
        """Recursively redact all string values in arbitrary dicts/lists (not field-based, REQ-PII-02)."""
        if isinstance(data, str):
            return self.redact_text(data)
        if isinstance(data, list):
            return [self.redact_dict(item) for item in data]
        if isinstance(data, dict):
            return {k: self.redact_dict(v) for k, v in data.items()}
        return data
