"""Integration tests for Mock SAP C4C service (REQ-TEST-02)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from mock_c4c.app import create_mock_c4c_app
from mock_c4c.seed import seed_c4c


def test_mock_c4c_crud_idempotency_and_faults(tmp_path):
    db_path = str(tmp_path / "c4c_test.db")
    seed_c4c(db_path)
    app = create_mock_c4c_app(db_path)
    client = TestClient(app)

    payload = {
        "customer_id": "DE100001",
        "is_dummy_customer": False,
        "service_category": "CS_ORDER_MGMT",
        "incident_category": "INC_ORDER_CHANGE",
        "cause_category": "CAUSE_CUSTOMER_REQ",
        "subject": "[DE] Test SR",
        "summary": "Test summary",
        "interaction_id": "int-123",
        "market": "DE",
        "language": "de",
    }

    # Idempotency: same key returns same SR ID
    r1 = client.post("/sap/c4c/odata/v1/servicerequests", json=payload, headers={"Idempotency-Key": "int-123:1"})
    r2 = client.post("/sap/c4c/odata/v1/servicerequests", json=payload, headers={"Idempotency-Key": "int-123:1"})
    assert r1.status_code == 201
    assert r2.status_code == 201
    assert r1.json()["id"] == r2.json()["id"]
    sr_id = r1.json()["id"]

    # Query & Patch
    q = client.get("/sap/c4c/odata/v1/servicerequests", params={"customer": "DE100001", "status": "OPEN"})
    assert q.status_code == 200
    assert any(item["id"] == sr_id for item in q.json())

    p = client.patch(f"/sap/c4c/odata/v1/servicerequests/{sr_id}", json={"flag_callback_required": True})
    assert p.status_code == 200
    assert p.json()["flag_callback_required"] is True

    # Fault simulation
    client.post("/_admin/faults", json={"create_fails": True, "update_fails": False, "query_fails": False, "latency_ms": 0})
    r_fail = client.post("/sap/c4c/odata/v1/servicerequests", json=payload, headers={"Idempotency-Key": "int-123:2"})
    assert r_fail.status_code == 503
    client.post("/_admin/faults", json={"create_fails": False, "update_fails": False, "query_fails": False, "latency_ms": 0})
