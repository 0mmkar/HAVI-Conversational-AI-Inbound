# Architecture (`REQ-ARCH-01` .. `REQ-ARCH-05`)

## Layered Design
- **UI (`/frontend`):** React + Vite + TypeScript (Call Simulator + Back-Office + Dashboard).
- **Channel Layer (`backend/adapters/channel.py`):** `ChannelAdapter` (`TextChannelAdapter` active, `VoiceChannelAdapter` stub).
- **Orchestrator (`backend/agent/orchestrator.py`):** Deterministic state machine enforcing P1–P8 in code.
- **Tool Layer (`backend/agent/tools.py`):** 11 named tools; only `sr_create` and `sr_update` mutate C4C state.
- **Adapters & Repositories (`backend/adapters/`, `backend/repositories/`):** Read-only SQLite access to `havi_data.db`, local `agent_runtime.db`, HTTP `MockC4CAdapter` to `:8001`.
- **Mock SAP C4C (`/mock_c4c`):** Separate FastAPI service with `c4c_mock.db`, idempotency, fault injection, and minimal CS UI.

## State Machine
```mermaid
stateDiagram-v2
    [*] --> START
    START --> GREETING
    GREETING --> IDENTIFY
    IDENTIFY --> CAPTURE_INTENT: Confirmed or Dummy Fallback
    CAPTURE_INTENT --> COLLECT_SLOTS: Known & Enabled Intent
    CAPTURE_INTENT --> HANDOVER: Unsupported / Human / Sensitive / Urgent (In Hours)
    CAPTURE_INTENT --> CLOSE: Unsupported / Sensitive (After Hours)
    COLLECT_SLOTS --> READ_BACK: All Slots Validated
    READ_BACK --> DUPLICATE_CHECK: Explicit YES
    READ_BACK --> COLLECT_SLOTS: NO / Correction (< max)
    READ_BACK --> HANDOVER: Max Read-backs (In Hours)
    READ_BACK --> CLOSE: Max Read-backs (After Hours)
    DUPLICATE_CHECK --> SR_WRITE: No Dup or Fallback
    DUPLICATE_CHECK --> NEXT_REQUEST: Duplicate Patched
    SR_WRITE --> NEXT_REQUEST: SR Created or Outbox
    NEXT_REQUEST --> CAPTURE_INTENT: Another Request
    NEXT_REQUEST --> CLOSE: Done
    HANDOVER --> END
    CLOSE --> END
    END --> [*]
```

## Key Sequence Flows

### 1. Identified Happy Path
```mermaid
sequenceDiagram
    Caller->>Orchestrator: Start Call (phone)
    Orchestrator->>CustomerRepo: customer_lookup(phone)
    Orchestrator-->>Caller: Opening Notice + Propose (Number, City, Street)
    Caller->>Orchestrator: "Ja, stimmt"
    Orchestrator->>Caller: Ask Request
    Caller->>Orchestrator: Order Change + Date + Items
    Orchestrator->>RoutePlanRepo: route_plan_lookup(date)
    Orchestrator->>AssortmentRepo: assortment_lookup(item)
    Orchestrator-->>Caller: Read-back Summary
    Caller->>Orchestrator: "Ja"
    Orchestrator->>MockC4C: GET open SRs (duplicate check)
    Orchestrator->>MockC4C: POST /servicerequests (Idempotency-Key)
    Orchestrator-->>Caller: SR #8000xxx + SLA
```

### 2. Dummy Customer Fallback
```mermaid
sequenceDiagram
    Caller->>Orchestrator: Unknown phone / 2 failed ID attempts
    Orchestrator->>Orchestrator: identification_status = DUMMY
    Orchestrator-->>Caller: Ask name/restaurant/address + request
    Caller->>Orchestrator: Request details + Read-back YES
    Note over Orchestrator: Duplicate check skipped for DUMMY
    Orchestrator->>MockC4C: POST /servicerequests (customer_id=DE999999, is_dummy=true)
```

### 3. Duplicate Detection & Fallback
```mermaid
sequenceDiagram
    Orchestrator->>MockC4C: GET open SRs (same customer + service + incident within 3d)
    alt Duplicate Found & sr_update_enabled=true
        Orchestrator->>MockC4C: PATCH /servicerequests/{id} (append note)
        Orchestrator-->>Caller: Reference existing SR # and date
    else sr_update_enabled=false or PATCH fails
        Orchestrator->>MockC4C: POST /servicerequests (duplicate_of_sr_id=existing)
    end
```

### 4. Handover & Failed Transfer
```mermaid
sequenceDiagram
    Orchestrator->>MockC4C: POST /servicerequests (always SR first)
    alt In Service Hours
        Orchestrator->>HandoverAdapter: transfer(payload without full transcript)
        alt Transfer Succeeds
            Orchestrator-->>Caller: "Transferring you to Customer Service..."
        else Transfer Fails
            Orchestrator->>MockC4C: PATCH (flag_callback_required=true)
            Orchestrator-->>Caller: "CS will call you back"
        end
    else After Hours
        Orchestrator-->>Caller: "CS will follow up next working day"
    end
```

### 5. C4C Create Failure & Outbox Reconciliation
```mermaid
sequenceDiagram
    Orchestrator->>MockC4C: POST /servicerequests (3 retries w/ backoff)
    MockC4C-->>Orchestrator: 503 Service Unavailable
    Orchestrator->>OutboxRepo: Enqueue PENDING_RECONCILIATION
    Orchestrator->>EventPublisher: sr.create_failed
    Orchestrator-->>Caller: "Request recorded, CS will follow up" (no SR#)
    Note over OutboxReconciler,MockC4C: Periodic / On-Demand Reconciliation
    OutboxReconciler->>MockC4C: POST /servicerequests (same Idempotency-Key)
    MockC4C-->>OutboxReconciler: 201 Created
    OutboxReconciler->>OutboxRepo: Mark RECONCILED
```
