# 15-Minute Guided Demo Script (German Market First)

1. **Setup:** Open `http://127.0.0.1:5173` (Call Simulator) and `http://127.0.0.1:8001/ui` (Mock SAP C4C). Sign into Back-Office as `admin` / `havi-admin`.
2. **Happy Order Change (`DE`):** Select `DE`, pick `single_match` phone, Start Call → confirm `"Ja, stimmt"` → `"Ich möchte morgen 2 Kisten Pommes hinzufügen"` → confirm read-back `"Ja"` → verify SR in Debug Panel & Mock C4C UI.
3. **Missing-Item Claim:** New call → `"DE100005"` → `"Ja"` → `"Bei meiner Lieferung heute fehlten 2 Kisten Pommes"` → confirm read-back → verify `CLAIMS_QUALITY` queue.
4. **Dummy Fallback:** Select `unknown` phone → give 2 unknown names → observe Dummy fallback → `"Bistro Demo, Hauptstr. 1"` → `"Ich möchte morgen 2 Kisten Pommes hinzufügen"` → confirm → verify `DE999999` (`DUMMY` badge) in Mock C4C and use **"Reassign from Dummy"** in Mock C4C UI.
5. **Duplicate Check:** New call → `"DE100001"` (has seeded open `ORDER_CHANGE` SR `#8000001`) → `"Ja"` → `"Ich möchte morgen 2 Kisten Pommes hinzufügen"` → `"Ja"` → agent cites `#8000001` and appends note instead of creating a duplicate.
6. **Multi-Request:** New call → `"DE100005"` → `"Ja"` → `"Ich möchte morgen 2 Kisten Pommes hinzufügen"` → `"Ja"` → `"Ja"` → `"Wann ist meine nächste Lieferung geplant?"` → `"Nein"` → closing states total count `2`.
7. **After-Hours:** Set Simulated Date/Time to `2026-12-25T10:00:00+01:00` (Christmas Day) → Start Call → request human → agent creates SR and states next working day (`2026-12-28`).
8. **Sensitive / Food-Safety Handover:** Clear Date/Time → Start Call → `"DE100005"` → `"Ja"` → `"Die Kühlkette wurde unterbrochen, das Fleisch ist verdorben!"` → agent gives zero safety instructions, creates `URGENT` SR, transfers to `Claims & Quality DE` (visible in Back-Office **CS Live Queue**).
9. **Failed Transfer:** Toggle **"Simulate Failed Transfer"** → Start Call → `"Ich möchte mit einem Mitarbeiter sprechen"` → verify `flag_callback_required=true` in Mock C4C.
10. **C4C Outage + Reconciliation:** Enable `create_fails` in Admin fault toggles → complete a call → agent gives outbox fallback message (no SR#) → open **Outbox & Purge** tab → disable `create_fails` → click **Reconcile Pending Now** → SR appears in Mock C4C.
11. **Dashboard:** Open **Dashboard** tab to review volume, ID outcomes, SR success rate, handover reasons, p50/p95 latency, and Business Benefit Automation Rate.
