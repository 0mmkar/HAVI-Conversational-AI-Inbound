# PII Protection & Multilingual Coverage (`REQ-PII-01` .. `REQ-PII-05`)

## Architecture
`PIIRedactor` (`backend/adapters/pii.py`) masks **person names, phone numbers, email addresses, IBANs, and card-like numbers** in:
- Structured JSON logs (`backend/adapters/logging_setup.py`)
- Local events (`backend/adapters/events.py`)
- Evaluation datasets & reports (`backend/eval/runner.py`)

**Full text is retained** in `transcript_turns` and Mock SAP C4C Service Requests (`REQ-PII-04`) so CS agents have contact details, protected by RBAC (`REQ-SEC-01`).

## Layered Detection (Offline, No Cloud)
1. **Layer 1 (Regex):** International phone numbers, email addresses, IBANs, and 13–19 digit card numbers.
2. **Layer 2 (Known-Contact Dictionary):** Exact word-boundary matching against all contact person names loaded from `havi_data.db`.
3. **Layer 3 (Multilingual Free-Text Patterns):** Offline honorific and self-introduction patterns across all 6 languages, including **Polish (`pl`)** and **Swedish (`sv`)** which lack cloud PII service coverage.

| Language | Code | Honorific / Intro Coverage | Tested in `test_config_and_pii.py` |
|---|---|---|---|
| German | `de` | `Herr`, `Frau`, `mein Name ist`, `ich bin` | Yes |
| Italian | `it` | `Signor`, `Signora`, `mi chiamo`, `sono` | Yes |
| Polish | `pl` | `Pan`, `Pani`, `nazywam się`, `jestem` | Yes |
| Dutch | `nl` | `Dhr.`, `Mevr.`, `mijn naam is`, `ik ben` | Yes |
| Spanish | `es` | `Sr.`, `Sra.`, `me llamo`, `soy` | Yes |
| Swedish | `sv` | `Fru`, `jag heter` | Yes |
