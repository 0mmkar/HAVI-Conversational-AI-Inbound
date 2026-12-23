import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Save,
  CheckCircle,
  AlertOctagon,
  PhoneIncoming,
  Code2,
  Eye,
  EyeOff,
  Plus,
  Send,
  Snowflake,
  FileText,
  Clock,
  Users,
  Package,
  Link2,
  Paperclip,
  History,
  MessageSquare,
  Bot,
  Copy,
  Check,
} from 'lucide-react';
import { ServiceRequest, Catalogs, HaviOrder } from '../types';
import {
  StatusPill,
  FieldLabel,
  getPrioritySemantic,
  getStatusSemantic,
  getScopeMeta,
  formatDateTime,
} from './StatusPill';

interface TicketDetailViewProps {
  ticket: ServiceRequest;
  catalogs: Catalogs;
  orders: HaviOrder[];
  onBack: () => void;
  onUpdateTicket: (id: string, patch: Record<string, unknown>) => Promise<void>;
  onAddInteraction: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onAddParty: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onAddFollowUp: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onAddAttachment: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onSimulateFollowUpCall: (id: string) => Promise<void>;
}

type FacetId =
  | 'overview'
  | 'interactions'
  | 'parties'
  | 'orders'
  | 'sla'
  | 'related'
  | 'attachments'
  | 'changes';

export const TicketDetailView: React.FC<TicketDetailViewProps> = ({
  ticket,
  catalogs,
  orders,
  onBack,
  onUpdateTicket,
  onAddInteraction,
  onAddParty,
  onAddFollowUp,
  onAddAttachment,
  onSimulateFollowUpCall,
}) => {
  const [activeFacet, setActiveFacet] = useState<FacetId>('overview');
  const [showTechNames, setShowTechNames] = useState(true);
  const [customerViewMasked, setCustomerViewMasked] = useState(false);
  const [form, setForm] = useState<ServiceRequest>(ticket);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [reassignCustId, setReassignCustId] = useState('');

  // Interaction composer state
  const [noteType, setNoteType] = useState('10004');
  const [noteChannel, setNoteChannel] = useState('Outbound Phone Call');
  const [noteText, setNoteText] = useState('');

  // Add party state
  const [newPartyRole, setNewPartyRole] = useState('Escalation Specialist');
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyEmail, setNewPartyEmail] = useState('');

  // Add attachment state
  const [newAttName, setNewAttName] = useState('');
  const [newAttCat, setNewAttCat] = useState('POD / Photo Evidence');

  useEffect(() => {
    setForm(ticket);
    setDirty(false);
  }, [ticket]);

  const setField = <K extends keyof ServiceRequest>(key: K, val: ServiceRequest[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onUpdateTicket(ticket.ID, {
        Name: form.Name,
        ProcessingTypeCode: form.ProcessingTypeCode,
        ServiceRequestClassificationCode: form.ServiceRequestClassificationCode,
        DataOriginTypeCode: form.DataOriginTypeCode,
        ServicePriorityCode: form.ServicePriorityCode,
        ServiceRequestUserLifeCycleStatusCode: form.ServiceRequestUserLifeCycleStatusCode,
        EscalationStatusCode: form.EscalationStatusCode,
        ServiceIssueCategoryID: form.ServiceIssueCategoryID,
        IncidentServiceIssueCategoryID: form.IncidentServiceIssueCategoryID,
        ObjectServiceIssueCategoryID: form.ObjectServiceIssueCategoryID,
        CauseServiceIssueCategoryID: form.CauseServiceIssueCategoryID,
        ActivityServiceIssueCategoryID: form.ActivityServiceIssueCategoryID,
        ServiceSupportTeamPartyID: form.ServiceSupportTeamPartyID,
        ProcessorPartyName: form.ProcessorPartyName,
        Z_ScopeClassification: form.Z_ScopeClassification,
        Z_RoutingReason: form.Z_RoutingReason,
        Z_RelatedOrderID: form.Z_RelatedOrderID,
        Z_DeliveryNumber: form.Z_DeliveryNumber,
        Z_TemperatureZone: form.Z_TemperatureZone,
        Z_ColdChainExcursionFlag: form.Z_ColdChainExcursionFlag,
        Z_RecordedTempC: form.Z_RecordedTempC,
        Z_OrderCutoffImpact: form.Z_OrderCutoffImpact,
        Z_FinancialImpactAmount: Number(form.Z_FinancialImpactAmount || 0),
        Z_CreditMemoRequired: form.Z_CreditMemoRequired,
        Z_CreditMemoNumber: form.Z_CreditMemoNumber,
        Z_NextBestAction: form.Z_NextBestAction,
      });
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const selectedServiceCat = catalogs.serviceCategories.find((c) => c.id === form.ServiceIssueCategoryID);
  const linkedOrder = orders.find((o) => o.OrderID === (form.Z_RelatedOrderID || ticket.Z_RelatedOrderID));
  const scopeMeta = getScopeMeta(ticket.Z_ScopeClassification);

  const facets: { id: FacetId; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <FileText className="w-3.5 h-3.5" /> },
    {
      id: 'interactions',
      label: 'Interactions & Timeline',
      icon: <MessageSquare className="w-3.5 h-3.5" />,
      badge: ticket.ServiceRequestTextCollection?.length || 0,
    },
    {
      id: 'parties',
      label: 'Involved Parties',
      icon: <Users className="w-3.5 h-3.5" />,
      badge: ticket.ServiceRequestParty?.length || 0,
    },
    {
      id: 'orders',
      label: 'Orders & Cold Chain',
      icon: <Package className="w-3.5 h-3.5" />,
      badge: ticket.ServiceRequestItem?.length || 0,
    },
    { id: 'sla', label: 'SLA & Milestones', icon: <Clock className="w-3.5 h-3.5" /> },
    {
      id: 'related',
      label: 'Related Transactions',
      icon: <Link2 className="w-3.5 h-3.5" />,
      badge: ticket.BusinessTransactionDocumentReference?.length || 0,
    },
    {
      id: 'attachments',
      label: 'Attachments',
      icon: <Paperclip className="w-3.5 h-3.5" />,
      badge: ticket.ServiceRequestAttachmentFolder?.length || 0,
    },
    {
      id: 'changes',
      label: 'Changes & OData JSON',
      icon: <History className="w-3.5 h-3.5" />,
      badge: ticket.ChangeHistory?.length || 0,
    },
  ];

  const handleSubmitInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await onAddInteraction(ticket.ID, {
      TypeCode: noteType,
      TypeName: noteType === '10011' ? 'Internal Expert Memo' : noteType === '10008' ? 'Resolution Update' : 'Agent Interaction',
      Channel: noteChannel,
      AuthorName: 'HAVI Service Supervisor (UI)',
      Text: noteText.trim(),
    });
    setNoteText('');
  };

  return (
    <div className="space-y-3">
      {/* Pinned SAP C4C Ticket Header */}
      <div className="bg-white border border-[#D9D9D9] rounded shadow-xs">
        <div className="px-4 py-2.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
          <div className="flex items-center gap-2.5">
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1 px-2 py-1 text-[12px] text-[#0A6ED1] hover:bg-[#EBF4FD] rounded font-medium cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Tickets
            </button>
            <span className="text-[#D9D9D9]">|</span>
            <span className="font-mono text-[14px] font-bold text-[#32363A]">{ticket.ID}</span>
            <span className="text-[11px] text-[#6A6D70] font-mono hidden sm:inline">
              ObjectID: {ticket.ObjectID}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setShowTechNames(!showTechNames)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded border cursor-pointer ${
                showTechNames
                  ? 'bg-[#EBF4FD] text-[#0854A0] border-[#B5D6F6]'
                  : 'bg-white text-[#6A6D70] border-[#D9D9D9]'
              }`}
              title="Toggle SAP C4C OData & KUT technical field codes"
            >
              <Code2 className="w-3.5 h-3.5" />
              {showTechNames ? 'OData Field Codes: ON' : 'OData Field Codes: OFF'}
            </button>

            <button
              onClick={() => onSimulateFollowUpCall(ticket.ID)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-white hover:bg-[#F5F7FA] text-[#32363A] border border-[#C6CDD4] rounded cursor-pointer"
            >
              <PhoneIncoming className="w-3.5 h-3.5 text-[#0A6ED1]" />
              Simulate Follow-Up Call
            </button>

            {ticket.ServiceRequestLifeCycleStatusCode !== '4' && (
              <button
                onClick={() =>
                  onUpdateTicket(ticket.ID, {
                    ServiceRequestUserLifeCycleStatusCode: 'Z7',
                    ServiceRequestLifeCycleStatusCode: '4',
                    _Actor: 'Service Agent (UI Quick Resolve)',
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#E5F3E8] hover:bg-[#d3ebd9] text-[#107E3E] border border-[#B2DFC0] rounded font-medium cursor-pointer"
              >
                <CheckCircle className="w-3.5 h-3.5" />
                Set Completed
              </button>
            )}

            {ticket.EscalationStatusCode === '1' && (
              <button
                onClick={() =>
                  onUpdateTicket(ticket.ID, {
                    EscalationStatusCode: '3',
                    ServicePriorityCode: '1',
                    ServiceRequestUserLifeCycleStatusCode: 'Z3',
                    Z_ScopeClassification: 'L3_CRITICAL_ESCALATION',
                    _Actor: 'Service Agent (Escalation)',
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#FDE8E8] hover:bg-[#fad5d5] text-[#BB0000] border border-[#F5B8B8] rounded font-medium cursor-pointer"
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                Escalate
              </button>
            )}

            <button
              onClick={handleSave}
              disabled={!dirty || saving}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-[12px] font-medium cursor-pointer ${
                dirty
                  ? 'bg-[#0A6ED1] hover:bg-[#0854A0] text-white'
                  : 'bg-[#EFF4F9] text-[#9AA5B1] border border-[#D9D9D9] cursor-not-allowed'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : dirty ? 'Save Changes' : 'Saved'}
            </button>
          </div>
        </div>

        {/* Ticket Title + KPI Header Strip */}
        <div className="p-4">
          <input
            type="text"
            value={form.Name}
            onChange={(e) => setField('Name', e.target.value)}
            className="w-full text-[17px] font-semibold text-[#32363A] bg-transparent border-b border-transparent hover:border-[#D9D9D9] focus:border-[#0A6ED1] focus:outline-none pb-1"
          />

          <div className="flex flex-wrap items-center gap-2 mt-2">
            <StatusPill
              label={`System: ${ticket.ServiceRequestLifeCycleStatusCodeText}`}
              semantic={getStatusSemantic(ticket.ServiceRequestLifeCycleStatusCode)}
              dot
            />
            <StatusPill
              label={`User Status: ${ticket.ServiceRequestUserLifeCycleStatusCodeText}`}
              semantic={getStatusSemantic(ticket.ServiceRequestLifeCycleStatusCode)}
            />
            <StatusPill
              label={`Priority: ${ticket.ServicePriorityCodeText}`}
              semantic={getPrioritySemantic(ticket.ServicePriorityCode)}
            />
            {(ticket as any).Z_IsDummyCustomer && (
              <StatusPill label="DUMMY CUSTOMER" semantic="negative" />
            )}
            {(ticket as any).Z_FlagUnconfirmed && (
              <StatusPill label="UNCONFIRMED" semantic="warning" />
            )}
            {(ticket as any).Z_FlagCallbackRequired && (
              <StatusPill label="CALLBACK REQUIRED" semantic="negative" />
            )}
            {(ticket as any).Z_FlagUnsupportedIntent && (
              <StatusPill label="UNSUPPORTED INTENT" semantic="warning" />
            )}
            {(ticket as any).Z_InteractionID && (
              <span className="text-[11px] font-mono bg-[#F5F7FA] border border-[#D9D9D9] px-2 py-0.5 rounded text-[#32363A]">
                Interaction: {(ticket as any).Z_InteractionID}
              </span>
            )}
            <StatusPill label={scopeMeta.label} semantic={scopeMeta.semantic} />
            {ticket.EscalationStatusCode !== '1' && (
              <StatusPill label={ticket.EscalationStatusCodeText} semantic="negative" dot />
            )}
            {ticket.Z_ColdChainExcursionFlag && (
              <StatusPill
                label={`Cold Chain Excursion (${ticket.Z_RecordedTempC ?? '?'}°C)`}
                semantic="negative"
              />
            )}
          </div>

          {(ticket as any).Z_IsDummyCustomer && (
            <div className="mt-3 p-2.5 bg-[#FFF8E6] border border-[#F5D78E] rounded flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-medium text-[#8A5300]">
                Dummy Customer Ticket — Reassign to verified SAP Customer:
              </span>
              <input
                type="text"
                placeholder="e.g. DE100001 or UK100005"
                value={reassignCustId}
                onChange={(e) => setReassignCustId(e.target.value)}
                className="px-2 py-1 text-[12px] bg-white border border-[#D9D9D9] rounded"
              />
              <button
                onClick={async () => {
                  if (!reassignCustId.trim()) return;
                  await onUpdateTicket(ticket.ID, {
                    BuyerPartyID: reassignCustId.trim(),
                    Z_IsDummyCustomer: false,
                    _Actor: 'CS Agent (Dummy Reassign)',
                  });
                  setReassignCustId('');
                }}
                className="px-2.5 py-1 text-[12px] bg-[#0A6ED1] hover:bg-[#0854A0] text-white rounded font-medium cursor-pointer"
              >
                Reassign from Dummy
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mt-4 pt-3 border-t border-[#EBEEF2] text-[12px]">
            <div>
              <FieldLabel label="Account (Restaurant Chain)" odataName="BuyerPartyID" showTechnical={showTechNames} />
              <div className="font-medium text-[#0A6ED1]">{ticket.BuyerPartyName}</div>
              <div className="text-[11px] text-[#6A6D70]">{ticket.BuyerPartyID}</div>
            </div>
            <div>
              <FieldLabel label="Store & Brand" odataName="Z_StoreNumber" showTechnical={showTechNames} isExtension />
              <div className="font-medium text-[#32363A]">{ticket.Z_StoreNumber || '—'}</div>
              <div className="text-[11px] text-[#6A6D70]">{ticket.Z_RestaurantBrand} · {ticket.Z_DeliveryCenterID}</div>
            </div>
            <div>
              <FieldLabel label="Caller / Contact" odataName="BuyerMainContactPartyID" showTechnical={showTechNames} />
              <div className="font-medium text-[#32363A]">{ticket.BuyerMainContactPartyName || '—'}</div>
              <div className="text-[11px] text-[#6A6D70] font-mono">{ticket.Z_CallerANI || 'No ANI'}</div>
            </div>
            <div>
              <FieldLabel label="Assigned Team" odataName="ServiceSupportTeamPartyID" showTechnical={showTechNames} />
              <div className="font-medium text-[#32363A]">{ticket.ServiceSupportTeamPartyName}</div>
              <div className="text-[11px] text-[#6A6D70]">Owner: {ticket.ProcessorPartyName}</div>
            </div>
            <div>
              <FieldLabel label="Related HAVI Order" odataName="Z_RelatedOrderID" showTechnical={showTechNames} isExtension />
              <div className="font-mono font-medium text-[#32363A]">{ticket.Z_RelatedOrderID || '—'}</div>
              <div className="text-[11px] text-[#6A6D70] font-mono">{ticket.Z_DeliveryNumber || 'No Delivery #'}</div>
            </div>
            <div>
              <FieldLabel label="SLA Resolution Due" odataName="ResolutionDueDateTime" showTechnical={showTechNames} />
              <div className="font-medium text-[#32363A]">{formatDateTime(ticket.ResolutionDueDateTime)}</div>
              <div className="text-[11px] text-[#6A6D70]">{ticket.SLAComplianceStatus}</div>
            </div>
          </div>
        </div>

        {/* SAP C4C Facets Tab Strip */}
        <div className="px-4 border-t border-[#E5E7EB] flex items-center gap-1 overflow-x-auto bg-[#FAFCFE]">
          {facets.map((f) => {
            const active = activeFacet === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setActiveFacet(f.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-[12px] font-medium border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'border-[#0A6ED1] text-[#0A6ED1] bg-white'
                    : 'border-transparent text-[#515559] hover:text-[#32363A] hover:bg-[#EFF4F9]/50'
                }`}
              >
                {f.icon}
                <span>{f.label}</span>
                {f.badge !== undefined && (
                  <span className="px-1.5 py-0 rounded-full text-[10px] bg-[#EFF4F9] text-[#515559] border border-[#D9D9D9]">
                    {f.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* FACET 1: OVERVIEW (40/60 SAP Fiori Columns) */}
      {activeFacet === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column (5 cols ~ 42%) */}
          <div className="lg:col-span-5 space-y-4">
            {/* General & Lifecycle Card */}
            <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
              <h3 className="text-[13px] font-semibold text-[#32363A] border-b border-[#EBEEF2] pb-2">
                General & Ticket Classification
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel label="Ticket Type" odataName="ProcessingTypeCode" showTechnical={showTechNames} />
                  <select
                    value={form.ProcessingTypeCode}
                    onChange={(e) => setField('ProcessingTypeCode', e.target.value)}
                    className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    {catalogs.processingTypes.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} — {p.text}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel label="Classification" odataName="ServiceRequestClassificationCode" showTechnical={showTechNames} />
                  <select
                    value={form.ServiceRequestClassificationCode}
                    onChange={(e) => setField('ServiceRequestClassificationCode', e.target.value)}
                    className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    {catalogs.classifications.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.text}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel label="User Status" odataName="ServiceRequestUserLifeCycleStatusCode" showTechnical={showTechNames} />
                  <select
                    value={form.ServiceRequestUserLifeCycleStatusCode}
                    onChange={(e) => setField('ServiceRequestUserLifeCycleStatusCode', e.target.value)}
                    className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    {catalogs.userStatuses.map((u) => (
                      <option key={u.code} value={u.code}>
                        {u.code} — {u.text}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel label="Priority" odataName="ServicePriorityCode" showTechnical={showTechNames} />
                  <select
                    value={form.ServicePriorityCode}
                    onChange={(e) => setField('ServicePriorityCode', e.target.value)}
                    className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    {catalogs.priorities.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} — {p.text}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel label="Channel / Origin" odataName="DataOriginTypeCode" showTechnical={showTechNames} />
                  <select
                    value={form.DataOriginTypeCode}
                    onChange={(e) => setField('DataOriginTypeCode', e.target.value)}
                    className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    {catalogs.dataOrigins.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.text}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel label="Escalation Status" odataName="EscalationStatusCode" showTechnical={showTechNames} />
                  <select
                    value={form.EscalationStatusCode}
                    onChange={(e) => setField('EscalationStatusCode', e.target.value)}
                    className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    {catalogs.escalationStatuses.map((esc) => (
                      <option key={esc.code} value={esc.code}>
                        {esc.text}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <FieldLabel label="External CTI / Voice Ref ID" odataName="ExternalReferenceID" showTechnical={showTechNames} />
                <div className="font-mono text-[12px] text-[#32363A] bg-[#F8FAFC] px-2.5 py-1.5 rounded border border-[#E5E7EB]">
                  {ticket.ExternalReferenceID || '—'}
                </div>
              </div>
            </div>

            {/* 4-Level SAP Service Catalog Categorization */}
            <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
              <h3 className="text-[13px] font-semibold text-[#32363A] border-b border-[#EBEEF2] pb-2">
                Service Categorization (4-Level SAP Catalog)
              </h3>

              <div>
                <FieldLabel label="L1: Service Category" odataName="ServiceIssueCategoryID" showTechnical={showTechNames} />
                <select
                  value={form.ServiceIssueCategoryID}
                  onChange={(e) => setField('ServiceIssueCategoryID', e.target.value)}
                  className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                >
                  {catalogs.serviceCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel label="L2: Incident Category" odataName="IncidentServiceIssueCategoryID" showTechnical={showTechNames} />
                <select
                  value={form.IncidentServiceIssueCategoryID}
                  onChange={(e) => setField('IncidentServiceIssueCategoryID', e.target.value)}
                  className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                >
                  <option value="">— Select Incident —</option>
                  {(selectedServiceCat?.incidents || []).map((inc) => (
                    <option key={inc.id} value={inc.id}>
                      {inc.id} — {inc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel label="L3: Object / Product Category" odataName="ObjectServiceIssueCategoryID" showTechnical={showTechNames} />
                <select
                  value={form.ObjectServiceIssueCategoryID}
                  onChange={(e) => setField('ObjectServiceIssueCategoryID', e.target.value)}
                  className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                >
                  <option value="">— Select Object —</option>
                  {catalogs.objectCategories.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id} — {o.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel label="L4: Cause Category" odataName="CauseServiceIssueCategoryID" showTechnical={showTechNames} />
                <select
                  value={form.CauseServiceIssueCategoryID}
                  onChange={(e) => setField('CauseServiceIssueCategoryID', e.target.value)}
                  className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                >
                  <option value="">— Select Cause —</option>
                  {catalogs.causeCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel label="Resolution Activity Code" odataName="ActivityServiceIssueCategoryID" showTechnical={showTechNames} />
                <select
                  value={form.ActivityServiceIssueCategoryID}
                  onChange={(e) => setField('ActivityServiceIssueCategoryID', e.target.value)}
                  className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                >
                  <option value="">— Select Activity —</option>
                  {catalogs.activityCategories.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.id} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Right Column (7 cols ~ 58%) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Scope & Expert Team Routing Card */}
            <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EBEEF2] pb-2">
                <h3 className="text-[13px] font-semibold text-[#32363A]">
                  HAVI Customer Service Scope & Expert Team Routing
                </h3>
                <StatusPill label={scopeMeta.label} semantic={scopeMeta.semantic} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel label="Scope Classification" odataName="Z_ScopeClassification" showTechnical={showTechNames} isExtension />
                  <select
                    value={form.Z_ScopeClassification}
                    onChange={(e) => setField('Z_ScopeClassification', e.target.value)}
                    className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    <option value="L1_CS_IN_SCOPE">L1_CS_IN_SCOPE (Handled by AI / CS Desk)</option>
                    <option value="L2_EXPERT_ROUTED">L2_EXPERT_ROUTED (Domain Expert Team)</option>
                    <option value="L3_CRITICAL_ESCALATION">L3_CRITICAL_ESCALATION (Urgent / Food Safety)</option>
                  </select>
                </div>

                <div>
                  <FieldLabel label="Target Support Team" odataName="ServiceSupportTeamPartyID" showTechnical={showTechNames} />
                  <select
                    value={form.ServiceSupportTeamPartyID}
                    onChange={(e) => setField('ServiceSupportTeamPartyID', e.target.value)}
                    className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    {catalogs.expertTeams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <FieldLabel label="Routing Rationale / Handoff Summary" odataName="Z_RoutingReason" showTechnical={showTechNames} isExtension />
                <textarea
                  rows={2}
                  value={form.Z_RoutingReason || ''}
                  onChange={(e) => setField('Z_RoutingReason', e.target.value)}
                  className="w-full text-[12px] border border-[#C6CDD4] rounded px-2.5 py-1.5 bg-white"
                />
              </div>
            </div>

            {/* HAVI Supply Chain & Cold Chain Extensions */}
            <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EBEEF2] pb-2">
                <h3 className="text-[13px] font-semibold text-[#32363A]">
                  HAVI Supply Chain, Cold Chain & Financial Attributes
                </h3>
                {form.Z_ColdChainExcursionFlag && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#BB0000]">
                    <Snowflake className="w-3.5 h-3.5" /> Cold Chain Breach Active
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <FieldLabel label="HAVI Order #" odataName="Z_RelatedOrderID" showTechnical={showTechNames} isExtension />
                  <input
                    type="text"
                    value={form.Z_RelatedOrderID || ''}
                    onChange={(e) => setField('Z_RelatedOrderID', e.target.value)}
                    className="w-full font-mono text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <FieldLabel label="Delivery / Shipment #" odataName="Z_DeliveryNumber" showTechnical={showTechNames} isExtension />
                  <input
                    type="text"
                    value={form.Z_DeliveryNumber || ''}
                    onChange={(e) => setField('Z_DeliveryNumber', e.target.value)}
                    className="w-full font-mono text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <FieldLabel label="Temperature Zone" odataName="Z_TemperatureZone" showTechnical={showTechNames} isExtension />
                  <select
                    value={form.Z_TemperatureZone || ''}
                    onChange={(e) => setField('Z_TemperatureZone', e.target.value)}
                    className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    {catalogs.temperatureZones.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel label="Recorded Temp (°C)" odataName="Z_RecordedTempC" showTechnical={showTechNames} isExtension />
                  <input
                    type="number"
                    step="0.1"
                    value={form.Z_RecordedTempC ?? ''}
                    onChange={(e) => setField('Z_RecordedTempC', e.target.value === '' ? null : Number(e.target.value))}
                    className="w-full font-mono text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5"
                  />
                </div>

                <div>
                  <FieldLabel label="Financial Impact ($)" odataName="Z_FinancialImpactAmount" showTechnical={showTechNames} isExtension />
                  <input
                    type="number"
                    step="0.01"
                    value={form.Z_FinancialImpactAmount ?? 0}
                    onChange={(e) => setField('Z_FinancialImpactAmount', Number(e.target.value))}
                    className="w-full font-mono text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5"
                  />
                </div>

                <div>
                  <FieldLabel label="Credit Memo #" odataName="Z_CreditMemoNumber" showTechnical={showTechNames} isExtension />
                  <input
                    type="text"
                    value={form.Z_CreditMemoNumber || ''}
                    onChange={(e) => setField('Z_CreditMemoNumber', e.target.value)}
                    placeholder="Auto or Pending"
                    className="w-full font-mono text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-[12px]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.Z_ColdChainExcursionFlag)}
                    onChange={(e) => setField('Z_ColdChainExcursionFlag', e.target.checked)}
                  />
                  <span>Cold Chain Excursion Flag</span>
                  {showTechNames && <code className="text-[10px] bg-[#F2F4F7] px-1 rounded">Z_ColdChainExcursionFlag</code>}
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.Z_OrderCutoffImpact)}
                    onChange={(e) => setField('Z_OrderCutoffImpact', e.target.checked)}
                  />
                  <span>Post-Cutoff Order Impact</span>
                  {showTechNames && <code className="text-[10px] bg-[#F2F4F7] px-1 rounded">Z_OrderCutoffImpact</code>}
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.Z_CreditMemoRequired)}
                    onChange={(e) => setField('Z_CreditMemoRequired', e.target.checked)}
                  />
                  <span>Credit Memo Required</span>
                  {showTechNames && <code className="text-[10px] bg-[#F2F4F7] px-1 rounded">Z_CreditMemoRequired</code>}
                </label>
              </div>
            </div>

            {/* AI Calling Agent Telemetry Card */}
            <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EBEEF2] pb-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#0A6ED1]" />
                  <h3 className="text-[13px] font-semibold text-[#32363A]">AI Voice Calling Agent Telemetry</h3>
                </div>
                <span className="font-mono text-[11px] text-[#6A6D70]">{ticket.Z_AICallSessionID || 'N/A'}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
                <div>
                  <FieldLabel label="Detected Intent" odataName="Z_DetectedIntent" showTechnical={showTechNames} isExtension />
                  <div className="font-mono font-medium text-[#0854A0]">{ticket.Z_DetectedIntent || '—'}</div>
                </div>
                <div>
                  <FieldLabel label="AI Confidence" odataName="Z_AIConfidenceScore" showTechnical={showTechNames} isExtension />
                  <div className="font-semibold text-[#107E3E]">{ticket.Z_AIConfidenceScore ?? 0}%</div>
                </div>
                <div>
                  <FieldLabel label="Call Duration" odataName="Z_CallDurationSec" showTechnical={showTechNames} isExtension />
                  <div className="font-mono">{ticket.Z_CallDurationSec ? `${ticket.Z_CallDurationSec}s` : '—'}</div>
                </div>
                <div>
                  <FieldLabel label="Caller Sentiment" odataName="Z_CustomerSentiment" showTechnical={showTechNames} isExtension />
                  <StatusPill
                    label={ticket.Z_CustomerSentiment || 'NEUTRAL'}
                    semantic={
                      ticket.Z_CustomerSentiment === 'POSITIVE'
                        ? 'positive'
                        : ticket.Z_CustomerSentiment === 'CRITICAL'
                          ? 'negative'
                          : ticket.Z_CustomerSentiment === 'FRUSTRATED'
                            ? 'warning'
                            : 'neutral'
                    }
                  />
                </div>
              </div>

              <div>
                <FieldLabel label="AI Recommended Next Best Action" odataName="Z_NextBestAction" showTechnical={showTechNames} isExtension />
                <input
                  type="text"
                  value={form.Z_NextBestAction || ''}
                  onChange={(e) => setField('Z_NextBestAction', e.target.value)}
                  className="w-full text-[12px] border border-[#C6CDD4] rounded px-2.5 py-1.5 bg-[#F8FAFC]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FACET 2: INTERACTIONS & TIMELINE */}
      {activeFacet === 'interactions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white border border-[#D9D9D9] rounded p-4 h-fit">
            <h3 className="text-[13px] font-semibold text-[#32363A] mb-3">Log New Interaction / Note</h3>
            <form onSubmit={handleSubmitInteraction} className="space-y-3">
              <div>
                <label className="block text-[11px] text-[#6A6D70] mb-1">Interaction Type (TypeCode)</label>
                <select
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value)}
                  className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                >
                  <option value="10004">10004 — Customer Call / Interaction</option>
                  <option value="10011">10011 — Internal Expert Handoff Memo</option>
                  <option value="10008">10008 — Resolution / Closure Note</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#6A6D70] mb-1">Channel</label>
                <select
                  value={noteChannel}
                  onChange={(e) => setNoteChannel(e.target.value)}
                  className="w-full text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                >
                  <option value="Outbound Phone Call">Outbound Phone Call</option>
                  <option value="Inbound AI Voice Call">Inbound AI Voice Call</option>
                  <option value="Email Update">Email Update</option>
                  <option value="Internal Team Note">Internal Team Note</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#6A6D70] mb-1">Message / Call Notes</label>
                <textarea
                  rows={5}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Enter call notes, dispatch update, or internal expert handoff instructions..."
                  className="w-full text-[12px] border border-[#C6CDD4] rounded p-2.5 focus:outline-none focus:border-[#0A6ED1]"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0A6ED1] hover:bg-[#0854A0] text-white rounded text-[12px] font-medium cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Post to Ticket Timeline
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
            <h3 className="text-[13px] font-semibold text-[#32363A] border-b border-[#EBEEF2] pb-2">
              Chronological Interaction Feed ({ticket.ServiceRequestTextCollection?.length || 0})
            </h3>
            {(ticket.ServiceRequestTextCollection || []).length === 0 ? (
              <div className="py-8 text-center text-[#6A6D70]">No interactions logged yet.</div>
            ) : (
              <div className="space-y-3">
                {ticket.ServiceRequestTextCollection.map((item) => (
                  <div
                    key={item.ID}
                    className={`border rounded p-3.5 ${
                      item.TypeCode === '10011'
                        ? 'bg-[#FFFDF5] border-[#F6D2A8]'
                        : 'bg-[#F9FBFD] border-[#D9E6F2]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <StatusPill
                          label={item.TypeName}
                          semantic={item.TypeCode === '10011' ? 'warning' : item.TypeCode === '10008' ? 'positive' : 'info'}
                        />
                        <span className="text-[12px] font-semibold text-[#32363A]">{item.AuthorName}</span>
                        <span className="text-[11px] text-[#6A6D70]">via {item.Channel}</span>
                      </div>
                      <span className="text-[11px] text-[#6A6D70]">{formatDateTime(item.CreatedOn)}</span>
                    </div>
                    <p className="text-[12px] text-[#32363A] leading-relaxed">{item.Text}</p>

                    {item.Transcript && item.Transcript.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-[#E5E7EB]">
                        <div className="text-[11px] font-semibold text-[#0854A0] mb-1.5 flex items-center gap-1.5">
                          <Bot className="w-3.5 h-3.5" />
                          AI Voice Call Transcript
                        </div>
                        <div className="space-y-1.5 bg-white border border-[#E5E7EB] rounded p-2.5 max-h-[220px] overflow-y-auto">
                          {item.Transcript.map((line, idx) => (
                            <div key={idx} className="text-[11px] flex gap-2">
                              <span className="font-mono text-[#6A6D70] shrink-0">[{line.time}]</span>
                              <span
                                className={`font-semibold shrink-0 ${
                                  line.speaker.includes('AI') ? 'text-[#0A6ED1]' : 'text-[#107E3E]'
                                }`}
                              >
                                {line.speaker}:
                              </span>
                              <span className="text-[#32363A]">{line.text}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FACET 3: INVOLVED PARTIES */}
      {activeFacet === 'parties' && (
        <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold text-[#32363A]">Involved Parties (ServiceRequestParty)</h3>
              <p className="text-[11px] text-[#6A6D70]">
                Standard SAP C4C Party Determination Schema mapping Account, Ship-To Store, Caller Contact, Processor, and Expert Support Team.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#F2F4F7] border-b border-[#D9D9D9] text-[11px] text-[#515559] uppercase">
                  <th className="py-2 px-3">Role Code</th>
                  <th className="py-2 px-3">Party Role</th>
                  <th className="py-2 px-3">Party ID</th>
                  <th className="py-2 px-3">Name</th>
                  <th className="py-2 px-3">Phone</th>
                  <th className="py-2 px-3">Email</th>
                  <th className="py-2 px-3">Main</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBEEF2]">
                {(ticket.ServiceRequestParty || []).map((p, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-3 font-mono text-[#6A6D70]">{p.RoleCode}</td>
                    <td className="py-2 px-3 font-medium">{p.RoleName}</td>
                    <td className="py-2 px-3 font-mono text-[#0A6ED1]">{p.PartyID}</td>
                    <td className="py-2 px-3 font-medium text-[#32363A]">{p.PartyName}</td>
                    <td className="py-2 px-3 font-mono text-[11px]">{p.Phone || '—'}</td>
                    <td className="py-2 px-3 text-[11px]">{p.Email || '—'}</td>
                    <td className="py-2 px-3">{p.IsPrimary ? <StatusPill label="Primary" semantic="info" /> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newPartyName.trim()) return;
              await onAddParty(ticket.ID, {
                RoleCode: 'Z99',
                RoleName: newPartyRole,
                PartyName: newPartyName.trim(),
                Email: newPartyEmail.trim(),
              });
              setNewPartyName('');
              setNewPartyEmail('');
            }}
            className="pt-3 border-t border-[#EBEEF2] flex flex-wrap items-end gap-2"
          >
            <div>
              <label className="block text-[11px] text-[#6A6D70] mb-1">Role</label>
              <input
                type="text"
                value={newPartyRole}
                onChange={(e) => setNewPartyRole(e.target.value)}
                className="text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#6A6D70] mb-1">Stakeholder Name</label>
              <input
                type="text"
                value={newPartyName}
                onChange={(e) => setNewPartyName(e.target.value)}
                placeholder="e.g. Regional Franchise Director"
                className="text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#6A6D70] mb-1">Email</label>
              <input
                type="email"
                value={newPartyEmail}
                onChange={(e) => setNewPartyEmail(e.target.value)}
                placeholder="director@brand.com"
                className="text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#0A6ED1] text-white rounded text-[12px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Party
            </button>
          </form>
        </div>
      )}

      {/* FACET 4: ORDERS & COLD CHAIN */}
      {activeFacet === 'orders' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#D9D9D9] rounded p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBEEF2] pb-2 mb-3">
              <div>
                <h3 className="text-[13px] font-semibold text-[#32363A]">
                  Linked HAVI Order, Delivery & Cold Chain Telemetry
                </h3>
                <p className="text-[11px] text-[#6A6D70]">
                  Restaurant chains only see HAVI as their supplier; internal upstream supplier details are masked in customer-facing outputs.
                </p>
              </div>
              <button
                onClick={() => setCustomerViewMasked(!customerViewMasked)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                  customerViewMasked
                    ? 'bg-[#E5F3E8] text-[#107E3E] border-[#B2DFC0]'
                    : 'bg-[#FEF3E6] text-[#C65A00] border-[#F6D2A8]'
                }`}
              >
                {customerViewMasked ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {customerViewMasked
                  ? 'Customer-Facing View (Suppliers Masked)'
                  : 'Internal HAVI View (Supplier Refs Visible)'}
              </button>
            </div>

            {linkedOrder ? (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-[12px] bg-[#F8FAFC] p-3 rounded border border-[#E5E7EB] mb-4">
                <div>
                  <div className="text-[11px] text-[#6A6D70]">Order / Delivery</div>
                  <div className="font-mono font-semibold text-[#0A6ED1]">{linkedOrder.OrderID}</div>
                  <div className="font-mono text-[11px]">{linkedOrder.DeliveryID}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6A6D70]">Route & Driver</div>
                  <div className="font-medium">{linkedOrder.RouteID} ({linkedOrder.TruckPlate})</div>
                  <div className="text-[11px] text-[#6A6D70]">{linkedOrder.DriverName}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6A6D70]">Window & Status</div>
                  <div className="font-medium">{linkedOrder.ScheduledWindow}</div>
                  <div className="text-[11px] text-[#6A6D70]">{linkedOrder.DeliveryStatus}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6A6D70]">Cold Chain Avg</div>
                  <div className="font-mono text-[11px]">
                    Frozen: {linkedOrder.ColdChainSummary.FrozenAvgC ?? 'N/A'}°C | Chilled: {linkedOrder.ColdChainSummary.ChilledAvgC ?? 'N/A'}°C
                  </div>
                  <StatusPill
                    label={linkedOrder.ColdChainSummary.Compliance}
                    semantic={linkedOrder.ColdChainSummary.Compliance.includes('BREACH') ? 'negative' : 'positive'}
                  />
                </div>
                <div>
                  <div className="text-[11px] text-[#6A6D70]">Order Value</div>
                  <div className="font-mono font-semibold">${linkedOrder.TotalAmount.toFixed(2)}</div>
                  <div className="text-[11px] text-[#6A6D70]">DC: {linkedOrder.DC}</div>
                </div>
              </div>
            ) : (
              <div className="text-[12px] text-[#6A6D70] mb-3">
                No linked HAVI ERP order loaded ({ticket.Z_RelatedOrderID || 'None'}).
              </div>
            )}

            <h4 className="text-[12px] font-semibold text-[#32363A] mb-2">
              Affected Ticket Line Items (ServiceRequestItem)
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="bg-[#F2F4F7] border-b border-[#D9D9D9] text-[11px] text-[#515559] uppercase">
                    <th className="py-2 px-3">Line</th>
                    <th className="py-2 px-3">HAVI SKU</th>
                    <th className="py-2 px-3">Product Description</th>
                    <th className="py-2 px-3">Temp Zone</th>
                    <th className="py-2 px-3">Ordered</th>
                    <th className="py-2 px-3">Delivered</th>
                    <th className="py-2 px-3">Affected</th>
                    <th className="py-2 px-3">Claim ($)</th>
                    <th className="py-2 px-3">Lot #</th>
                    <th className="py-2 px-3">Supplier Ref</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBEEF2]">
                  {(ticket.ServiceRequestItem || []).length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-6 text-center text-[#6A6D70]">
                        No product line items attached to this ticket.
                      </td>
                    </tr>
                  ) : (
                    ticket.ServiceRequestItem.map((it) => (
                      <tr key={it.LineID}>
                        <td className="py-2 px-3 font-mono">{it.LineID}</td>
                        <td className="py-2 px-3 font-mono font-semibold text-[#0A6ED1]">{it.SKU}</td>
                        <td className="py-2 px-3 font-medium">{it.Description}</td>
                        <td className="py-2 px-3">{it.TempZone}</td>
                        <td className="py-2 px-3 font-mono">{it.OrderedQty}</td>
                        <td className="py-2 px-3 font-mono">{it.DeliveredQty}</td>
                        <td className="py-2 px-3 font-mono font-semibold text-[#BB0000]">{it.AffectedQty}</td>
                        <td className="py-2 px-3 font-mono">${it.ClaimAmount.toFixed(2)}</td>
                        <td className="py-2 px-3 font-mono">{it.LotNumber}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">
                          {customerViewMasked ? (
                            <span className="text-[#107E3E] italic">HAVI Fulfilled (Masked)</span>
                          ) : (
                            <span className="text-[#C65A00]">{it.InternalSupplier}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* FACET 5: SLA & MILESTONES */}
      {activeFacet === 'sla' && (
        <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EBEEF2] pb-2">
            <div>
              <h3 className="text-[13px] font-semibold text-[#32363A]">Service Level Agreement (ServiceTerms)</h3>
              <div className="text-[11px] text-[#6A6D70]">
                SLA Profile: <strong className="font-mono">{ticket.ServiceLevelObjectiveID}</strong>
              </div>
            </div>
            <StatusPill
              label={ticket.SLAComplianceStatus}
              semantic={
                ticket.SLAComplianceStatus === 'Met'
                  ? 'positive'
                  : ticket.SLAComplianceStatus.includes('Warning')
                    ? 'warning'
                    : 'info'
              }
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-[#E5E7EB] rounded p-3.5 bg-[#F8FAFC]">
              <div className="text-[12px] font-semibold text-[#32363A]">Milestone 1: Initial Response</div>
              <div className="text-[11px] text-[#6A6D70] mt-1">
                Due: <strong>{formatDateTime(ticket.InitialResponseDueDateTime)}</strong>
              </div>
              <div className="text-[11px] text-[#107E3E] mt-0.5">
                Actual: <strong>{formatDateTime(ticket.InitialResponseActualDateTime)}</strong>
              </div>
              <div className="mt-2 h-2 bg-[#E5E7EB] rounded-full overflow-hidden">
                <div className="h-full bg-[#107E3E] w-full" />
              </div>
            </div>

            <div className="border border-[#E5E7EB] rounded p-3.5 bg-[#F8FAFC]">
              <div className="text-[12px] font-semibold text-[#32363A]">Milestone 2: Completion / Resolution</div>
              <div className="text-[11px] text-[#6A6D70] mt-1">
                Due: <strong>{formatDateTime(ticket.ResolutionDueDateTime)}</strong>
              </div>
              <div className="text-[11px] text-[#32363A] mt-0.5">
                Actual: <strong>{formatDateTime(ticket.ResolutionActualDateTime)}</strong>
              </div>
              <div className="mt-2 h-2 bg-[#E5E7EB] rounded-full overflow-hidden">
                <div
                  className={`h-full ${
                    ticket.ResolutionActualDateTime
                      ? 'bg-[#107E3E] w-full'
                      : ticket.SLAComplianceStatus.includes('Warning')
                        ? 'bg-[#E9730C] w-4/5'
                        : 'bg-[#0A6ED1] w-1/2'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FACET 6: RELATED TRANSACTIONS */}
      {activeFacet === 'related' && (
        <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBEEF2] pb-2">
            <div>
              <h3 className="text-[13px] font-semibold text-[#32363A]">
                Related & Follow-Up Documents (BusinessTransactionDocumentReference)
              </h3>
              <p className="text-[11px] text-[#6A6D70]">
                Predecessor orders/deliveries and follow-up Credit Memos, Hotshot Dispatches, or Quality Notifications.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  onAddFollowUp(ticket.ID, {
                    DocType: 'SAP Credit Memo Request',
                    DocID: `CM-${Math.floor(9000000 + Math.random() * 999999)}`,
                    Status: 'Pending Finance Approval',
                  })
                }
                className="px-2.5 py-1 text-[11px] bg-[#EBF4FD] text-[#0A6ED1] border border-[#B5D6F6] rounded font-medium cursor-pointer"
              >
                + Create Credit Memo
              </button>
              <button
                onClick={() =>
                  onAddFollowUp(ticket.ID, {
                    DocType: 'Hotshot Rescue Dispatch',
                    DocID: `HS-${Math.floor(1000 + Math.random() * 8999)}`,
                    Status: 'Dispatched from DC',
                  })
                }
                className="px-2.5 py-1 text-[11px] bg-[#FEF3E6] text-[#C65A00] border border-[#F6D2A8] rounded font-medium cursor-pointer"
              >
                + Trigger Hotshot Dispatch
              </button>
              <button
                onClick={() =>
                  onAddFollowUp(ticket.ID, {
                    DocType: 'QM Quality Notification',
                    DocID: `QM-${Math.floor(770000 + Math.random() * 9999)}`,
                    Status: 'Open QA Review',
                  })
                }
                className="px-2.5 py-1 text-[11px] bg-[#FDE8E8] text-[#BB0000] border border-[#F5B8B8] rounded font-medium cursor-pointer"
              >
                + Create QM Hold
              </button>
            </div>
          </div>

          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#F2F4F7] border-b border-[#D9D9D9] text-[11px] text-[#515559] uppercase">
                <th className="py-2 px-3">Relationship</th>
                <th className="py-2 px-3">Document Type</th>
                <th className="py-2 px-3">Document ID</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Created On</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBEEF2]">
              {(ticket.BusinessTransactionDocumentReference || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#6A6D70]">
                    No related documents linked.
                  </td>
                </tr>
              ) : (
                ticket.BusinessTransactionDocumentReference.map((d, i) => (
                  <tr key={i}>
                    <td className="py-2 px-3">
                      <StatusPill label={d.Relationship} semantic={d.Relationship === 'Follow-Up' ? 'info' : 'neutral'} />
                    </td>
                    <td className="py-2 px-3 font-medium">{d.DocType}</td>
                    <td className="py-2 px-3 font-mono font-semibold text-[#0A6ED1]">{d.DocID}</td>
                    <td className="py-2 px-3">{d.Status}</td>
                    <td className="py-2 px-3 text-[#6A6D70]">{formatDateTime(d.CreatedOn)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* FACET 7: ATTACHMENTS */}
      {activeFacet === 'attachments' && (
        <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBEEF2] pb-2">
            <h3 className="text-[13px] font-semibold text-[#32363A]">
              Attachments (Call Audio, PODs, Temp Logs, Photos)
            </h3>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newAttName.trim()) return;
              await onAddAttachment(ticket.ID, {
                Name: newAttName.trim(),
                Category: newAttCat,
                Size: '245 KB',
              });
              setNewAttName('');
            }}
            className="flex flex-wrap items-end gap-2"
          >
            <div>
              <label className="block text-[11px] text-[#6A6D70] mb-1">Mock File Name</label>
              <input
                type="text"
                value={newAttName}
                onChange={(e) => setNewAttName(e.target.value)}
                placeholder="e.g. damaged_pallet_photo.jpg"
                className="text-[12px] border border-[#C6CDD4] rounded px-2.5 py-1.5 min-w-[220px]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#6A6D70] mb-1">Category</label>
              <select
                value={newAttCat}
                onChange={(e) => setNewAttCat(e.target.value)}
                className="text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                <option value="POD / Photo Evidence">POD / Photo Evidence</option>
                <option value="Call Audio">Call Audio (.wav)</option>
                <option value="IoT Temp Log">IoT Temp Log (.csv)</option>
                <option value="Invoice / Credit Doc">Invoice / Credit Doc</option>
              </select>
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 bg-[#0A6ED1] text-white rounded text-[12px] font-medium cursor-pointer"
            >
              + Attach File
            </button>
          </form>

          <div className="divide-y divide-[#EBEEF2] border border-[#E5E7EB] rounded">
            {(ticket.ServiceRequestAttachmentFolder || []).length === 0 ? (
              <div className="p-6 text-center text-[#6A6D70]">No attachments uploaded.</div>
            ) : (
              ticket.ServiceRequestAttachmentFolder.map((att) => (
                <div key={att.ID} className="p-3 flex items-center justify-between text-[12px]">
                  <div className="flex items-center gap-2.5">
                    <Paperclip className="w-4 h-4 text-[#0A6ED1]" />
                    <div>
                      <div className="font-mono font-medium text-[#0A6ED1]">{att.Name}</div>
                      <div className="text-[11px] text-[#6A6D70]">
                        {att.Category} · {att.Size} · Uploaded by {att.UploadedBy}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] text-[#6A6D70]">{formatDateTime(att.UploadedOn)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* FACET 8: CHANGES & ODATA JSON */}
      {activeFacet === 'changes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 bg-white border border-[#D9D9D9] rounded p-4">
            <h3 className="text-[13px] font-semibold text-[#32363A] border-b border-[#EBEEF2] pb-2 mb-3">
              Field-Level Audit History (Changes)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#F2F4F7] border-b border-[#D9D9D9] text-[#515559] uppercase">
                    <th className="py-2 px-2">Timestamp</th>
                    <th className="py-2 px-2">Changed By</th>
                    <th className="py-2 px-2">Origin</th>
                    <th className="py-2 px-2">Attribute</th>
                    <th className="py-2 px-2">Old → New</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBEEF2]">
                  {(ticket.ChangeHistory || []).map((c, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-2 whitespace-nowrap text-[#6A6D70]">{formatDateTime(c.ChangedOn)}</td>
                      <td className="py-2 px-2 font-medium">{c.ChangedBy}</td>
                      <td className="py-2 px-2">
                        <StatusPill label={c.Origin} semantic="info" />
                      </td>
                      <td className="py-2 px-2 font-mono">{c.Field}</td>
                      <td className="py-2 px-2">
                        <span className="text-[#6A6D70]">{c.OldValue}</span> →{' '}
                        <span className="font-medium text-[#32363A]">{c.NewValue}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-[#D9D9D9] rounded p-4">
            <div className="flex items-center justify-between border-b border-[#EBEEF2] pb-2 mb-3">
              <div>
                <h3 className="text-[13px] font-semibold text-[#32363A]">SAP C4C OData Entity Payload (JSON)</h3>
                <div className="text-[11px] font-mono text-[#6A6D70]">
                  GET /sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection('{ticket.ID}')
                </div>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify({ d: { results: ticket } }, null, 2));
                  setCopiedJson(true);
                  setTimeout(() => setCopiedJson(false), 1800);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[#C6CDD4] rounded hover:bg-[#EFF4F9] cursor-pointer"
              >
                {copiedJson ? <Check className="w-3.5 h-3.5 text-[#107E3E]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedJson ? 'Copied' : 'Copy JSON'}
              </button>
            </div>
            <pre className="text-[11px] font-mono bg-[#1E293B] text-[#E2E8F0] p-3 rounded overflow-auto max-h-[480px]">
              {JSON.stringify({ d: { results: ticket } }, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
