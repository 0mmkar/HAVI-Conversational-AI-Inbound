import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { createInitialSeedData } from './seedData.js';
import {
  LIFE_CYCLE_STATUS_CODES,
  USER_LIFE_CYCLE_STATUS_CODES,
  PRIORITY_CODES,
  PROCESSING_TYPE_CODES,
  CLASSIFICATION_CODES,
  DATA_ORIGIN_CODES,
  ESCALATION_STATUS_CODES,
  SENTIMENT_CODES,
  TEMPERATURE_ZONES,
  SERVICE_CATEGORIES,
  OBJECT_CATEGORIES,
  CAUSE_CATEGORIES,
  ACTIVITY_CATEGORIES,
  EXPERT_TEAMS,
  ATTRIBUTE_DICTIONARY,
} from './catalogs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function ensureDummyAccounts(data) {
  const markets = ['DE', 'IT', 'PL', 'NL', 'ES', 'SE', 'UK'];
  for (const mkt of markets) {
    const dummyId = `${mkt}999999`;
    if (!data.accounts.some((a) => a.AccountID === dummyId)) {
      data.accounts.push({
        AccountID: dummyId,
        Name: `DUMMY CUSTOMER (${mkt})`,
        Brand: 'UNVERIFIED',
        PrimaryDC: `DC-${mkt}-01`,
        SLAProfile: 'HAVI-STANDARD',
        Stores: [],
      });
    }
  }
  return data;
}

function loadDb() {
  if (!fs.existsSync(DB_PATH)) {
    const seed = ensureDummyAccounts(createInitialSeedData());
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  }
  try {
    return ensureDummyAccounts(JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')));
  } catch {
    const seed = ensureDummyAccounts(createInitialSeedData());
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  }
}

let db = loadDb();
const faults = { create_fails: false, update_fails: false, query_fails: false, latency_ms: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function saveDb() {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

// SSE Clients for real-time UI updates when AI Agent hits OData/REST API
const sseClients = new Set();
function broadcastEvent(eventType, payload) {
  const msg = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch {
      sseClients.delete(res);
    }
  }
}

function addApiLog(method, reqPath, status, actor, summary) {
  const log = {
    ID: `LOG-${Date.now().toString().slice(-5)}`,
    Timestamp: new Date().toISOString(),
    Method: method,
    Path: reqPath,
    Status: status,
    Actor: actor || 'API-Client',
    Summary: summary,
  };
  db.apiLogs.unshift(log);
  if (db.apiLogs.length > 100) db.apiLogs.length = 100;
  saveDb();
  broadcastEvent('api_log', log);
}

// Helper: Resolve SAP C4C Text fields and HAVI Auto-Routing
function enrichTicketPayload(input, existing = null) {
  const now = new Date();
  const nowIso = now.toISOString();

  const priorityObj =
    PRIORITY_CODES.find((p) => p.code === (input.ServicePriorityCode ?? existing?.ServicePriorityCode ?? '3')) ||
    PRIORITY_CODES[2];

  const userStatusObj =
    USER_LIFE_CYCLE_STATUS_CODES.find(
      (u) => u.code === (input.ServiceRequestUserLifeCycleStatusCode ?? existing?.ServiceRequestUserLifeCycleStatusCode ?? 'Z1')
    ) || USER_LIFE_CYCLE_STATUS_CODES[0];

  const lifeCycleCode = input.ServiceRequestLifeCycleStatusCode ?? userStatusObj.lifeCycleCode ?? existing?.ServiceRequestLifeCycleStatusCode ?? '1';
  const lifeCycleObj = LIFE_CYCLE_STATUS_CODES.find((l) => l.code === lifeCycleCode) || LIFE_CYCLE_STATUS_CODES[0];

  const procTypeObj =
    PROCESSING_TYPE_CODES.find((p) => p.code === (input.ProcessingTypeCode ?? existing?.ProcessingTypeCode ?? 'SRRQ')) ||
    PROCESSING_TYPE_CODES[0];

  const classObj =
    CLASSIFICATION_CODES.find(
      (c) => c.code === (input.ServiceRequestClassificationCode ?? existing?.ServiceRequestClassificationCode ?? '3')
    ) || CLASSIFICATION_CODES[2];

  const originObj =
    DATA_ORIGIN_CODES.find((d) => d.code === (input.DataOriginTypeCode ?? existing?.DataOriginTypeCode ?? 'ZAI')) ||
    DATA_ORIGIN_CODES[0];

  const escObj =
    ESCALATION_STATUS_CODES.find((e) => e.code === (input.EscalationStatusCode ?? existing?.EscalationStatusCode ?? '1')) ||
    ESCALATION_STATUS_CODES[0];

  const catObj =
    SERVICE_CATEGORIES.find((c) => c.id === (input.ServiceIssueCategoryID ?? existing?.ServiceIssueCategoryID)) || null;
  const incObj =
    catObj?.incidents.find((i) => i.id === (input.IncidentServiceIssueCategoryID ?? existing?.IncidentServiceIssueCategoryID)) ||
    null;
  const objCat =
    OBJECT_CATEGORIES.find((o) => o.id === (input.ObjectServiceIssueCategoryID ?? existing?.ObjectServiceIssueCategoryID)) || null;
  const causeCat =
    CAUSE_CATEGORIES.find((c) => c.id === (input.CauseServiceIssueCategoryID ?? existing?.CauseServiceIssueCategoryID)) || null;
  const actCat =
    ACTIVITY_CATEGORIES.find((a) => a.id === (input.ActivityServiceIssueCategoryID ?? existing?.ActivityServiceIssueCategoryID)) ||
    null;

  // Determine Scope & Support Team if not explicitly provided on create
  let scope = input.Z_ScopeClassification ?? existing?.Z_ScopeClassification;
  let teamId = input.ServiceSupportTeamPartyID ?? existing?.ServiceSupportTeamPartyID;

  if (!scope) {
    if (input.Z_ColdChainExcursionFlag === true || input.ServiceIssueCategoryID === 'COLD_CHN') {
      scope = 'L3_CRITICAL_ESCALATION';
      teamId = teamId || 'TEAM-COLD-QA';
    } else if (incObj) {
      scope = incObj.scope;
      teamId = teamId || incObj.team;
    } else if (catObj) {
      scope = catObj.defaultScope;
      teamId = teamId || catObj.defaultTeam;
    } else {
      scope = 'L1_CS_IN_SCOPE';
      teamId = teamId || 'TEAM-L1-CS';
    }
  }
  const teamObj = EXPERT_TEAMS.find((t) => t.id === teamId) || EXPERT_TEAMS[0];

  // Resolve Account / Store / Contact names if IDs supplied
  const acc = db.accounts.find((a) => a.AccountID === (input.BuyerPartyID ?? existing?.BuyerPartyID));
  const store = acc?.Stores.find((s) => s.StoreID === (input.Z_StoreNumber ?? existing?.Z_StoreNumber)) || acc?.Stores[0];

  const respDue = existing?.InitialResponseDueDateTime || new Date(now.getTime() + priorityObj.slaResponseMin * 60000).toISOString();
  const resDue = existing?.ResolutionDueDateTime || new Date(now.getTime() + priorityObj.slaResolutionMin * 60000).toISOString();

  const merged = {
    ...(existing || {}),
    ...input,
    ServicePriorityCode: priorityObj.code,
    ServicePriorityCodeText: priorityObj.text,
    ServiceRequestUserLifeCycleStatusCode: userStatusObj.code,
    ServiceRequestUserLifeCycleStatusCodeText: userStatusObj.text,
    ServiceRequestLifeCycleStatusCode: lifeCycleObj.code,
    ServiceRequestLifeCycleStatusCodeText: lifeCycleObj.text,
    ProcessingTypeCode: procTypeObj.code,
    ProcessingTypeCodeText: procTypeObj.text,
    ServiceRequestClassificationCode: classObj.code,
    ServiceRequestClassificationCodeText: classObj.text,
    DataOriginTypeCode: originObj.code,
    DataOriginTypeCodeText: originObj.text,
    EscalationStatusCode: escObj.code,
    EscalationStatusCodeText: escObj.text,

    ServiceIssueCategoryID: catObj?.id ?? input.ServiceIssueCategoryID ?? existing?.ServiceIssueCategoryID ?? 'ORD_MGMT',
    ServiceIssueCategoryName: catObj?.name ?? existing?.ServiceIssueCategoryName ?? 'Order Management & Replenishment',
    IncidentServiceIssueCategoryID:
      incObj?.id ?? input.IncidentServiceIssueCategoryID ?? existing?.IncidentServiceIssueCategoryID ?? '',
    IncidentServiceIssueCategoryName: incObj?.name ?? existing?.IncidentServiceIssueCategoryName ?? '',
    ObjectServiceIssueCategoryID: objCat?.id ?? input.ObjectServiceIssueCategoryID ?? existing?.ObjectServiceIssueCategoryID ?? '',
    ObjectServiceIssueCategoryName: objCat?.name ?? existing?.ObjectServiceIssueCategoryName ?? '',
    CauseServiceIssueCategoryID: causeCat?.id ?? input.CauseServiceIssueCategoryID ?? existing?.CauseServiceIssueCategoryID ?? '',
    CauseServiceIssueCategoryName: causeCat?.name ?? existing?.CauseServiceIssueCategoryName ?? '',
    ActivityServiceIssueCategoryID:
      actCat?.id ?? input.ActivityServiceIssueCategoryID ?? existing?.ActivityServiceIssueCategoryID ?? '',
    ActivityServiceIssueCategoryName: actCat?.name ?? existing?.ActivityServiceIssueCategoryName ?? '',

    BuyerPartyID: acc?.AccountID ?? input.BuyerPartyID ?? existing?.BuyerPartyID ?? '',
    BuyerPartyName: acc?.Name ?? input.BuyerPartyName ?? existing?.BuyerPartyName ?? 'Unknown Restaurant Account',
    BuyerMainContactPartyID:
      input.BuyerMainContactPartyID ?? existing?.BuyerMainContactPartyID ?? store?.PrimaryContactID ?? '',
    BuyerMainContactPartyName:
      input.BuyerMainContactPartyName ?? existing?.BuyerMainContactPartyName ?? store?.PrimaryContactName ?? '',
    Z_RestaurantBrand: input.Z_RestaurantBrand ?? existing?.Z_RestaurantBrand ?? acc?.Brand ?? '',
    Z_StoreNumber: input.Z_StoreNumber ?? existing?.Z_StoreNumber ?? store?.StoreID ?? '',
    Z_DeliveryCenterID: input.Z_DeliveryCenterID ?? existing?.Z_DeliveryCenterID ?? acc?.PrimaryDC ?? '',

    ProcessorPartyID: input.ProcessorPartyID ?? existing?.ProcessorPartyID ?? (scope === 'L1_CS_IN_SCOPE' ? 'HAVI-VA-01' : 'UNASSIGNED'),
    ProcessorPartyName:
      input.ProcessorPartyName ??
      existing?.ProcessorPartyName ??
      (scope === 'L1_CS_IN_SCOPE' ? 'HAVI AI Voice Agent (L1)' : teamObj.lead),
    ServiceSupportTeamPartyID: teamObj.id,
    ServiceSupportTeamPartyName: teamObj.name,
    Z_ScopeClassification: scope,

    CreationDateTime: existing?.CreationDateTime ?? nowIso,
    LastChangeDateTime: nowIso,
    InitialResponseDueDateTime: respDue,
    InitialResponseActualDateTime: existing?.InitialResponseActualDateTime ?? nowIso,
    ResolutionDueDateTime: resDue,
    ResolutionActualDateTime:
      lifeCycleObj.code === '4' || lifeCycleObj.code === '5' ? existing?.ResolutionActualDateTime ?? nowIso : null,
    ServiceLevelObjectiveID: existing?.ServiceLevelObjectiveID ?? acc?.SLAProfile ?? 'HAVI-GOLD-QSR-24X7',
    SLAComplianceStatus:
      lifeCycleObj.code === '4' || lifeCycleObj.code === '5'
        ? 'Met'
        : new Date(resDue).getTime() < Date.now()
          ? 'Breached'
          : new Date(resDue).getTime() - Date.now() < 3600 * 1000
            ? 'Warning (< 60m to Resolution Due)'
            : 'On Track',

    Z_SupplierVisibilityMasked: input.Z_SupplierVisibilityMasked ?? existing?.Z_SupplierVisibilityMasked ?? true,
    Z_CurrencyCode: input.Z_CurrencyCode ?? existing?.Z_CurrencyCode ?? 'USD',

    // REQ-C4C-02 & REQ-DUP-01 alignment fields
    Z_IdempotencyKey: input.Z_IdempotencyKey ?? existing?.Z_IdempotencyKey ?? null,
    Z_InteractionID: input.Z_InteractionID ?? existing?.Z_InteractionID ?? '',
    Z_IsDummyCustomer: input.Z_IsDummyCustomer ?? existing?.Z_IsDummyCustomer ?? false,
    Z_DummyCapturedDetails: input.Z_DummyCapturedDetails ?? existing?.Z_DummyCapturedDetails ?? {},
    Z_RelatedSRIDs: input.Z_RelatedSRIDs ?? existing?.Z_RelatedSRIDs ?? [],
    Z_DuplicateOfSRID: input.Z_DuplicateOfSRID ?? existing?.Z_DuplicateOfSRID ?? null,
    Z_HandoverReason: input.Z_HandoverReason ?? existing?.Z_HandoverReason ?? null,
    Z_FlagUnconfirmed: input.Z_FlagUnconfirmed ?? existing?.Z_FlagUnconfirmed ?? false,
    Z_FlagCallbackRequired: input.Z_FlagCallbackRequired ?? existing?.Z_FlagCallbackRequired ?? false,
    Z_FlagUnsupportedIntent: input.Z_FlagUnsupportedIntent ?? existing?.Z_FlagUnsupportedIntent ?? false,
    Z_LookupsPerformed: input.Z_LookupsPerformed ?? existing?.Z_LookupsPerformed ?? {},
    Z_TranscriptRef: input.Z_TranscriptRef ?? existing?.Z_TranscriptRef ?? input.Z_InteractionID ?? '',
    Z_Market: input.Z_Market ?? existing?.Z_Market ?? '',
    Z_Language: input.Z_Language ?? existing?.Z_Language ?? 'en',
  };

  return merged;
}

function findTicket(idOrObjectId) {
  const clean = String(idOrObjectId).replace(/^['"]|['"]$/g, '');
  return db.tickets.find((t) => t.ID === clean || t.ObjectID === clean);
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'havi_sap_c4c_mock' }));

app.get('/_admin/faults', (req, res) => res.json(faults));
app.post('/_admin/faults', (req, res) => {
  const b = req.body || {};
  faults.create_fails = Boolean(b.create_fails);
  faults.update_fails = Boolean(b.update_fails);
  faults.query_fails = Boolean(b.query_fails);
  faults.latency_ms = Number(b.latency_ms || 0);
  res.json(faults);
});

// ============================================================
// 1. REAL-TIME SSE STREAM
// ============================================================
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, timestamp: new Date().toISOString() })}\n\n`);
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

// ============================================================
// 2. SAP C4C ODATA V1 COMPATIBLE ENDPOINTS (for AI Calling Agent)
// ============================================================
app.get('/sap/c4c/odata/v1/c4codataapi/\\$metadata', (req, res) => {
  res.setHeader('Content-Type', 'application/xml');
  const propsXml = ATTRIBUTE_DICTIONARY.filter((a) => !a.type.startsWith('Collection'))
    .map((a) => `        <Property Name="${a.odataField}" Type="${a.type.split(' ')[0]}" />`)
    .join('\n');
  res.send(`<?xml version="1.0" encoding="utf-8"?>
<edmx:Edmx Version="1.0" xmlns:edmx="http://schemas.microsoft.com/ado/2007/06/edmx">
  <edmx:DataServices m:DataServiceVersion="2.0" xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata">
    <Schema Namespace="c4codata" xmlns="http://schemas.microsoft.com/ado/2008/09/edm">
      <EntityType Name="ServiceRequest">
        <Key><PropertyRef Name="ObjectID" /></Key>
${propsXml}
        <NavigationProperty Name="ServiceRequestTextCollection" Relationship="c4codata.SR_Texts" FromRole="SR" ToRole="Text" />
        <NavigationProperty Name="ServiceRequestParty" Relationship="c4codata.SR_Parties" FromRole="SR" ToRole="Party" />
        <NavigationProperty Name="ServiceRequestItem" Relationship="c4codata.SR_Items" FromRole="SR" ToRole="Item" />
      </EntityType>
      <EntityContainer Name="c4codataapi" m:IsDefaultEntityContainer="true">
        <EntitySet Name="ServiceRequestCollection" EntityType="c4codata.ServiceRequest" />
        <EntitySet Name="AccountCollection" EntityType="c4codata.Account" />
        <EntitySet Name="ContactCollection" EntityType="c4codata.Contact" />
      </EntityContainer>
    </Schema>
  </edmx:DataServices>
</edmx:Edmx>`);
});

// Query ServiceRequestCollection
app.get('/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection', async (req, res) => {
  if (faults.latency_ms > 0) await sleep(faults.latency_ms);
  if (faults.query_fails) {
    return res.status(503).json({ error: { code: '503', message: { lang: 'en', value: 'Simulated C4C query failure' } } });
  }
  let results = [...db.tickets];
  const filter = req.query.$filter;
  const search = req.query.$search;

  if (filter) {
    // Support basic OData filter expressions like "ID eq 'SR-100481'" or "Z_StoreNumber eq 'MCD-NY-0412'"
    const eqMatches = [...String(filter).matchAll(/(\w+)\s+eq\s+'([^']+)'/gi)];
    for (const [, field, val] of eqMatches) {
      results = results.filter((t) => String(t[field] ?? '').toLowerCase() === val.toLowerCase());
    }
    const subMatches = [...String(filter).matchAll(/substringof\('([^']+)'\s*,\s*(\w+)\)/gi)];
    for (const [, val, field] of subMatches) {
      results = results.filter((t) => String(t[field] ?? '').toLowerCase().includes(val.toLowerCase()));
    }
  }

  if (search) {
    const q = String(search).replace(/^["']|["']$/g, '').toLowerCase();
    results = results.filter((t) => JSON.stringify(t).toLowerCase().includes(q));
  }

  const skip = parseInt(req.query.$skip || '0', 10);
  const top = parseInt(req.query.$top || '100', 10);
  const paged = results.slice(skip, skip + top);

  addApiLog('GET', req.originalUrl, 200, req.headers['x-caller-agent'] || 'OData-Client', `Queried ${paged.length} ServiceRequest(s)`);
  res.json({ d: { results: paged, __count: String(results.length) } });
});

// Read single ServiceRequestCollection(':id')
app.get("/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection\\(:id\\)", (req, res) => {
  const ticket = findTicket(req.params.id);
  if (!ticket) {
    addApiLog('GET', req.originalUrl, 404, req.headers['x-caller-agent'] || 'OData-Client', `Ticket ${req.params.id} not found`);
    return res.status(404).json({ error: { code: '404', message: { lang: 'en', value: `Resource not found for ID ${req.params.id}` } } });
  }
  addApiLog('GET', req.originalUrl, 200, req.headers['x-caller-agent'] || 'OData-Client', `Read ${ticket.ID}`);
  res.json({ d: { results: ticket } });
});

// Create ServiceRequestCollection
app.post('/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection', async (req, res) => {
  if (faults.latency_ms > 0) await sleep(faults.latency_ms);
  if (faults.create_fails) {
    return res.status(503).json({ error: { code: '503', message: { lang: 'en', value: 'Simulated C4C create failure' } } });
  }
  const body = req.body || {};
  const idempotencyKey = req.headers['idempotency-key'];
  if (idempotencyKey) {
    const existing = db.tickets.find((t) => t.Z_IdempotencyKey === idempotencyKey);
    if (existing) {
      addApiLog('POST', req.originalUrl, 200, req.headers['x-caller-agent'] || 'HAVI-Voice-AI', `Idempotent replay ${existing.ID} (${idempotencyKey})`);
      return res.status(200).json({ d: { results: existing } });
    }
  }
  if (!body.Name) {
    return res.status(400).json({ error: { code: '400', message: { lang: 'en', value: 'Property "Name" (Subject) is mandatory.' } } });
  }

  const newNum = db.nextTicketNum++;
  const newID = `SR-${newNum}`;
  const objectId = uuidv4().replace(/-/g, '').toUpperCase().slice(0, 20);
  const enriched = enrichTicketPayload({
    ...body,
    Z_IdempotencyKey: idempotencyKey || body.Z_IdempotencyKey || null,
    ObjectID: objectId,
    ID: newID,
    DataOriginTypeCode: body.DataOriginTypeCode || 'ZAI',
    ServiceRequestUserLifeCycleStatusCode: body.ServiceRequestUserLifeCycleStatusCode || 'Z1',
  });

  // Normalize child collections
  const texts = Array.isArray(body.ServiceRequestTextCollection)
    ? body.ServiceRequestTextCollection.map((tx) => ({
        ID: uuidv4(),
        TypeCode: tx.TypeCode || '10004',
        TypeName: tx.TypeName || (tx.TypeCode === '10011' ? 'Internal Memo' : 'Customer Interaction'),
        AuthorName: tx.AuthorName || enriched.ProcessorPartyName || 'HAVI AI Voice Agent (L1)',
        Channel: tx.Channel || 'OData API / AI Voice',
        CreatedOn: new Date().toISOString(),
        Text: tx.FormattedText || tx.Text || '',
        Transcript: tx.Transcript || undefined,
      }))
    : [];

  if (texts.length === 0 && body.Description) {
    texts.push({
      ID: uuidv4(),
      TypeCode: '10004',
      TypeName: 'Customer Interaction',
      AuthorName: enriched.ProcessorPartyName,
      Channel: 'OData API',
      CreatedOn: new Date().toISOString(),
      Text: body.Description,
    });
  }

  const parties = Array.isArray(body.ServiceRequestParty) && body.ServiceRequestParty.length > 0
    ? body.ServiceRequestParty
    : [
        { RoleCode: '1001', RoleName: 'Account (Restaurant Chain)', PartyID: enriched.BuyerPartyID, PartyName: enriched.BuyerPartyName, Phone: '', Email: '', IsPrimary: true },
        ...(enriched.Z_StoreNumber ? [{ RoleCode: 'Z10', RoleName: 'Ship-To Store Location', PartyID: enriched.Z_StoreNumber, PartyName: enriched.Z_StoreNumber, Phone: enriched.Z_CallerANI || '', Email: '', IsPrimary: true }] : []),
        ...(enriched.BuyerMainContactPartyName ? [{ RoleCode: '39', RoleName: 'Contact Person (Caller)', PartyID: enriched.BuyerMainContactPartyID || 'CNT-EXT', PartyName: enriched.BuyerMainContactPartyName, Phone: enriched.Z_CallerANI || '', Email: '', IsPrimary: true }] : []),
        { RoleCode: '40', RoleName: 'Employee Responsible', PartyID: enriched.ProcessorPartyID, PartyName: enriched.ProcessorPartyName, Phone: '', Email: '', IsPrimary: true },
        { RoleCode: '57', RoleName: 'Service Support Team', PartyID: enriched.ServiceSupportTeamPartyID, PartyName: enriched.ServiceSupportTeamPartyName, Phone: '', Email: '', IsPrimary: true },
      ];

  const newTicket = {
    ...enriched,
    ServiceRequestTextCollection: texts,
    ServiceRequestParty: parties,
    ServiceRequestItem: Array.isArray(body.ServiceRequestItem) ? body.ServiceRequestItem : [],
    BusinessTransactionDocumentReference: Array.isArray(body.BusinessTransactionDocumentReference)
      ? body.BusinessTransactionDocumentReference
      : enriched.Z_RelatedOrderID
        ? [{ DocType: 'HAVI Sales Order', DocID: enriched.Z_RelatedOrderID, Status: 'Linked via API', CreatedOn: new Date().toISOString(), Relationship: 'Predecessor' }]
        : [],
    ServiceRequestAttachmentFolder: Array.isArray(body.ServiceRequestAttachmentFolder) ? body.ServiceRequestAttachmentFolder : [],
    ChangeHistory: [
      {
        ChangedOn: new Date().toISOString(),
        ChangedBy: req.headers['x-caller-agent'] || enriched.ProcessorPartyName || 'AI Voice Agent',
        Origin: 'OData API',
        Field: 'ServiceRequest',
        OldValue: '-',
        NewValue: `Created ${newID} (${enriched.Z_ScopeClassification})`,
      },
    ],
  };

  db.tickets.unshift(newTicket);
  saveDb();
  addApiLog('POST', req.originalUrl, 201, req.headers['x-caller-agent'] || 'HAVI-Voice-AI', `Created ${newID}: ${newTicket.Name}`);
  broadcastEvent('ticket_created', newTicket);

  res.status(201).json({ d: { results: newTicket } });
});

// Update ServiceRequestCollection(':id')
async function handlePatchTicket(req, res) {
  if (faults.latency_ms > 0) await sleep(faults.latency_ms);
  if (faults.update_fails) {
    return res.status(503).json({ error: { code: '503', message: { lang: 'en', value: 'Simulated C4C update failure' } } });
  }
  const existing = findTicket(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: { code: '404', message: { lang: 'en', value: `Ticket ${req.params.id} not found` } } });
  }
  const updates = req.body || {};
  const actor = req.headers['x-caller-agent'] || updates._Actor || 'SAP C4C User / API';
  if (actor === 'AI_AGENT' && ['4', '5'].includes(String(updates.ServiceRequestLifeCycleStatusCode))) {
    return res.status(403).json({ error: { code: '403', message: { lang: 'en', value: 'AI_AGENT is forbidden from closing SRs (P6 / REQ-SR-07).' } } });
  }

  // Compute field-level audit trail
  const trackedFields = [
    'Name',
    'ServicePriorityCode',
    'ServiceRequestUserLifeCycleStatusCode',
    'ServiceRequestLifeCycleStatusCode',
    'EscalationStatusCode',
    'ServiceSupportTeamPartyID',
    'ProcessorPartyID',
    'Z_ScopeClassification',
    'ServiceIssueCategoryID',
    'IncidentServiceIssueCategoryID',
    'Z_CreditMemoNumber',
    'Z_FinancialImpactAmount',
    'Z_ColdChainExcursionFlag',
    'Z_AIResolutionStatus',
  ];

  const changes = [];
  for (const field of trackedFields) {
    if (updates[field] !== undefined && String(updates[field]) !== String(existing[field] ?? '')) {
      changes.push({
        ChangedOn: new Date().toISOString(),
        ChangedBy: actor,
        Origin: req.originalUrl.startsWith('/sap') ? 'OData API' : 'C4C UI',
        Field: field,
        OldValue: String(existing[field] ?? '-'),
        NewValue: String(updates[field]),
      });
    }
  }

  const { _Actor, NewInteractionText, ...cleanUpdates } = updates;
  const updated = enrichTicketPayload(cleanUpdates, existing);

  if (NewInteractionText) {
    updated.ServiceRequestTextCollection = [
      {
        ID: uuidv4(),
        TypeCode: '10004',
        TypeName: 'Call / Interaction Update',
        AuthorName: actor,
        Channel: req.originalUrl.startsWith('/sap') ? 'OData API' : 'C4C UI',
        CreatedOn: new Date().toISOString(),
        Text: NewInteractionText,
      },
      ...(updated.ServiceRequestTextCollection || []),
    ];
  }

  updated.ChangeHistory = [...changes, ...(existing.ChangeHistory || [])];

  const idx = db.tickets.findIndex((t) => t.ID === existing.ID);
  db.tickets[idx] = updated;
  saveDb();

  addApiLog('PATCH', req.originalUrl, 200, actor, `Updated ${updated.ID} (${changes.length} field change(s))`);
  broadcastEvent('ticket_updated', updated);
  res.json({ d: { results: updated } });
}

app.patch("/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection\\(:id\\)", handlePatchTicket);
app.put("/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection\\(:id\\)", handlePatchTicket);

// Append Interaction Text via OData sub-collection
app.post("/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection\\(:id\\)/ServiceRequestTextCollection", (req, res) => {
  const existing = findTicket(req.params.id);
  if (!existing) return res.status(404).json({ error: { message: 'Ticket not found' } });

  const body = req.body || {};
  const entry = {
    ID: uuidv4(),
    TypeCode: body.TypeCode || '10004',
    TypeName: body.TypeName || (body.TypeCode === '10011' ? 'Internal Memo' : 'Customer Call Interaction'),
    AuthorName: body.AuthorName || req.headers['x-caller-agent'] || 'HAVI AI Voice Agent (L1)',
    Channel: body.Channel || 'AI Voice Call',
    CreatedOn: new Date().toISOString(),
    Text: body.FormattedText || body.Text || '',
    Transcript: body.Transcript || undefined,
  };

  existing.ServiceRequestTextCollection = [entry, ...(existing.ServiceRequestTextCollection || [])];
  existing.LastChangeDateTime = new Date().toISOString();
  existing.ChangeHistory = [
    {
      ChangedOn: new Date().toISOString(),
      ChangedBy: entry.AuthorName,
      Origin: 'OData API',
      Field: 'ServiceRequestTextCollection',
      OldValue: '-',
      NewValue: `Added ${entry.TypeName}`,
    },
    ...(existing.ChangeHistory || []),
  ];
  saveDb();
  addApiLog('POST', req.originalUrl, 201, entry.AuthorName, `Appended interaction to ${existing.ID}`);
  broadcastEvent('ticket_updated', existing);
  res.status(201).json({ d: { results: entry } });
});

app.get('/sap/c4c/odata/v1/c4codataapi/AccountCollection', (req, res) => {
  res.json({ d: { results: db.accounts } });
});

app.get('/sap/c4c/odata/v1/c4codataapi/ContactCollection', (req, res) => {
  const contacts = db.accounts.flatMap((a) =>
    a.Stores.map((s) => ({
      ContactID: s.PrimaryContactID,
      Name: s.PrimaryContactName,
      Role: s.PrimaryContactRole,
      Phone: s.PrimaryContactPhone,
      Email: s.PrimaryContactEmail,
      AccountID: a.AccountID,
      AccountName: a.Name,
      Brand: a.Brand,
      StoreID: s.StoreID,
      StoreName: s.StoreName,
    }))
  );
  res.json({ d: { results: contacts } });
});

// ============================================================
// 3. REST API FOR SAP C4C MOCK UI & CTI CALL SIMULATOR
// ============================================================
app.get('/api/bootstrap', (req, res) => {
  res.json({
    tickets: db.tickets,
    accounts: db.accounts,
    orders: db.orders,
    routingRules: db.routingRules,
    apiLogs: db.apiLogs,
    catalogs: {
      lifeCycleStatuses: LIFE_CYCLE_STATUS_CODES,
      userStatuses: USER_LIFE_CYCLE_STATUS_CODES,
      priorities: PRIORITY_CODES,
      processingTypes: PROCESSING_TYPE_CODES,
      classifications: CLASSIFICATION_CODES,
      dataOrigins: DATA_ORIGIN_CODES,
      escalationStatuses: ESCALATION_STATUS_CODES,
      sentiments: SENTIMENT_CODES,
      temperatureZones: TEMPERATURE_ZONES,
      serviceCategories: SERVICE_CATEGORIES,
      objectCategories: OBJECT_CATEGORIES,
      causeCategories: CAUSE_CATEGORIES,
      activityCategories: ACTIVITY_CATEGORIES,
      expertTeams: EXPERT_TEAMS,
      attributeDictionary: ATTRIBUTE_DICTIONARY,
    },
  });
});

app.get('/api/tickets', (req, res) => res.json(db.tickets));
app.post('/api/tickets', (req, res) => {
  req.headers['x-caller-agent'] = req.body._Actor || 'SAP C4C UI Agent';
  const origUrl = req.originalUrl;
  req.originalUrl = '/api/tickets';
  const newNum = db.nextTicketNum++;
  const newID = `SR-${newNum}`;
  const enriched = enrichTicketPayload({
    ...req.body,
    ObjectID: uuidv4().replace(/-/g, '').toUpperCase().slice(0, 20),
    ID: newID,
  });
  const newTicket = {
    ...enriched,
    ServiceRequestTextCollection: req.body.Description
      ? [
          {
            ID: uuidv4(),
            TypeCode: '10004',
            TypeName: 'Initial Description',
            AuthorName: req.body._Actor || 'Service Agent (UI)',
            Channel: enriched.DataOriginTypeCodeText,
            CreatedOn: new Date().toISOString(),
            Text: req.body.Description,
          },
        ]
      : [],
    ServiceRequestParty: [
      { RoleCode: '1001', RoleName: 'Account (Restaurant Chain)', PartyID: enriched.BuyerPartyID, PartyName: enriched.BuyerPartyName, Phone: '', Email: '', IsPrimary: true },
      ...(enriched.Z_StoreNumber ? [{ RoleCode: 'Z10', RoleName: 'Ship-To Store Location', PartyID: enriched.Z_StoreNumber, PartyName: enriched.Z_StoreNumber, Phone: enriched.Z_CallerANI || '', Email: '', IsPrimary: true }] : []),
      { RoleCode: '40', RoleName: 'Employee Responsible', PartyID: enriched.ProcessorPartyID, PartyName: enriched.ProcessorPartyName, Phone: '', Email: '', IsPrimary: true },
      { RoleCode: '57', RoleName: 'Service Support Team', PartyID: enriched.ServiceSupportTeamPartyID, PartyName: enriched.ServiceSupportTeamPartyName, Phone: '', Email: '', IsPrimary: true },
    ],
    ServiceRequestItem: req.body.ServiceRequestItem || [],
    BusinessTransactionDocumentReference: enriched.Z_RelatedOrderID
      ? [{ DocType: 'HAVI Sales Order', DocID: enriched.Z_RelatedOrderID, Status: 'Linked', CreatedOn: new Date().toISOString(), Relationship: 'Predecessor' }]
      : [],
    ServiceRequestAttachmentFolder: [],
    ChangeHistory: [
      { ChangedOn: new Date().toISOString(), ChangedBy: req.body._Actor || 'Service Agent (UI)', Origin: 'C4C UI', Field: 'ServiceRequest', OldValue: '-', NewValue: `Created ${newID}` },
    ],
  };
  db.tickets.unshift(newTicket);
  saveDb();
  addApiLog('POST', origUrl, 201, req.body._Actor || 'C4C UI', `Created ${newID}`);
  broadcastEvent('ticket_created', newTicket);
  res.status(201).json(newTicket);
});

app.patch('/api/tickets/:id', handlePatchTicket);

app.post('/api/tickets/:id/interactions', (req, res) => {
  const existing = findTicket(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Ticket not found' });
  const entry = {
    ID: uuidv4(),
    TypeCode: req.body.TypeCode || '10004',
    TypeName: req.body.TypeName || 'Phone Call / Interaction',
    AuthorName: req.body.AuthorName || 'Service Agent (UI)',
    Channel: req.body.Channel || 'Phone / UI',
    CreatedOn: new Date().toISOString(),
    Text: req.body.Text || '',
    Transcript: req.body.Transcript || undefined,
  };
  existing.ServiceRequestTextCollection = [entry, ...(existing.ServiceRequestTextCollection || [])];
  existing.LastChangeDateTime = new Date().toISOString();
  existing.ChangeHistory = [
    { ChangedOn: new Date().toISOString(), ChangedBy: entry.AuthorName, Origin: 'C4C UI', Field: 'Interaction', OldValue: '-', NewValue: `Added ${entry.TypeName}` },
    ...(existing.ChangeHistory || []),
  ];
  saveDb();
  broadcastEvent('ticket_updated', existing);
  res.status(201).json(existing);
});

app.post('/api/tickets/:id/parties', (req, res) => {
  const existing = findTicket(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Ticket not found' });
  const party = {
    RoleCode: req.body.RoleCode || 'Z99',
    RoleName: req.body.RoleName || 'Additional Stakeholder',
    PartyID: req.body.PartyID || `PTY-${Date.now().toString().slice(-4)}`,
    PartyName: req.body.PartyName || 'Unnamed Party',
    Phone: req.body.Phone || '',
    Email: req.body.Email || '',
    IsPrimary: Boolean(req.body.IsPrimary),
  };
  existing.ServiceRequestParty = [...(existing.ServiceRequestParty || []), party];
  existing.LastChangeDateTime = new Date().toISOString();
  saveDb();
  broadcastEvent('ticket_updated', existing);
  res.status(201).json(existing);
});

app.post('/api/tickets/:id/followups', (req, res) => {
  const existing = findTicket(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Ticket not found' });
  const doc = {
    DocType: req.body.DocType || 'Follow-Up Task',
    DocID: req.body.DocID || `DOC-${Math.floor(100000 + Math.random() * 899999)}`,
    Status: req.body.Status || 'Initiated',
    CreatedOn: new Date().toISOString(),
    Relationship: 'Follow-Up',
  };
  existing.BusinessTransactionDocumentReference = [...(existing.BusinessTransactionDocumentReference || []), doc];
  if (doc.DocType.includes('Credit Memo')) {
    existing.Z_CreditMemoRequired = true;
    existing.Z_CreditMemoNumber = doc.DocID;
  }
  existing.ChangeHistory = [
    { ChangedOn: new Date().toISOString(), ChangedBy: 'Service Agent (UI)', Origin: 'C4C UI', Field: 'FollowUpDoc', OldValue: '-', NewValue: `Created ${doc.DocType} ${doc.DocID}` },
    ...(existing.ChangeHistory || []),
  ];
  saveDb();
  broadcastEvent('ticket_updated', existing);
  res.status(201).json(existing);
});

app.post('/api/tickets/:id/attachments', (req, res) => {
  const existing = findTicket(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Ticket not found' });
  const att = {
    ID: `ATT-${Date.now().toString().slice(-4)}`,
    Name: req.body.Name || 'document.pdf',
    Category: req.body.Category || 'General Attachment',
    Size: req.body.Size || '125 KB',
    UploadedBy: req.body.UploadedBy || 'Service Agent (UI)',
    UploadedOn: new Date().toISOString(),
  };
  existing.ServiceRequestAttachmentFolder = [att, ...(existing.ServiceRequestAttachmentFolder || [])];
  saveDb();
  broadcastEvent('ticket_updated', existing);
  res.status(201).json(existing);
});

// CTI Call & AI Agent Simulator Endpoint
app.post('/api/cti/simulate-call', (req, res) => {
  const { scenarioKey, existingTicketId } = req.body || {};

  // Scenario presets or update-existing call
  if (existingTicketId) {
    const existing = findTicket(existingTicketId);
    if (!existing) return res.status(404).json({ error: 'Ticket not found' });
    const followUpEntry = {
      ID: uuidv4(),
      TypeCode: '10004',
      TypeName: 'AI Voice Follow-Up Call',
      AuthorName: 'HAVI AI Voice Agent (L1)',
      Channel: 'AI Voice Call (Inbound Follow-Up)',
      CreatedOn: new Date().toISOString(),
      Text: `Store called back for status update on ${existing.ID}. AI Voice Agent read latest status (${existing.ServiceRequestUserLifeCycleStatusCodeText}), confirmed assigned team (${existing.ServiceSupportTeamPartyName}), and logged follow-up touchpoint.`,
      Transcript: [
        { speaker: 'AI Agent', time: '00:02', text: `Welcome back to HAVI Support, ${existing.BuyerMainContactPartyName}. I see your open Service Request ${existing.ID} regarding "${existing.Name}".` },
        { speaker: 'Caller', time: '00:11', text: 'Hi, just checking if there is any update on that ticket.' },
        { speaker: 'AI Agent', time: '00:17', text: `Your ticket is currently "${existing.ServiceRequestUserLifeCycleStatusCodeText}" with ${existing.ServiceSupportTeamPartyName}. I have logged this follow-up call and bumped notification priority.` },
      ],
    };
    existing.ServiceRequestTextCollection = [followUpEntry, ...(existing.ServiceRequestTextCollection || [])];
    existing.LastChangeDateTime = new Date().toISOString();
    existing.ChangeHistory = [
      { ChangedOn: new Date().toISOString(), ChangedBy: 'HAVI-VA-01 (AI Agent)', Origin: 'CTI / Voice AI', Field: 'Interaction', OldValue: '-', NewValue: 'Logged Inbound Follow-Up Call' },
      ...(existing.ChangeHistory || []),
    ];
    saveDb();
    addApiLog('POST', '/api/cti/simulate-call', 200, 'HAVI-Voice-AI', `Updated existing ${existing.ID} with follow-up call`);
    broadcastEvent('ticket_updated', existing);
    return res.json({ action: 'UPDATED_EXISTING', ticket: existing });
  }

  const presets = {
    eta_l1: {
      Name: 'Delivery ETA check for KFC #0305 tomorrow morning truck RT-SE-03',
      ProcessingTypeCode: 'ZDEL',
      ServiceRequestClassificationCode: '1',
      ServicePriorityCode: '3',
      ServiceRequestUserLifeCycleStatusCode: 'Z2',
      BuyerPartyID: 'ACC-KFC-SO',
      Z_StoreNumber: 'KFC-GA-0305',
      BuyerMainContactPartyID: 'CNT-1004',
      BuyerMainContactPartyName: 'Tanya Brooks',
      Z_CallerANI: '+1-404-555-0166',
      ServiceIssueCategoryID: 'DEL_LOG',
      IncidentServiceIssueCategoryID: 'ETA_CHECK',
      ObjectServiceIssueCategoryID: 'CHILLED_DAIRY',
      CauseServiceIssueCategoryID: 'STANDARD_INQ',
      ActivityServiceIssueCategoryID: 'AI_INFO_RESOLVED',
      Z_RelatedOrderID: 'ORD-885199',
      Z_DeliveryNumber: 'DEL-449402',
      Z_ShipmentRouteID: 'RT-SE-03',
      Z_TemperatureZone: 'Multi-Temp (Combined)',
      Z_DetectedIntent: 'check_delivery_eta',
      Z_AIConfidenceScore: 99,
      Z_AIResolutionStatus: 'Auto-Resolved',
      Z_CustomerSentiment: 'POSITIVE',
      Z_CallDurationSec: 78,
      Z_NextBestAction: 'None — AI provided live route ETA (05:15 EST) and SMS tracking link.',
      Z_RoutingReason: 'Within L1 CS Scope: Live GPS ETA check resolved completely by AI Voice Agent without human transfer.',
      Transcript: [
        { speaker: 'AI Agent', time: '00:02', text: 'Thank you for calling HAVI Support. Hello Tanya from KFC #0305 Peachtree. How can I assist you?' },
        { speaker: 'Caller (Tanya)', time: '00:08', text: 'Hi, just confirming our delivery window for order ORD-885199 tomorrow morning.' },
        { speaker: 'AI Agent', time: '00:14', text: 'Your order ORD-885199 is confirmed on Route RT-SE-03 out of Atlanta DC. Current scheduled arrival is 05:15 AM EST. Would you like me to text you the live tracking link?' },
        { speaker: 'Caller (Tanya)', time: '00:26', text: 'Yes please, that’s all I needed!' },
      ],
    },
    cold_chain_crit: {
      Name: 'URGENT: Thawed frozen burger patties (-4.2°C) detected on arrival at BK #0884',
      ProcessingTypeCode: 'ZDEL',
      ServiceRequestClassificationCode: '2',
      ServicePriorityCode: '1',
      ServiceRequestUserLifeCycleStatusCode: 'Z3',
      EscalationStatusCode: '3',
      BuyerPartyID: 'ACC-BK-MID',
      Z_StoreNumber: 'BK-IL-0884',
      BuyerMainContactPartyID: 'CNT-1003',
      BuyerMainContactPartyName: 'Derek Washington',
      Z_CallerANI: '+1-312-555-0194',
      ServiceIssueCategoryID: 'COLD_CHN',
      IncidentServiceIssueCategoryID: 'THAWED_PROD',
      ObjectServiceIssueCategoryID: 'FROZEN_BEEF',
      CauseServiceIssueCategoryID: 'REEFER_FAIL',
      ActivityServiceIssueCategoryID: 'QA_HOLD_QUARANTINE',
      Z_RelatedOrderID: 'ORD-885104',
      Z_DeliveryNumber: 'DEL-449315',
      Z_ShipmentRouteID: 'RT-MW-22',
      Z_TemperatureZone: 'Frozen (-18°C)',
      Z_ColdChainExcursionFlag: true,
      Z_RecordedTempC: -4.2,
      Z_FinancialImpactAmount: 1870.00,
      Z_CreditMemoRequired: true,
      Z_DetectedIntent: 'report_thawed_frozen_goods',
      Z_AIConfidenceScore: 96,
      Z_AIResolutionStatus: 'Routed to Expert',
      Z_CustomerSentiment: 'CRITICAL',
      Z_CallDurationSec: 195,
      Z_NextBestAction: 'Immediate Cold Chain QA quarantine & hotshot replacement from Chicago DC.',
      Z_RoutingReason: 'OUT OF L1 SCOPE: Frozen patties arrived at -4.2°C (threshold -15°C). Auto-routed to Cold Chain & Food Safety QA Team.',
      Transcript: [
        { speaker: 'AI Agent', time: '00:02', text: 'HAVI Customer Service. Hi Derek at Burger King #0884. Are you calling about truck RT-MW-22?' },
        { speaker: 'Caller (Derek)', time: '00:09', text: 'Yeah, the truck finally got here, but the Whopper patties feel soft. My probe says -4.2 Celsius!' },
        { speaker: 'AI Agent', time: '00:18', text: 'Thank you for catching that. -4.2°C exceeds our -15°C frozen safety limit. Please quarantine those 22 cases. I am creating an Immediate Priority Cold Chain incident and routing you straight to our Food Safety QA & Chicago Dispatch team.' },
      ],
    },
    claim_high_fin: {
      Name: 'Invoice surcharge & contract pricing dispute ($640 variance) on MCD-NY-0412',
      ProcessingTypeCode: 'ZINV',
      ServiceRequestClassificationCode: '4',
      ServicePriorityCode: '2',
      ServiceRequestUserLifeCycleStatusCode: 'Z5',
      BuyerPartyID: 'ACC-MCD-NE',
      Z_StoreNumber: 'MCD-NY-0412',
      BuyerMainContactPartyID: 'CNT-1001',
      BuyerMainContactPartyName: 'Carlos Rivera',
      Z_CallerANI: '+1-212-555-0182',
      ServiceIssueCategoryID: 'FIN_INV',
      IncidentServiceIssueCategoryID: 'PRICE_DISPUTE',
      ObjectServiceIssueCategoryID: 'INVOICE_DOC',
      CauseServiceIssueCategoryID: 'STANDARD_INQ',
      ActivityServiceIssueCategoryID: 'ROUTED_EXPERT',
      Z_RelatedOrderID: 'ORD-884920',
      Z_DeliveryNumber: 'DEL-449102',
      Z_TemperatureZone: 'N/A (Non-Product / Portal)',
      Z_FinancialImpactAmount: 640.00,
      Z_CreditMemoRequired: true,
      Z_DetectedIntent: 'dispute_invoice_pricing',
      Z_AIConfidenceScore: 93,
      Z_AIResolutionStatus: 'Routed to Expert',
      Z_CustomerSentiment: 'FRUSTRATED',
      Z_CallDurationSec: 158,
      Z_NextBestAction: 'Finance Claims Analyst to audit QSR Q4 contract pricing table vs invoice.',
      Z_RoutingReason: 'OUT OF L1 SCOPE: Disputed amount $640.00 exceeds $250 L1 authority and involves contract surcharge terms. Routed to Finance & Claims Team.',
      Transcript: [
        { speaker: 'AI Agent', time: '00:02', text: 'Welcome to HAVI Support, Carlos. How can I help Store #0412?' },
        { speaker: 'Caller (Carlos)', time: '00:08', text: 'Our latest weekly invoice has a $640 emergency fuel surcharge we are exempt from under our Northeast Platinum contract.' },
        { speaker: 'AI Agent', time: '00:18', text: 'I see the $640 line item on the invoice. Since contract pricing disputes over $250 require Finance team verification, I have logged Service Request and routed it to Hannah Brooks in Finance & Claims with your contract reference.' },
      ],
    },
  };

  const chosen = presets[scenarioKey] || presets.eta_l1;
  const newNum = db.nextTicketNum++;
  const newID = `SR-${newNum}`;
  const enriched = enrichTicketPayload({
    ...chosen,
    ObjectID: uuidv4().replace(/-/g, '').toUpperCase().slice(0, 20),
    ID: newID,
    DataOriginTypeCode: 'ZAI',
    ExternalReferenceID: `CALL-SIM-${newNum}`,
    Z_AICallSessionID: `VAI-SIM-${newNum}`,
  });

  const newTicket = {
    ...enriched,
    ServiceRequestTextCollection: [
      {
        ID: uuidv4(),
        TypeCode: '10004',
        TypeName: 'AI Voice Call Summary & Transcript',
        AuthorName: 'HAVI AI Voice Agent (L1)',
        Channel: 'AI Voice Call (CTI Screen-Pop)',
        CreatedOn: new Date().toISOString(),
        Text: enriched.Z_RoutingReason,
        Transcript: chosen.Transcript,
      },
    ],
    ServiceRequestParty: [
      { RoleCode: '1001', RoleName: 'Account (Restaurant Chain)', PartyID: enriched.BuyerPartyID, PartyName: enriched.BuyerPartyName, Phone: '', Email: '', IsPrimary: true },
      { RoleCode: 'Z10', RoleName: 'Ship-To Store Location', PartyID: enriched.Z_StoreNumber, PartyName: enriched.Z_StoreNumber, Phone: enriched.Z_CallerANI, Email: '', IsPrimary: true },
      { RoleCode: '39', RoleName: 'Contact Person (Caller)', PartyID: enriched.BuyerMainContactPartyID, PartyName: enriched.BuyerMainContactPartyName, Phone: enriched.Z_CallerANI, Email: '', IsPrimary: true },
      { RoleCode: '40', RoleName: 'Employee Responsible', PartyID: enriched.ProcessorPartyID, PartyName: enriched.ProcessorPartyName, Phone: '', Email: '', IsPrimary: true },
      { RoleCode: '57', RoleName: 'Service Support Team', PartyID: enriched.ServiceSupportTeamPartyID, PartyName: enriched.ServiceSupportTeamPartyName, Phone: '', Email: '', IsPrimary: true },
    ],
    ServiceRequestItem: [],
    BusinessTransactionDocumentReference: enriched.Z_RelatedOrderID
      ? [{ DocType: 'HAVI Sales Order', DocID: enriched.Z_RelatedOrderID, Status: 'Linked via CTI', CreatedOn: new Date().toISOString(), Relationship: 'Predecessor' }]
      : [],
    ServiceRequestAttachmentFolder: [
      { ID: `ATT-${newNum}`, Name: `call_recording_VAI-SIM-${newNum}.wav`, Category: 'Call Audio', Size: '1.2 MB', UploadedBy: 'HAVI-VA-01', UploadedOn: new Date().toISOString() },
    ],
    ChangeHistory: [
      { ChangedOn: new Date().toISOString(), ChangedBy: 'HAVI-VA-01 (AI Agent)', Origin: 'CTI / Voice AI', Field: 'ServiceRequest', OldValue: '-', NewValue: `Created ${newID} via Live Call Simulation` },
    ],
  };

  db.tickets.unshift(newTicket);
  saveDb();
  addApiLog('POST', '/api/cti/simulate-call', 201, 'CTI-Voice-AI', `Simulated call -> Created ${newID} (${newTicket.Z_ScopeClassification})`);
  broadcastEvent('ticket_created', newTicket);
  res.status(201).json({ action: 'CREATED_NEW', ticket: newTicket });
});

app.post('/api/accounts/bulk', (req, res) => {
  const items = Array.isArray(req.body?.accounts) ? req.body.accounts : [];
  let added = 0;
  for (const acc of items) {
    if (!acc?.AccountID) continue;
    if (!db.accounts.some((a) => a.AccountID === acc.AccountID)) {
      db.accounts.push(acc);
      added++;
    }
  }
  saveDb();
  res.status(201).json({ ok: true, added, total_accounts: db.accounts.length });
});

app.post('/api/reset-demo', (req, res) => {
  db = createInitialSeedData();
  saveDb();
  broadcastEvent('demo_reset', { ok: true });
  res.json({ ok: true, message: 'Demo database reset to initial HAVI seed state.' });
});

// Serve HTML Presentation at /presentation
app.get('/presentation', (req, res) => {
  const presPath = path.join(__dirname, '..', 'HAVI_SAP_C4C_Presentation.html');
  if (fs.existsSync(presPath)) {
    return res.sendFile(presPath);
  }
  return res.status(404).send('Presentation not found');
});

// Serve built frontend in production if present
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`[HAVI SAP C4C Mock Server] Running at http://localhost:${PORT}`);
  console.log(`[OData Endpoint] http://localhost:${PORT}/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection`);
});
