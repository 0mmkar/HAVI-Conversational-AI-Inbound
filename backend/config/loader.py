"""Configuration loader with strict Pydantic validation at startup (REQ-MKT-03)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any
import yaml

from backend.config.models import (
    C4CCategoriesConfig,
    FAQConfig,
    IntentsCatalogue,
    MarketConfig,
    MarketHolidaysConfig,
    SeedConfig,
    Settings,
)


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        raise FileNotFoundError(f"Required configuration file not found: {path}")
    with path.open("r", encoding="utf-8") as f:
        data = yaml.safe_load(f) or {}
    if not isinstance(data, dict):
        raise ValueError(f"Configuration file {path} must contain a YAML mapping at root.")
    return data


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


class ConfigBundle:
    """Validated, immutable-in-runtime configuration bundle for all markets and catalogues."""

    def __init__(self, config_dir: Path | str | None = None) -> None:
        settings = get_settings()
        self.config_dir = Path(config_dir or settings.config_dir)
        self.seed: SeedConfig = SeedConfig.model_validate(_read_yaml(self.config_dir / "seed.yaml"))
        self.intents: IntentsCatalogue = IntentsCatalogue.model_validate(
            _read_yaml(self.config_dir / "intents.yaml")
        )
        self.c4c_categories: C4CCategoriesConfig = C4CCategoriesConfig.model_validate(
            _read_yaml(self.config_dir / "c4c_categories.yaml")
        )
        self.vocab: dict[str, Any] = _read_yaml(self.config_dir / "vocab.yaml")

        self.markets: dict[str, MarketConfig] = {}
        self.holidays: dict[str, MarketHolidaysConfig] = {}
        self.faqs: dict[str, FAQConfig] = {}

        markets_dir = self.config_dir / "markets"
        if not markets_dir.exists():
            raise FileNotFoundError(f"Markets config directory not found: {markets_dir}")

        for yaml_file in sorted(markets_dir.glob("*.yaml")):
            mkt = MarketConfig.model_validate(_read_yaml(yaml_file))
            self.markets[mkt.market_code] = mkt

            # Validate holidays file
            h_path = self.config_dir / mkt.holidays_file
            if h_path.exists():
                self.holidays[mkt.market_code] = MarketHolidaysConfig.model_validate(_read_yaml(h_path))
            else:
                self.holidays[mkt.market_code] = MarketHolidaysConfig(market_code=mkt.market_code)

            # Validate FAQ file (optional / empty by default per REQ-INFO-03)
            faq_path = self.config_dir / "faq" / f"{mkt.market_code}.yaml"
            if faq_path.exists():
                self.faqs[mkt.market_code] = FAQConfig.model_validate(_read_yaml(faq_path))
            else:
                self.faqs[mkt.market_code] = FAQConfig(market_code=mkt.market_code)

        # Cross-validate enabled_intents against intents catalogue
        known_intents = {i.id for i in self.intents.intents}
        for code, mkt in self.markets.items():
            for intent_id in mkt.enabled_intents:
                if intent_id not in known_intents:
                    raise ValueError(
                        f"Market {code} enables unknown intent '{intent_id}' not in intents.yaml"
                    )

    def get_market(self, market_code: str) -> MarketConfig:
        code = market_code.upper()
        if code not in self.markets:
            raise KeyError(f"Unknown market code: {market_code}")
        return self.markets[code]


_bundle_cache: ConfigBundle | None = None


def get_config_bundle(reload: bool = False) -> ConfigBundle:
    global _bundle_cache
    if _bundle_cache is None or reload:
        _bundle_cache = ConfigBundle()
    return _bundle_cache
