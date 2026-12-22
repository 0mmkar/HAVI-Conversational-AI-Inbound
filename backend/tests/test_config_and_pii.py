"""Config validation (REQ-MKT-03, REQ-HO-05) and multilingual PII redaction tests (REQ-PII-05)."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from backend.adapters.pii import PIIRedactor
from backend.config.loader import ConfigBundle
from backend.config.models import MarketConfig, TransferTarget


def test_all_six_markets_load_and_validate():
    bundle = ConfigBundle()
    assert set(bundle.markets.keys()) == {"DE", "IT", "PL", "NL", "ES", "SE", "UK"}
    for code, mkt in bundle.markets.items():
        assert mkt.market_code == code
        assert mkt.readback_max == 2
        assert mkt.duplicate_window_days == 3


def test_loop_prevention_rejects_self_transfer_target():
    bundle = ConfigBundle()
    de = bundle.get_market("DE").model_dump()
    de["transfer_targets"]["CUSTOMER_SERVICE"] = TransferTarget(
        queue_id="DE_CS",
        team_name="CS",
        phone_number=de["ai_inbound_number"],
    ).model_dump()
    with pytest.raises(ValidationError, match="Loop prevention"):
        MarketConfig.model_validate(de)


@pytest.mark.parametrize(
    "lang,sentence,name_tok,phone_tok,email_tok",
    [
        ("de", "Mein Name ist Lukas Weber, rufen Sie +49 170 9876543 oder lukas.weber@bistro.de an.", "Lukas Weber", "+49 170 9876543", "lukas.weber@bistro.de"),
        ("it", "Mi chiamo Marco Rossi, il mio numero è +39 02 1234567 e email marco@piazza.it.", "Marco Rossi", "+39 02 1234567", "marco@piazza.it"),
        ("pl", "Nazywam się Jan Kowalski, telefon +48 22 7654321, jan.kowalski@grill.pl.", "Jan Kowalski", "+48 22 7654321", "jan.kowalski@grill.pl"),
        ("nl", "Mijn naam is Pieter Bakker, bel +31 33 4567890 of mail pieter@fry.nl.", "Pieter Bakker", "+31 33 4567890", "pieter@fry.nl"),
        ("es", "Me llamo Carlos García, teléfono +34 91 2345678, correo carlos@bun.es.", "Carlos García", "+34 91 2345678", "carlos@bun.es"),
        ("sv", "Jag heter Erik Lindqvist, ring +46 8 1234567 eller erik@nordic.se.", "Erik Lindqvist", "+46 8 1234567", "erik@nordic.se"),
    ],
)
def test_pii_redaction_all_six_languages(lang, sentence, name_tok, phone_tok, email_tok):
    redactor = PIIRedactor(known_names={name_tok})
    masked = redactor.redact_text(sentence)
    assert name_tok not in masked
    assert phone_tok not in masked
    assert email_tok not in masked
    assert "[PERSON]" in masked
    assert "[PHONE]" in masked
    assert "[EMAIL]" in masked
