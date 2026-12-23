export interface TranscriptLine {
  speaker: string;
  time: string;
  text: string;
}

export interface InteractionEntry {
  ID: string;
  TypeCode: string;
  TypeName: string;
  AuthorName: string;
  Channel: string;
  CreatedOn: string;
  Text: string;
  Transcript?: TranscriptLine[];
}

export interface PartyEntry {
  RoleCode: string;
  RoleName: string;
  PartyID: string;
  PartyName: string;
  Phone: string;
  Email: string;
  IsPrimary: boolean;
}

export interface TicketItemEntry {
  LineID: string;
  SKU: string;
  Description: string;
  TempZone: string;
  OrderedQty: number;
  DeliveredQty: number;
  AffectedQty: number;
  UnitPrice: number;
  ClaimAmount: number;
  LotNumber: string;
  InternalSupplier: string;
}

export interface RelatedDocEntry {
  DocType: string;
  DocID: string;
  Status: string;
  CreatedOn: string;
  Relationship: string;
}

export interface AttachmentEntry {
  ID: string;
  Name: string;
  Category: string;
  Size: string;
  UploadedBy: string;
  UploadedOn: string;
}

export interface ChangeHistoryEntry {
  ChangedOn: string;
  ChangedBy: string;
  Origin: string;
  Field: string;
  OldValue: string;
  NewValue: string;
}

export interface ServiceRequest {
  ObjectID: string;
  ID: string;
  Name: string;
  ProcessingTypeCode: string;
  ProcessingTypeCodeText: string;
  ServiceRequestClassificationCode: string;
  ServiceRequestClassificationCodeText: string;
  DataOriginTypeCode: string;
  DataOriginTypeCodeText: string;
  ServicePriorityCode: string;
  ServicePriorityCodeText: string;
  ServiceRequestLifeCycleStatusCode: string;
  ServiceRequestLifeCycleStatusCodeText: string;
  ServiceRequestUserLifeCycleStatusCode: string;
  ServiceRequestUserLifeCycleStatusCodeText: string;
  EscalationStatusCode: string;
  EscalationStatusCodeText: string;
  ExternalReferenceID: string;

  BuyerPartyID: string;
  BuyerPartyName: string;
  BuyerMainContactPartyID: string;
  BuyerMainContactPartyName: string;
  ProcessorPartyID: string;
  ProcessorPartyName: string;
  ServiceSupportTeamPartyID: string;
  ServiceSupportTeamPartyName: string;

  ServiceIssueCategoryID: string;
  ServiceIssueCategoryName: string;
  IncidentServiceIssueCategoryID: string;
  IncidentServiceIssueCategoryName: string;
  ObjectServiceIssueCategoryID: string;
  ObjectServiceIssueCategoryName: string;
  CauseServiceIssueCategoryID: string;
  CauseServiceIssueCategoryName: string;
  ActivityServiceIssueCategoryID: string;
  ActivityServiceIssueCategoryName: string;

  CreationDateTime: string;
  LastChangeDateTime: string;
  InitialResponseDueDateTime: string;
  InitialResponseActualDateTime: string | null;
  ResolutionDueDateTime: string;
  ResolutionActualDateTime: string | null;
  ServiceLevelObjectiveID: string;
  SLAComplianceStatus: string;

  // HAVI Extension Fields
  Z_ScopeClassification: 'L1_CS_IN_SCOPE' | 'L2_EXPERT_ROUTED' | 'L3_CRITICAL_ESCALATION' | string;
  Z_RoutingReason: string;
  Z_RestaurantBrand: string;
  Z_StoreNumber: string;
  Z_DeliveryCenterID: string;
  Z_RelatedOrderID: string;
  Z_DeliveryNumber: string;
  Z_ShipmentRouteID: string;
  Z_TemperatureZone: string;
  Z_ColdChainExcursionFlag: boolean;
  Z_RecordedTempC: number | null;
  Z_OrderCutoffImpact: boolean;
  Z_FinancialImpactAmount: number;
  Z_CurrencyCode: string;
  Z_CreditMemoRequired: boolean;
  Z_CreditMemoNumber: string;
  Z_SupplierVisibilityMasked: boolean;
  Z_InternalSupplierRef: string;

  // AI Telemetry
  Z_AICallSessionID: string;
  Z_CallerANI: string;
  Z_CallDurationSec: number;
  Z_DetectedIntent: string;
  Z_AIConfidenceScore: number;
  Z_AIResolutionStatus: string;
  Z_CustomerSentiment: string;
  Z_NextBestAction: string;
  Z_CallRecordingURL: string;

  ServiceRequestTextCollection: InteractionEntry[];
  ServiceRequestParty: PartyEntry[];
  ServiceRequestItem: TicketItemEntry[];
  BusinessTransactionDocumentReference: RelatedDocEntry[];
  ServiceRequestAttachmentFolder: AttachmentEntry[];
  ChangeHistory: ChangeHistoryEntry[];
}

export interface StoreLocation {
  StoreID: string;
  StoreName: string;
  Address: string;
  DeliveryWindow: string;
  CutoffTime: string;
  TempZonesRequired: string[];
  PrimaryContactID: string;
  PrimaryContactName: string;
  PrimaryContactRole: string;
  PrimaryContactPhone: string;
  PrimaryContactEmail: string;
}

export interface Account {
  AccountID: string;
  Name: string;
  Brand: string;
  Tier: string;
  SLAProfile: string;
  PrimaryDC: string;
  BillingEntity: string;
  AccountManager: string;
  Status: string;
  Phone: string;
  Email: string;
  StoreCount: number;
  Stores: StoreLocation[];
}

export interface OrderItem {
  SKU: string;
  Name: string;
  TempZone: string;
  OrderedQty: number;
  DeliveredQty: number;
  UnitPrice: number;
  LotNumber: string;
  InternalSupplier: string;
}

export interface HaviOrder {
  OrderID: string;
  AccountID: string;
  StoreID: string;
  Brand: string;
  DC: string;
  DeliveryID: string;
  RouteID: string;
  TruckPlate: string;
  DriverName: string;
  OrderDate: string;
  ScheduledWindow: string;
  DeliveryStatus: string;
  TotalAmount: number;
  Currency: string;
  ColdChainSummary: {
    FrozenAvgC: number | null;
    ChilledAvgC: number | null;
    Compliance: string;
  };
  Items: OrderItem[];
}

export interface ExpertTeam {
  id: string;
  name: string;
  scopeType: string;
  lead: string;
  queueEmail: string;
  slaFirstResponseMin: number;
  slaResolutionMin: number;
  capabilities: string[];
  routingCriteria: string;
}

export interface RoutingRule {
  RuleID: string;
  Name: string;
  Condition: string;
  Scope: string;
  TargetTeamID: string;
  TargetTeamName: string;
  PriorityOverride: string;
  Active: boolean;
}

export interface ApiLog {
  ID: string;
  Timestamp: string;
  Method: string;
  Path: string;
  Status: number;
  Actor: string;
  Summary: string;
}

export interface AttributeDef {
  odataField: string;
  label: string;
  group: string;
  type: string;
  uiFacet: string;
  aiAccess: string;
  description: string;
}

export interface Catalogs {
  lifeCycleStatuses: { code: string; text: string; semantic: string }[];
  userStatuses: { code: string; text: string; lifeCycleCode: string; semantic: string }[];
  priorities: { code: string; text: string; slaResponseMin: number; slaResolutionMin: number; semantic: string }[];
  processingTypes: { code: string; text: string }[];
  classifications: { code: string; text: string }[];
  dataOrigins: { code: string; text: string }[];
  escalationStatuses: { code: string; text: string; semantic: string }[];
  sentiments: { code: string; text: string; semantic: string }[];
  temperatureZones: string[];
  serviceCategories: {
    id: string;
    name: string;
    defaultScope: string;
    defaultTeam: string;
    incidents: { id: string; name: string; scope: string; team: string }[];
  }[];
  objectCategories: { id: string; name: string }[];
  causeCategories: { id: string; name: string }[];
  activityCategories: { id: string; name: string }[];
  expertTeams: ExpertTeam[];
  attributeDictionary: AttributeDef[];
}

export interface BootstrapData {
  tickets: ServiceRequest[];
  accounts: Account[];
  orders: HaviOrder[];
  routingRules: RoutingRule[];
  apiLogs: ApiLog[];
  catalogs: Catalogs;
}
