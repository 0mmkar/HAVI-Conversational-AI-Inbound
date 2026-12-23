// Official SAP C4C Code Lists + HAVI Supply-Chain Extension Catalogs

export const LIFE_CYCLE_STATUS_CODES = [
  { code: '1', text: 'Open', semantic: 'info' },
  { code: '2', text: 'In Process', semantic: 'warning' },
  { code: '3', text: 'Pending Customer Action', semantic: 'warning' },
  { code: '4', text: 'Completed', semantic: 'positive' },
  { code: '5', text: 'Closed', semantic: 'neutral' },
];

export const USER_LIFE_CYCLE_STATUS_CODES = [
  { code: 'Z1', text: 'New - AI Triaged', lifeCycleCode: '1', semantic: 'info' },
  { code: 'Z2', text: 'AI Resolved (L1 Scope)', lifeCycleCode: '4', semantic: 'positive' },
  { code: 'Z3', text: 'Routed to Expert Team', lifeCycleCode: '2', semantic: 'warning' },
  { code: 'Z4', text: 'Awaiting Dispatch / Carrier', lifeCycleCode: '2', semantic: 'warning' },
  { code: 'Z5', text: 'Pending Credit / QA Approval', lifeCycleCode: '2', semantic: 'warning' },
  { code: 'Z6', text: 'Awaiting Store Confirmation', lifeCycleCode: '3', semantic: 'info' },
  { code: 'Z7', text: 'Resolved - Verified', lifeCycleCode: '4', semantic: 'positive' },
  { code: 'Z8', text: 'Closed - Archived', lifeCycleCode: '5', semantic: 'neutral' },
];

export const PRIORITY_CODES = [
  { code: '1', text: 'Immediate', slaResponseMin: 15, slaResolutionMin: 120, semantic: 'negative' },
  { code: '2', text: 'Urgent', slaResponseMin: 30, slaResolutionMin: 240, semantic: 'warning' },
  { code: '3', text: 'Normal', slaResponseMin: 120, slaResolutionMin: 1440, semantic: 'info' },
  { code: '7', text: 'Low', slaResponseMin: 240, slaResolutionMin: 2880, semantic: 'neutral' },
];

export const PROCESSING_TYPE_CODES = [
  { code: 'SRRQ', text: 'Service Request (Standard)' },
  { code: 'ZORD', text: 'HAVI Order Placement / Modification' },
  { code: 'ZDEL', text: 'HAVI Delivery & Cold Chain Incident' },
  { code: 'ZCLM', text: 'HAVI Quality / Shortage / Damage Claim' },
  { code: 'ZINV', text: 'HAVI Billing / Invoice & Credit Inquiry' },
  { code: 'ZREC', text: 'HAVI Oil / Packaging Recycling Pickup' },
];

export const CLASSIFICATION_CODES = [
  { code: '1', text: 'Question / Inquiry' },
  { code: '2', text: 'Problem / Incident' },
  { code: '3', text: 'Service Request' },
  { code: '4', text: 'Complaint / Claim' },
];

export const DATA_ORIGIN_CODES = [
  { code: 'ZAI', text: 'AI Voice Calling Agent (CTI)' },
  { code: '4', text: 'Phone / Live Activity CTI' },
  { code: '1', text: 'Manual UI Entry' },
  { code: '2', text: 'Email Channel' },
  { code: '3', text: 'Restaurant Ordering Portal' },
  { code: '5', text: 'External B2B / EDI Integration' },
];

export const ESCALATION_STATUS_CODES = [
  { code: '1', text: 'Not Escalated', semantic: 'neutral' },
  { code: '2', text: 'Escalated - SLA At Risk', semantic: 'warning' },
  { code: '3', text: 'Escalated - Critical / Management', semantic: 'negative' },
];

export const SENTIMENT_CODES = [
  { code: 'POSITIVE', text: 'Positive / Satisfied', semantic: 'positive' },
  { code: 'NEUTRAL', text: 'Neutral / Businesslike', semantic: 'neutral' },
  { code: 'FRUSTRATED', text: 'Frustrated / Impatient', semantic: 'warning' },
  { code: 'CRITICAL', text: 'Urgent / Store Stockout Risk', semantic: 'negative' },
];

export const TEMPERATURE_ZONES = [
  'Frozen (-18°C)',
  'Chilled (2–4°C)',
  'Ambient (15–25°C)',
  'Multi-Temp (Combined)',
  'N/A (Non-Product / Portal)',
];

// 4-Level SAP C4C Service Catalog Hierarchy tailored for HAVI
export const SERVICE_CATEGORIES = [
  {
    id: 'ORD_MGMT',
    name: 'Order Management & Replenishment',
    defaultScope: 'L1_CS_IN_SCOPE',
    defaultTeam: 'TEAM-L1-CS',
    incidents: [
      { id: 'NEW_ORDER', name: 'New Standard Daily Order Placement', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'ORD_MODIFY', name: 'Order Qty Modification (Pre-Cutoff)', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'ORD_LATE_CUTOFF', name: 'Post-Cutoff Emergency Order / Add-On', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-ORDER-ALLOC' },
      { id: 'ORD_CANCEL', name: 'Order Cancellation Request', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'SKU_ALLOC', name: 'Promotional / Limited-Time SKU Allocation Shortfall', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-ORDER-ALLOC' },
      { id: 'ORD_STATUS', name: 'Order Confirmation & Status Check', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
    ],
  },
  {
    id: 'DEL_LOG',
    name: 'Delivery & Fleet Logistics',
    defaultScope: 'L1_CS_IN_SCOPE',
    defaultTeam: 'TEAM-L1-CS',
    incidents: [
      { id: 'ETA_CHECK', name: 'Delivery ETA / Truck Tracking Inquiry', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'LATE_DELIV', name: 'Late Delivery Beyond Store Window (>60m)', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-LOGISTICS' },
      { id: 'MISSED_DROP', name: 'Missed Key-Drop / Night Delivery', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-LOGISTICS' },
      { id: 'HOTSHOT_REQ', name: 'Emergency Hotshot / Same-Day Rescue Run', scope: 'L3_CRITICAL_ESCALATION', team: 'TEAM-LOGISTICS' },
      { id: 'ACCESS_ISSUE', name: 'Store Dock / Key-Drop Access Update', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
    ],
  },
  {
    id: 'COLD_CHN',
    name: 'Cold Chain & Food Safety QA',
    defaultScope: 'L3_CRITICAL_ESCALATION',
    defaultTeam: 'TEAM-COLD-QA',
    incidents: [
      { id: 'TEMP_EXCUR', name: 'Temperature Excursion on Arrival (Frozen/Chilled)', scope: 'L3_CRITICAL_ESCALATION', team: 'TEAM-COLD-QA' },
      { id: 'THAWED_PROD', name: 'Thawed / Soft Frozen Goods Rejection', scope: 'L3_CRITICAL_ESCALATION', team: 'TEAM-COLD-QA' },
      { id: 'CONTAM_SUSP', name: 'Foreign Object / Contamination / Recall Alert', scope: 'L3_CRITICAL_ESCALATION', team: 'TEAM-SUPPLIER-QA' },
      { id: 'SHELF_LIFE', name: 'Short Shelf-Life / Near-Expiry Delivery', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-COLD-QA' },
    ],
  },
  {
    id: 'QUAL_CLM',
    name: 'Shortages, Damages & Claims',
    defaultScope: 'L1_CS_IN_SCOPE',
    defaultTeam: 'TEAM-L1-CS',
    incidents: [
      { id: 'SHORT_SHIP_LOW', name: 'Minor Short-Shipment (< $250, Auto-Credit Eligible)', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'SHORT_SHIP_HIGH', name: 'Major Short-Shipment / Missing Pallets (>= $250)', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-FIN-CLAIMS' },
      { id: 'DMG_CRATE', name: 'Crushed / Damaged Packaging in Transit', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-FIN-CLAIMS' },
      { id: 'WRONG_ITEM', name: 'Mis-Pick / Wrong SKU Delivered', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'SUPPLIER_DEFECT', name: 'Recurring Supplier Spec / Quality Defect', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-SUPPLIER-QA' },
    ],
  },
  {
    id: 'FIN_INV',
    name: 'Billing, Invoices & Credits',
    defaultScope: 'L1_CS_IN_SCOPE',
    defaultTeam: 'TEAM-L1-CS',
    incidents: [
      { id: 'INV_COPY', name: 'Resend Invoice / POD Document Copy', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'PRICE_DISPUTE', name: 'Contract Price / Surcharge Discrepancy', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-FIN-CLAIMS' },
      { id: 'CREDIT_STATUS', name: 'Credit Memo Status Inquiry', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'TAX_EXEMPT', name: 'Franchise Tax / Billing Entity Change', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-FIN-CLAIMS' },
    ],
  },
  {
    id: 'PORTAL_IT',
    name: 'Ordering Portal, EDI & Master Data',
    defaultScope: 'L1_CS_IN_SCOPE',
    defaultTeam: 'TEAM-L1-CS',
    incidents: [
      { id: 'PWD_RESET', name: 'HAVI Connect Portal Password / Lockout Reset', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'EDI_SYNC_ERR', name: 'POS / EDI Automated Order Sync Failure', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-IT-EDI' },
      { id: 'NEW_STORE_ONBOARD', name: 'New Store Master Data / Delivery Window Setup', scope: 'L2_EXPERT_ROUTED', team: 'TEAM-KEY-ACCOUNT' },
    ],
  },
  {
    id: 'RECYCLE',
    name: 'Sustainability, Oil & Crate Recycling',
    defaultScope: 'L1_CS_IN_SCOPE',
    defaultTeam: 'TEAM-L1-CS',
    incidents: [
      { id: 'OIL_PICKUP', name: 'Used Cooking Oil (UCO) Collection Request', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
      { id: 'CRATE_RETURN', name: 'Reusable Crate / Pallet Return Pickup', scope: 'L1_CS_IN_SCOPE', team: 'TEAM-L1-CS' },
    ],
  },
];

export const OBJECT_CATEGORIES = [
  { id: 'FROZEN_BEEF', name: 'Frozen Protein / Beef & Poultry (-18°C)' },
  { id: 'FROZEN_FRIES', name: 'Frozen Fries & Sides (-18°C)' },
  { id: 'CHILLED_DAIRY', name: 'Chilled Dairy, Cheese & Milk (2–4°C)' },
  { id: 'CHILLED_PRODUCE', name: 'Fresh Produce & Salads (2–4°C)' },
  { id: 'AMBIENT_BUNS', name: 'Bakery, Buns & Dry Mixes' },
  { id: 'AMBIENT_PACK', name: 'Branded Cups, Wrappers & Packaging' },
  { id: 'FRYER_OIL', name: 'Cooking Oil / UCO Tank' },
  { id: 'EDI_PORTAL', name: 'HAVI Connect Portal / POS EDI' },
  { id: 'INVOICE_DOC', name: 'Billing / Invoice / Credit Document' },
];

export const CAUSE_CATEGORIES = [
  { id: 'TRANSIT_DELAY', name: 'Traffic / Weather / Route Delay' },
  { id: 'REEFER_FAIL', name: 'Truck Refrigeration Unit Failure' },
  { id: 'DC_PICK_ERR', name: 'Distribution Center Picking / Loading Error' },
  { id: 'SUPPLIER_SHORT', name: 'Upstream Supplier Production Shortfall' },
  { id: 'SUPPLIER_QC', name: 'Upstream Supplier Quality / Packaging Defect' },
  { id: 'CUST_ORDER_ERR', name: 'Restaurant Store Ordering / Cutoff Error' },
  { id: 'EDI_GLITCH', name: 'EDI / API Integration Timeout' },
  { id: 'STANDARD_INQ', name: 'Routine Operational Request (No Defect)' },
];

export const ACTIVITY_CATEGORIES = [
  { id: 'AI_INFO_RESOLVED', name: 'Resolved by AI Calling Agent (Info / Status Provided)' },
  { id: 'AI_ORDER_LOGGED', name: 'Order Created / Modified by AI Calling Agent' },
  { id: 'AUTO_CREDIT_ISSUED', name: 'Automated Credit Memo Issued (<$250 Threshold)' },
  { id: 'ROUTED_EXPERT', name: 'Routed to Domain Expert Team with Full Context' },
  { id: 'HOTSHOT_DISPATCH', name: 'Emergency Hotshot Truck Dispatched' },
  { id: 'QA_HOLD_QUARANTINE', name: 'Lot Quarantined & Food Safety QA Alert Sent' },
  { id: 'PORTAL_UNLOCKED', name: 'Portal Access Restored / Password Reset Sent' },
];

// HAVI Expert Teams & Scope Definitions
export const EXPERT_TEAMS = [
  {
    id: 'TEAM-L1-CS',
    name: 'HAVI Customer Service L1 (AI + Generalist Desk)',
    scopeType: 'L1_CS_IN_SCOPE',
    lead: 'Sarah Jenkins (CS Operations Lead)',
    queueEmail: 'cs-l1-desk@havi-mock.com',
    slaFirstResponseMin: 5,
    slaResolutionMin: 120,
    capabilities: [
      'New standard order intake & pre-cutoff order modifications',
      'Live delivery ETA & route tracking checks',
      'Resending invoices, PODs, and checking credit memo status',
      'Minor short-ship auto-credits under $250',
      'HAVI Connect portal password resets & UCO/crate pickups',
    ],
    routingCriteria: 'Default first-contact scope handled directly by AI Calling Agent & L1 CS Desk.',
  },
  {
    id: 'TEAM-COLD-QA',
    name: 'Cold Chain & Food Safety QA Team',
    scopeType: 'L3_CRITICAL_ESCALATION',
    lead: 'Dr. Marcus Vance (Cold Chain QA Director)',
    queueEmail: 'coldchain-qa@havi-mock.com',
    slaFirstResponseMin: 15,
    slaResolutionMin: 180,
    capabilities: [
      'Temperature excursion investigation (-18°C / 2-4°C breaches)',
      'Product quarantine, HACCP compliance & store rejection handling',
      'Shelf-life & thawed product replacement authorization',
    ],
    routingCriteria: 'Triggered automatically on Z_ColdChainExcursionFlag=true or COLD_CHN categories.',
  },
  {
    id: 'TEAM-LOGISTICS',
    name: 'Logistics, Fleet & Dispatch Control Tower',
    scopeType: 'L2_EXPERT_ROUTED',
    lead: 'Carlos Mendez (Regional Dispatch Manager)',
    queueEmail: 'dispatch-tower@havi-mock.com',
    slaFirstResponseMin: 20,
    slaResolutionMin: 240,
    capabilities: [
      'Truck breakdown rerouting & carrier escalation',
      'Missed night/key-drop recovery',
      'Emergency Hotshot / same-day rescue vehicle dispatch',
    ],
    routingCriteria: 'Triggered for delays >60 min, missed drops, or store stockout emergencies.',
  },
  {
    id: 'TEAM-ORDER-ALLOC',
    name: 'Order Allocation & Supply Planning Experts',
    scopeType: 'L2_EXPERT_ROUTED',
    lead: 'Priya Nair (Supply Allocation Lead)',
    queueEmail: 'allocation-desk@havi-mock.com',
    slaFirstResponseMin: 30,
    slaResolutionMin: 360,
    capabilities: [
      'Post-cutoff DC wave overrides & manual pick releases',
      'Promotional / LTO SKU rationing & inter-DC stock transfers',
      'Substitutions across approved brand specs',
    ],
    routingCriteria: 'Triggered for post-cutoff urgent add-ons or SKU stockout/allocation shortages.',
  },
  {
    id: 'TEAM-FIN-CLAIMS',
    name: 'Finance, Credits & Claims Resolution Team',
    scopeType: 'L2_EXPERT_ROUTED',
    lead: 'Hannah Brooks (AR & Claims Supervisor)',
    queueEmail: 'claims-finance@havi-mock.com',
    slaFirstResponseMin: 60,
    slaResolutionMin: 1440,
    capabilities: [
      'High-value shortage/damage claims (>= $250)',
      'Contract pricing & fuel surcharge disputes',
      'Franchise entity tax & credit memo approvals',
    ],
    routingCriteria: 'Triggered when Z_FinancialImpactAmount >= 250 or pricing/billing disputes.',
  },
  {
    id: 'TEAM-SUPPLIER-QA',
    name: 'Supplier Quality & Recall Management (Internal)',
    scopeType: 'L3_CRITICAL_ESCALATION',
    lead: 'Elena Rostova (Supplier Quality Manager)',
    queueEmail: 'supplier-quality@havi-mock.com',
    slaFirstResponseMin: 15,
    slaResolutionMin: 240,
    capabilities: [
      'Upstream supplier defect root-cause & CAPA (masked from restaurant customer)',
      'Batch/Lot recalls & multi-store withdrawal coordination',
      'Supplier chargebacks for short/defective inbound loads',
    ],
    routingCriteria: 'Triggered for contamination, recall alerts, or recurring supplier lot defects.',
  },
  {
    id: 'TEAM-IT-EDI',
    name: 'B2B EDI & Ordering Portal Support',
    scopeType: 'L2_EXPERT_ROUTED',
    lead: 'Devon Park (Integration Engineer)',
    queueEmail: 'edi-support@havi-mock.com',
    slaFirstResponseMin: 30,
    slaResolutionMin: 480,
    capabilities: [
      'Restaurant POS-to-HAVI EDI 850/856 sync troubleshooting',
      'Portal outage or multi-store cart errors',
    ],
    routingCriteria: 'Triggered for EDI/API failures beyond basic password reset.',
  },
  {
    id: 'TEAM-KEY-ACCOUNT',
    name: 'Restaurant Key Account Management',
    scopeType: 'L2_EXPERT_ROUTED',
    lead: 'David Alverez (Enterprise Account Director)',
    queueEmail: 'kam-qsr@havi-mock.com',
    slaFirstResponseMin: 60,
    slaResolutionMin: 1440,
    capabilities: [
      'New restaurant store onboarding & delivery window contracts',
      'Executive brand escalations & SLA reviews',
    ],
    routingCriteria: 'Triggered for new store setup, contract changes, or VIP executive escalations.',
  },
];

// Complete SAP C4C + HAVI Attribute Dictionary for the API & Schema Explorer
export const ATTRIBUTE_DICTIONARY = [
  // Standard SAP C4C Root Header Fields
  { odataField: 'ObjectID', label: 'SAP Internal Object UUID', group: 'SAP Standard Header', type: 'Edm.String (32)', uiFacet: 'Header / OData', aiAccess: 'Read', description: 'Unique immutable SAP C4C UUID key for the ticket.' },
  { odataField: 'ID', label: 'Ticket / Service Request ID', group: 'SAP Standard Header', type: 'Edm.String (35)', uiFacet: 'Header / OWL', aiAccess: 'Read / Lookup', description: 'Human-readable Service Request number (e.g. SR-100482).' },
  { odataField: 'Name', label: 'Ticket Subject', group: 'SAP Standard Header', type: 'Edm.String (255)', uiFacet: 'Header', aiAccess: 'Read / Write', description: 'Concise summary of the customer issue or call purpose.' },
  { odataField: 'ProcessingTypeCode', label: 'Ticket Type', group: 'SAP Standard Header', type: 'Edm.String (4)', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'SRRQ, ZORD (Order), ZDEL (Delivery), ZCLM (Claim), ZINV (Billing), ZREC (Recycling).' },
  { odataField: 'ServiceRequestClassificationCode', label: 'Classification', group: 'SAP Standard Header', type: 'Edm.String (1)', uiFacet: 'Overview', aiAccess: 'Read / Write', description: '1=Question, 2=Problem, 3=Request, 4=Complaint.' },
  { odataField: 'DataOriginTypeCode', label: 'Channel / Origin', group: 'SAP Standard Header', type: 'Edm.String (3)', uiFacet: 'Overview', aiAccess: 'Write (ZAI / 4)', description: 'Source channel: ZAI (AI Voice Agent), 4 (Phone CTI), 1 (Manual UI), 2 (Email), 3 (Portal).' },
  { odataField: 'ServicePriorityCode', label: 'Priority Code', group: 'SAP Standard Header', type: 'Edm.String (1)', uiFacet: 'Header', aiAccess: 'Read / Write', description: '1=Immediate, 2=Urgent, 3=Normal, 7=Low.' },
  { odataField: 'ServiceRequestLifeCycleStatusCode', label: 'System Lifecycle Status', group: 'SAP Standard Lifecycle', type: 'Edm.String (2)', uiFacet: 'Header', aiAccess: 'Read', description: 'System-controlled status: 1=Open, 2=In Process, 3=Customer Action, 4=Completed, 5=Closed.' },
  { odataField: 'ServiceRequestUserLifeCycleStatusCode', label: 'User Status Code', group: 'SAP Standard Lifecycle', type: 'Edm.String (4)', uiFacet: 'Header', aiAccess: 'Read / Write', description: 'Configurable C4C status (Z1..Z8) updatable by API integration.' },
  { odataField: 'EscalationStatusCode', label: 'Escalation Status', group: 'SAP Standard Lifecycle', type: 'Edm.String (1)', uiFacet: 'Header / SLA', aiAccess: 'Read / Write', description: '1=Not Escalated, 2=Escalated SLA Risk, 3=Critical Escalation.' },
  { odataField: 'ExternalReferenceID', label: 'External Call / Session ID', group: 'SAP Standard Header', type: 'Edm.String (64)', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'CTI / AI Voice platform correlation UUID for screen-pop & idempotency.' },

  // Parties & Assignment
  { odataField: 'BuyerPartyID', label: 'Account / Restaurant Chain ID', group: 'Involved Parties', type: 'Edm.String', uiFacet: 'Header / Parties', aiAccess: 'Read / Write', description: 'Parent Restaurant Chain Account ID in SAP C4C.' },
  { odataField: 'BuyerMainContactPartyID', label: 'Contact Person ID', group: 'Involved Parties', type: 'Edm.String', uiFacet: 'Header / Parties', aiAccess: 'Read / Write', description: 'Store Manager / Shift Supervisor who called HAVI.' },
  { odataField: 'ProcessorPartyID', label: 'Assigned Processor / Agent', group: 'Involved Parties', type: 'Edm.String', uiFacet: 'Header / Parties', aiAccess: 'Read / Write', description: 'AI Voice Agent ID (HAVI-VA-01) or human specialist assigned.' },
  { odataField: 'ServiceSupportTeamPartyID', label: 'Service Support Team', group: 'Involved Parties', type: 'Edm.String', uiFacet: 'Header / Parties', aiAccess: 'Read / Write', description: 'L1 CS Desk or Expert Team ID (e.g., TEAM-COLD-QA).' },

  // 4-Level Categorization
  { odataField: 'ServiceIssueCategoryID', label: 'Service Category (L1)', group: 'Categorization Catalog', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'Top-level domain: ORD_MGMT, DEL_LOG, COLD_CHN, QUAL_CLM, FIN_INV, PORTAL_IT, RECYCLE.' },
  { odataField: 'IncidentServiceIssueCategoryID', label: 'Incident Category (L2)', group: 'Categorization Catalog', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'Specific issue type (e.g. TEMP_EXCUR, SHORT_SHIP_LOW, NEW_ORDER).' },
  { odataField: 'ObjectServiceIssueCategoryID', label: 'Object / Product Category (L3)', group: 'Categorization Catalog', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'Affected item class (e.g. FROZEN_BEEF, CHILLED_DAIRY, EDI_PORTAL).' },
  { odataField: 'CauseServiceIssueCategoryID', label: 'Cause Category (L4)', group: 'Categorization Catalog', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'Root cause (e.g. REEFER_FAIL, SUPPLIER_SHORT, DC_PICK_ERR).' },
  { odataField: 'ActivityServiceIssueCategoryID', label: 'Resolution Activity Code', group: 'Categorization Catalog', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'Action taken (e.g. AI_ORDER_LOGGED, AUTO_CREDIT_ISSUED, ROUTED_EXPERT).' },

  // SLA & Dates
  { odataField: 'CreationDateTime', label: 'Created On', group: 'SLA & Timestamps', type: 'Edm.DateTimeOffset', uiFacet: 'Overview / SLA', aiAccess: 'Read', description: 'ISO 8601 UTC timestamp of ticket creation.' },
  { odataField: 'InitialResponseDueDateTime', label: 'Initial Response Due', group: 'SLA & Timestamps', type: 'Edm.DateTimeOffset', uiFacet: 'SLA & Milestones', aiAccess: 'Read', description: 'SLA milestone deadline for first response.' },
  { odataField: 'ResolutionDueDateTime', label: 'Completion / Resolution Due', group: 'SLA & Timestamps', type: 'Edm.DateTimeOffset', uiFacet: 'SLA & Milestones', aiAccess: 'Read', description: 'SLA milestone deadline for final ticket resolution.' },
  { odataField: 'ServiceLevelObjectiveID', label: 'SLA Profile ID', group: 'SLA & Timestamps', type: 'Edm.String', uiFacet: 'SLA & Milestones', aiAccess: 'Read', description: 'Determined SLA contract (e.g., HAVI-GOLD-QSR-24X7).' },

  // HAVI Supply Chain Extension Fields (KUT)
  { odataField: 'Z_ScopeClassification', label: 'CS Scope vs Expert Routing', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'L1_CS_IN_SCOPE, L2_EXPERT_ROUTED, or L3_CRITICAL_ESCALATION.' },
  { odataField: 'Z_RoutingReason', label: 'Expert Routing Rationale', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Write', description: 'Structured explanation of why AI escalated or resolved the interaction.' },
  { odataField: 'Z_RestaurantBrand', label: 'Restaurant Brand', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'Brand banner (McDonald’s, Burger King, KFC, Starbucks, Chipotle, Subway).' },
  { odataField: 'Z_StoreNumber', label: 'Restaurant Store ID', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Overview / Parties', aiAccess: 'Read / Write', description: 'Ship-To store identifier (e.g., MCD-NE-0412).' },
  { odataField: 'Z_DeliveryCenterID', label: 'HAVI Distribution Center', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Overview / Orders', aiAccess: 'Read / Write', description: 'Fulfilling HAVI DC hub (e.g., DC-NE-NEWARK).' },
  { odataField: 'Z_RelatedOrderID', label: 'HAVI Order Number', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Orders & Cold Chain', aiAccess: 'Read / Write', description: 'Linked HAVI Order ID booked by the restaurant.' },
  { odataField: 'Z_DeliveryNumber', label: 'Delivery / Shipment ID', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Orders & Cold Chain', aiAccess: 'Read / Write', description: 'Outbound delivery document & truck route reference.' },
  { odataField: 'Z_ShipmentRouteID', label: 'Truck / Route ID', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Orders & Cold Chain', aiAccess: 'Read', description: 'HAVI fleet route identifier (e.g. RT-NE-14).' },
  { odataField: 'Z_TemperatureZone', label: 'Temperature Zone', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Orders & Cold Chain', aiAccess: 'Read / Write', description: 'Frozen (-18°C), Chilled (2–4°C), Ambient (15–25°C), Multi-Temp.' },
  { odataField: 'Z_ColdChainExcursionFlag', label: 'Cold Chain Breach Flag', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.Boolean', uiFacet: 'Orders & Cold Chain', aiAccess: 'Read / Write', description: 'True if truck/product temperature breached food safety threshold.' },
  { odataField: 'Z_RecordedTempC', label: 'Recorded Temp (°C)', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.Decimal', uiFacet: 'Orders & Cold Chain', aiAccess: 'Write', description: 'Measured temperature reported by store probe or truck IoT.' },
  { odataField: 'Z_OrderCutoffImpact', label: 'Order Cutoff Impacted', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.Boolean', uiFacet: 'Overview', aiAccess: 'Read / Write', description: 'Whether the request arrived after the store daily DC cutoff time.' },
  { odataField: 'Z_FinancialImpactAmount', label: 'Claim / Order Value ($)', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.Decimal', uiFacet: 'Overview / Orders', aiAccess: 'Read / Write', description: 'Dollar value used for L1 auto-credit (<$250) vs Finance routing.' },
  { odataField: 'Z_CreditMemoRequired', label: 'Credit Memo Requested', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.Boolean', uiFacet: 'Related Transactions', aiAccess: 'Read / Write', description: 'Flags whether credit note generation is required.' },
  { odataField: 'Z_CreditMemoNumber', label: 'Credit Memo Doc #', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Related Transactions', aiAccess: 'Read / Write', description: 'Generated SAP S/4HANA Credit Memo reference.' },
  { odataField: 'Z_SupplierVisibilityMasked', label: 'Supplier Hidden From Customer', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.Boolean', uiFacet: 'Orders & Cold Chain', aiAccess: 'Read', description: 'Always true for restaurant-facing output—customer only knows HAVI.' },
  { odataField: 'Z_InternalSupplierRef', label: 'Internal Supplier Reference', group: 'HAVI Supply Chain (Z_KUT)', type: 'Edm.String', uiFacet: 'Orders & Cold Chain', aiAccess: 'Read (Internal Only)', description: 'Upstream supplier code/name visible only to HAVI expert teams.' },

  // AI Calling Agent Telemetry Fields
  { odataField: 'Z_AICallSessionID', label: 'Voice AI Session ID', group: 'AI Calling Agent Telemetry', type: 'Edm.String', uiFacet: 'Overview / Interactions', aiAccess: 'Write', description: 'Unique call session ID from Voice AI platform.' },
  { odataField: 'Z_CallerANI', label: 'Caller Phone (ANI)', group: 'AI Calling Agent Telemetry', type: 'Edm.String', uiFacet: 'Overview / CTI', aiAccess: 'Write', description: 'E.164 phone number used to screen-pop & match Store Contact.' },
  { odataField: 'Z_CallDurationSec', label: 'Call Duration (sec)', group: 'AI Calling Agent Telemetry', type: 'Edm.Int32', uiFacet: 'Overview / Interactions', aiAccess: 'Write', description: 'Total call duration in seconds.' },
  { odataField: 'Z_DetectedIntent', label: 'Detected AI Intent', group: 'AI Calling Agent Telemetry', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Write', description: 'NLU intent classification (e.g., report_short_shipment, check_delivery_eta).' },
  { odataField: 'Z_AIConfidenceScore', label: 'AI Confidence (%)', group: 'AI Calling Agent Telemetry', type: 'Edm.Int32', uiFacet: 'Overview', aiAccess: 'Write', description: 'Confidence score (0–100) of intent & entity extraction.' },
  { odataField: 'Z_AIResolutionStatus', label: 'AI Handling Outcome', group: 'AI Calling Agent Telemetry', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Write', description: 'Auto-Resolved | Partial - Follow-Up | Routed to Expert | Human Takeover.' },
  { odataField: 'Z_CustomerSentiment', label: 'Caller Sentiment', group: 'AI Calling Agent Telemetry', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Write', description: 'POSITIVE, NEUTRAL, FRUSTRATED, or CRITICAL.' },
  { odataField: 'Z_NextBestAction', label: 'AI Recommended Next Action', group: 'AI Calling Agent Telemetry', type: 'Edm.String', uiFacet: 'Overview', aiAccess: 'Write', description: 'Suggested action for human specialist if routed.' },

  // Navigation / Child Collections
  { odataField: 'ServiceRequestTextCollection', label: 'Interactions & Notes', group: 'Navigation Collections', type: 'Collection(Text)', uiFacet: 'Interactions & Timeline', aiAccess: 'Read / Write', description: 'Call transcripts, summaries, emails, and internal handoff memos.' },
  { odataField: 'ServiceRequestParty', label: 'Involved Parties', group: 'Navigation Collections', type: 'Collection(Party)', uiFacet: 'Involved Parties', aiAccess: 'Read / Write', description: 'Account, Store, Caller Contact, Processor, Support Team.' },
  { odataField: 'ServiceRequestItem', label: 'Affected SKU Line Items', group: 'Navigation Collections', type: 'Collection(Item)', uiFacet: 'Orders & Cold Chain', aiAccess: 'Read / Write', description: 'Affected SKUs, ordered/delivered/short quantities, lot numbers.' },
  { odataField: 'ServiceRequestAttachmentFolder', label: 'Attachments', group: 'Navigation Collections', type: 'Collection(Attachment)', uiFacet: 'Attachments', aiAccess: 'Read / Write', description: 'Call recordings, transcripts, POD photos, temperature charts.' },
  { odataField: 'BusinessTransactionDocumentReference', label: 'Related / Follow-Up Docs', group: 'Navigation Collections', type: 'Collection(BTD)', uiFacet: 'Related Transactions', aiAccess: 'Read / Write', description: 'Linked Orders, Deliveries, Credit Memos, Hotshots, QA Holds.' },
];
