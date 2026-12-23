# HAVI SAP C4C (Service Cloud) Mock Platform & OData API

A full-stack mock **SAP Cloud for Customer (C4C) / Service Cloud** web application and OData v1 (`c4codataapi`) backend tailored for **HAVI's Customer Service AI Calling Agent POC**.

## Quick Start

```powershell
# Development mode (Express backend on :4000 + Vite React UI on :5173)
npm.cmd run dev

# Or build & serve production bundle from single Express server (:4000)
npm.cmd run build
npm.cmd start
```

Open **http://localhost:5173** (dev) or **http://localhost:4000** (production).

## Key Features Replicating SAP C4C
1. **SAP Fiori RUI Shell & Home Cockpit**: KPI tiles, L1 AI resolution rate, Expert Team queue distribution, and live OData integration feed.
2. **Service → Tickets (Object Work List)**: SAP Query selector, faceted filters (Brand, Priority, Support Team), search across ID/Store/Order/ANI, CSV export, and Quick Create modal.
3. **Ticket Detail View (8 SAP C4C Facets)**:
   - **Overview**: Standard C4C Header/Classification, 4-Level Service Catalog, HAVI Supply Chain (`Z_*_KUT`) extensions, Scope & Routing Decision, and AI Calling Agent Telemetry.
   - **Interactions & Timeline**: Chronological communication feed with expandable AI Voice Call transcripts and an interactive note/call composer.
   - **Involved Parties**: `ServiceRequestParty` table (Account, Ship-To Store, Caller Contact, Processor, Support Team).
   - **Orders & Cold Chain**: Linked HAVI ERP Order, Delivery/Route info, Cold Chain Temp telemetry, and SKU items with **Customer-Facing Supplier Masking Toggle**.
   - **SLA & Milestones**: Initial Response & Resolution Due tracking.
   - **Related Transactions**: Predecessor Orders/Deliveries and one-click Follow-Up documents (Credit Memo, Hotshot Dispatch, QM Hold).
   - **Attachments**: Call recordings, POD PDFs, IoT temperature logs.
   - **Changes & OData JSON**: Field-level audit trail + live OData JSON payload inspector.
4. **Agent Desktop (CTI & AI Call Simulator)**: Trigger live incoming restaurant call scenarios (L1 ETA check, L3 Cold Chain Excursion, L2 Pricing Dispute, or Repeat Follow-Up Call) with instant Caller Screen-Pop.
5. **OData API Playground & 45-Attribute Dictionary**: Test live `GET`, `POST`, `PATCH` calls directly against `/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection` and copy cURL commands for your AI Voice Agent.

## SAP C4C OData Endpoints for Your AI Calling Agent
- `GET /sap/c4c/odata/v1/c4codataapi/$metadata`
- `GET /sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection?$filter=Z_StoreNumber eq 'MCD-NY-0412'`
- `GET /sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection('SR-100482')`
- `POST /sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection`
- `PATCH /sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection('SR-100482')`
- `POST /sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection('SR-100482')/ServiceRequestTextCollection`
- `GET /sap/c4c/odata/v1/c4codataapi/AccountCollection`
- `GET /sap/c4c/odata/v1/c4codataapi/ContactCollection`
