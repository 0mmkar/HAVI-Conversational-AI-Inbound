"""Inject synthetic-data (2).zip + missing 7-market HAVI showcase records into HAVI_SAP_C4C_Mock (:4000)."""

from __future__ import annotations

import csv
import io
import zipfile
from pathlib import Path
from typing import Any
import httpx
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from backend.config.loader import get_config_bundle, get_settings
from backend.repositories.db import create_havi_ro_engine
from backend.repositories.havi_models import CustomerORM

MARKETS_LANG = {"DE": "de", "IT": "it", "PL": "pl", "NL": "nl", "ES": "es", "SE": "sv", "UK": "en"}


def _load_zip_csv(zf: zipfile.ZipFile, member: str) -> list[dict[str, str]]:
    with zf.open(member) as f:
        return list(csv.DictReader(io.TextIOWrapper(f, encoding="utf-8")))


def inject_all(
    zip_path: str = "synthetic-data (2).zip",
    c4c_url: str | None = None,
) -> dict[str, int]:
    settings = get_settings()
    base_url = (c4c_url or settings.mock_c4c_url).rstrip("/")
    config = get_config_bundle()

    # 1. Collect accounts from havi_data.db (2 per market + dummy per market) & synthetic-data (2).zip
    havi_sf = sessionmaker(bind=create_havi_ro_engine(), autoflush=False, autocommit=False, expire_on_commit=False)
    accounts: list[dict[str, Any]] = []

    for mkt, lang in MARKETS_LANG.items():
        accounts.append(
            {
                "AccountID": f"{mkt}999999",
                "Name": f"DUMMY CUSTOMER ({mkt})",
                "Brand": "UNVERIFIED",
                "PrimaryDC": f"DC-{mkt}-01",
                "SLAProfile": "HAVI-STANDARD",
                "Stores": [],
            }
        )
        with havi_sf() as db:
            rows = db.scalars(
                select(CustomerORM).where(CustomerORM.market == mkt).limit(2)
            ).all()
            for r in rows:
                accounts.append(
                    {
                        "AccountID": r.sap_customer_number,
                        "Name": r.name,
                        "Brand": r.alias,
                        "PrimaryDC": r.delivery_dc_id,
                        "SLAProfile": "HAVI-GOLD-QSR-24X7",
                        "Stores": [
                            {
                                "StoreID": r.sap_customer_number,
                                "StoreName": r.alias,
                                "City": r.city,
                                "Address": f"{r.street} {r.house_number}, {r.postcode} {r.city}",
                                "PrimaryContactID": f"CNT-{r.sap_customer_number}",
                                "PrimaryContactName": r.contacts[0].name if r.contacts else "Store Manager",
                                "PrimaryContactRole": "Restaurant Manager",
                                "PrimaryContactPhone": r.phone,
                                "PrimaryContactEmail": r.contacts[0].email if r.contacts else "",
                            }
                        ],
                    }
                )

    zip_srs: list[dict[str, str]] = []
    zp = Path(zip_path)
    if zp.exists():
        with zipfile.ZipFile(zp) as zf:
            custs = _load_zip_csv(zf, "synthetic-data/database/csv/customers.csv")
            for c in custs[:12]:
                accounts.append(
                    {
                        "AccountID": c["customer_no"],
                        "Name": c["customer_name"],
                        "Brand": c.get("segment", "QSR"),
                        "PrimaryDC": f"DC-{c['market']}-01",
                        "SLAProfile": "HAVI-GOLD-QSR-24X7",
                        "Stores": [],
                    }
                )
            zip_srs = _load_zip_csv(zf, "synthetic-data/database/csv/service_requests.csv")

    with httpx.Client(base_url=base_url, timeout=15.0) as client:
        r_acc = client.post("/api/accounts/bulk", json={"accounts": accounts})
        r_acc.raise_for_status()
        acc_res = r_acc.json()

        created_count = 0
        # 2. Inject representative SRs from synthetic-data (2).zip (aligned with HAVI flags)
        for idx, sr in enumerate(zip_srs[:14]):
            mkt = sr.get("market", "DE")
            lang = MARKETS_LANG.get(mkt, "de")
            inc_raw = sr.get("incident_category", "")
            unsupported = any(k in inc_raw.lower() for k in ["eta", "pod", "proof", "return"])
            idem = f"zip-sr-{sr.get('sr_id', idx)}"
            body = {
                "Name": f"[{mkt}] {sr.get('summary', 'Imported SR')[:80]}",
                "Description": sr.get("summary", ""),
                "BuyerPartyID": sr.get("customer_no", f"{mkt}100001"),
                "Z_StoreNumber": sr.get("delivery_point_no", sr.get("customer_no", "")),
                "ServicePriorityCode": "2" if sr.get("priority", "").upper() == "HIGH" else "3",
                "ServiceIssueCategoryID": "CS_GENERAL" if unsupported else "CS_ORDER_MGMT",
                "IncidentServiceIssueCategoryID": "INC_UNCLASSIFIED" if unsupported else "INC_ORDER_CHANGE",
                "CauseServiceIssueCategoryID": "CAUSE_REVIEW_REQUIRED" if unsupported else "CAUSE_CUSTOMER_REQ",
                "DataOriginTypeCode": "ZAI",
                "Z_Market": mkt,
                "Z_Language": lang,
                "Z_InteractionID": sr.get("interaction_id", f"zip-int-{idx}"),
                "Z_IsDummyCustomer": False,
                "Z_FlagUnsupportedIntent": unsupported,
                "Z_TranscriptRef": sr.get("interaction_id", f"zip-int-{idx}"),
                "Z_RoutingReason": sr.get("summary", ""),
            }
            resp = client.post(
                "/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection",
                json=body,
                headers={"Idempotency-Key": idem, "x-caller-agent": "AI_AGENT"},
            )
            if resp.status_code in (200, 201):
                created_count += 1

        # 3. Inject all missing showcase SRs across ALL 7 markets (DE, IT, PL, NL, ES, SE, UK)
        for mkt, lang in MARKETS_LANG.items():
            showcase_cases = [
                (
                    "dup_target",
                    {
                        "Name": f"[{mkt}] Open Order Change (Duplicate Demo Target)",
                        "Description": f"Seeded open ORDER_CHANGE SR for {mkt}100001 within 3-day duplicate window.",
                        "BuyerPartyID": f"{mkt}100001",
                        "ServicePriorityCode": "3",
                        "ServiceIssueCategoryID": "CS_ORDER_MGMT",
                        "IncidentServiceIssueCategoryID": "INC_ORDER_CHANGE",
                        "CauseServiceIssueCategoryID": "CAUSE_CUSTOMER_REQ",
                        "Z_IsDummyCustomer": False,
                    },
                ),
                (
                    "dummy_fallback",
                    {
                        "Name": f"[{mkt}] Unidentified Caller (Dummy Customer Fallback)",
                        "Description": "Caller could not be verified after 2 attempts. Captured restaurant details for CS verification.",
                        "BuyerPartyID": f"{mkt}999999",
                        "ServicePriorityCode": "3",
                        "ServiceIssueCategoryID": "CS_ORDER_MGMT",
                        "IncidentServiceIssueCategoryID": "INC_ORDER_CHANGE",
                        "CauseServiceIssueCategoryID": "CAUSE_CUSTOMER_REQ",
                        "Z_IsDummyCustomer": True,
                        "Z_DummyCapturedDetails": {"raw_caller_info": f"Demo Bistro {mkt}, High St 12", "reason": "not_found_after_max_attempts"},
                    },
                ),
                (
                    "unconfirmed_rb",
                    {
                        "Name": f"[{mkt}] Unconfirmed Request (Read-back Max Reached)",
                        "Description": "Read-back rejected twice; logged with flag_unconfirmed=true and handed over.",
                        "BuyerPartyID": f"{mkt}100002",
                        "ServicePriorityCode": "2",
                        "ServiceIssueCategoryID": "CS_CLAIMS",
                        "IncidentServiceIssueCategoryID": "INC_MISSING_ITEM",
                        "CauseServiceIssueCategoryID": "CAUSE_SHORT_PICK",
                        "Z_FlagUnconfirmed": True,
                        "Z_HandoverReason": "READBACK_MAX_REACHED",
                    },
                ),
                (
                    "failed_transfer",
                    {
                        "Name": f"[{mkt}] Human Handover Transfer Failed (Callback Required)",
                        "Description": "Transfer to CS queue failed; flag_callback_required=true set so no call is lost.",
                        "BuyerPartyID": f"{mkt}100002",
                        "ServicePriorityCode": "2",
                        "ServiceIssueCategoryID": "CS_GENERAL",
                        "IncidentServiceIssueCategoryID": "INC_HUMAN_HANDOVER",
                        "CauseServiceIssueCategoryID": "CAUSE_CUSTOMER_REQ",
                        "Z_FlagCallbackRequired": True,
                        "Z_HandoverReason": "HUMAN_REQUESTED",
                    },
                ),
                (
                    "unsupported_pod",
                    {
                        "Name": f"[{mkt}] Unsupported Request (POD / Customs / Live ETA)",
                        "Description": "Caller asked for Proof of Delivery / CMR; flagged unsupported and routed to CS.",
                        "BuyerPartyID": f"{mkt}100001",
                        "ServicePriorityCode": "3",
                        "ServiceIssueCategoryID": "CS_GENERAL",
                        "IncidentServiceIssueCategoryID": "INC_HUMAN_HANDOVER",
                        "CauseServiceIssueCategoryID": "CAUSE_CUSTOMER_REQ",
                        "Z_FlagUnsupportedIntent": True,
                        "Z_HandoverReason": "UNSUPPORTED_INTENT",
                    },
                ),
                (
                    "food_safety",
                    {
                        "Name": f"[{mkt}] Cold Chain Excursion / Food Safety",
                        "Description": "Cold chain deviation reported. No safety instructions given; escalated URGENT to Claims/QA.",
                        "BuyerPartyID": f"{mkt}100002",
                        "ServicePriorityCode": "1",
                        "ServiceIssueCategoryID": "CS_QUALITY_SAFETY",
                        "IncidentServiceIssueCategoryID": "INC_FOOD_SAFETY",
                        "CauseServiceIssueCategoryID": "CAUSE_TEMP_DEVIATION",
                        "Z_ColdChainExcursionFlag": True,
                        "Z_ScopeClassification": "L3_CRITICAL_ESCALATION",
                        "Z_HandoverReason": "SENSITIVE_OR_FOOD_SAFETY",
                    },
                ),
                (
                    "after_hours",
                    {
                        "Name": f"[{mkt}] After-Hours / Holiday Request (Next Working Day)",
                        "Description": "Call received outside service hours / on market holiday; scheduled for next working day follow-up.",
                        "BuyerPartyID": f"{mkt}100001",
                        "ServicePriorityCode": "3",
                        "ServiceIssueCategoryID": "CS_DELIVERY",
                        "IncidentServiceIssueCategoryID": "INC_LATE_DELIVERY",
                        "CauseServiceIssueCategoryID": "CAUSE_TRANSPORT_DELAY",
                        "Z_HandoverReason": "AFTER_HOURS_NEXT_WORKING_DAY",
                    },
                ),
                (
                    "abandoned",
                    {
                        "Name": f"[{mkt}] Abandoned Call (SR Still Created per P4)",
                        "Description": "Caller ended conversation early; SR created automatically for full traceability.",
                        "BuyerPartyID": f"{mkt}999999",
                        "ServicePriorityCode": "7",
                        "ServiceIssueCategoryID": "CS_GENERAL",
                        "IncidentServiceIssueCategoryID": "INC_UNCLASSIFIED",
                        "CauseServiceIssueCategoryID": "CAUSE_ABANDONED",
                        "Z_IsDummyCustomer": True,
                        "Z_HandoverReason": "ABANDONED",
                    },
                ),
            ]
            for case_id, fields in showcase_cases:
                idem = f"showcase:{mkt}:{case_id}"
                payload = {
                    **fields,
                    "DataOriginTypeCode": "ZAI",
                    "Z_Market": mkt,
                    "Z_Language": lang,
                    "Z_InteractionID": f"showcase-{mkt.lower()}-{case_id}",
                    "Z_TranscriptRef": f"showcase-{mkt.lower()}-{case_id}",
                    "Z_RoutingReason": fields["Description"],
                }
                resp = client.post(
                    "/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection",
                    json=payload,
                    headers={"Idempotency-Key": idem, "x-caller-agent": "AI_AGENT"},
                )
                if resp.status_code in (200, 201):
                    created_count += 1

    return {"accounts_added": acc_res.get("added", 0), "total_accounts": acc_res.get("total_accounts", 0), "srs_injected": created_count}


if __name__ == "__main__":
    print(inject_all())
