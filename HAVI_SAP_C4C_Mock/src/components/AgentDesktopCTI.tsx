import React, { useState } from 'react';
import {
  PhoneCall,
  Bot,
  ArrowRight,
  Snowflake,
  DollarSign,
  Truck,
  CheckCircle2,
  Radio,
  UserCheck,
} from 'lucide-react';
import { Account, HaviOrder, ServiceRequest } from '../types';
import { StatusPill, getScopeMeta, getPrioritySemantic, formatDateTime } from './StatusPill';

interface AgentDesktopCTIProps {
  accounts: Account[];
  orders: HaviOrder[];
  tickets: ServiceRequest[];
  onSimulateCall: (payload: { scenarioKey?: string; existingTicketId?: string }) => Promise<ServiceRequest | null>;
  onOpenTicket: (id: string) => void;
}

export const AgentDesktopCTI: React.FC<AgentDesktopCTIProps> = ({
  accounts,
  orders,
  tickets,
  onSimulateCall,
  onOpenTicket,
}) => {
  const [selectedStoreId, setSelectedStoreId] = useState('SBUX-CA-1142');
  const [simulating, setSimulating] = useState(false);
  const [lastResult, setLastResult] = useState<ServiceRequest | null>(null);
  const [followUpTicketId, setFollowUpTicketId] = useState(tickets[0]?.ID || '');

  const allStores = accounts.flatMap((a) =>
    a.Stores.map((s) => ({ ...s, AccountID: a.AccountID, AccountName: a.Name, Brand: a.Brand, Tier: a.Tier, PrimaryDC: a.PrimaryDC }))
  );
  const activeStore = allStores.find((s) => s.StoreID === selectedStoreId) || allStores[0];
  const storeOrders = orders.filter((o) => o.StoreID === activeStore?.StoreID);
  const storeTickets = tickets.filter((t) => t.Z_StoreNumber === activeStore?.StoreID);

  const runScenario = async (scenarioKey: string) => {
    setSimulating(true);
    try {
      const res = await onSimulateCall({ scenarioKey });
      if (res) {
        setLastResult(res);
        setSelectedStoreId(res.Z_StoreNumber || selectedStoreId);
      }
    } finally {
      setSimulating(false);
    }
  };

  const runFollowUp = async () => {
    if (!followUpTicketId) return;
    setSimulating(true);
    try {
      const res = await onSimulateCall({ existingTicketId: followUpTicketId });
      if (res) {
        setLastResult(res);
        setSelectedStoreId(res.Z_StoreNumber || selectedStoreId);
      }
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#D9D9D9] rounded p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#107E3E] animate-pulse" />
            <h1 className="text-[16px] font-semibold text-[#32363A]">
              SAP C4C Agent Desktop — Live Activity & CTI Voice AI Simulator
            </h1>
          </div>
          <p className="text-[12px] text-[#6A6D70] mt-0.5">
            Simulate incoming restaurant calls to demonstrate real-time CTI screen-pop, caller identification, AI Voice resolution vs. expert routing, and automatic SAP C4C Service Request creation/updating.
          </p>
        </div>
      </div>

      {/* 3-Column SAP Agent Desktop Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT COLUMN: CTI Telephony & Voice AI Simulator */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#D9D9D9] rounded overflow-hidden">
            <div className="bg-[#354A5F] text-white px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-[#7CC4FA]" />
                <span className="text-[13px] font-semibold">CTI Softphone / AI Voice Bridge</span>
              </div>
              <StatusPill label="CTI Ready" semantic="positive" />
            </div>

            <div className="p-4 space-y-3">
              <div className="text-[11px] font-semibold text-[#515559] uppercase">
                Trigger Live AI Voice Call Scenario
              </div>

              <button
                disabled={simulating}
                onClick={() => runScenario('eta_l1')}
                className="w-full text-left p-3 border border-[#B2DFC0] bg-[#F2FBF5] hover:bg-[#E5F3E8] rounded cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#107E3E] flex items-center gap-1.5">
                    <Truck className="w-4 h-4" /> Scenario 1: L1 Delivery ETA Check
                  </span>
                  <StatusPill label="AI Auto-Resolve" semantic="positive" />
                </div>
                <p className="text-[11px] text-[#515559] mt-1">
                  KFC #0305 calls about truck RT-SE-03. AI checks ERP ETA, answers store, creates & closes SR automatically.
                </p>
              </button>

              <button
                disabled={simulating}
                onClick={() => runScenario('cold_chain_crit')}
                className="w-full text-left p-3 border border-[#F5B8B8] bg-[#FFF5F5] hover:bg-[#FDE8E8] rounded cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#BB0000] flex items-center gap-1.5">
                    <Snowflake className="w-4 h-4" /> Scenario 2: L3 Cold Chain Excursion
                  </span>
                  <StatusPill label="Escalate QA" semantic="negative" />
                </div>
                <p className="text-[11px] text-[#515559] mt-1">
                  BK #0884 reports thawed patties (-4.2°C). AI flags HACCP breach & routes immediately to Cold Chain QA.
                </p>
              </button>

              <button
                disabled={simulating}
                onClick={() => runScenario('claim_high_fin')}
                className="w-full text-left p-3 border border-[#F6D2A8] bg-[#FFF9F2] hover:bg-[#FEF3E6] rounded cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#C65A00] flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4" /> Scenario 3: L2 Pricing Dispute ($640)
                  </span>
                  <StatusPill label="Route Finance" semantic="warning" />
                </div>
                <p className="text-[11px] text-[#515559] mt-1">
                  McDonald's #0412 disputes $640 surcharge (&gt;$250 limit). AI logs SR & routes to Finance Claims Team.
                </p>
              </button>

              <div className="pt-3 border-t border-[#EBEEF2] space-y-2">
                <div className="text-[11px] font-semibold text-[#515559] uppercase">
                  Scenario 4: Update Existing SR (Repeat Call)
                </div>
                <div className="flex gap-2">
                  <select
                    value={followUpTicketId}
                    onChange={(e) => setFollowUpTicketId(e.target.value)}
                    className="flex-1 text-[12px] border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
                  >
                    {tickets.map((t) => (
                      <option key={t.ID} value={t.ID}>
                        {t.ID} — {t.Z_StoreNumber} ({t.ServiceRequestUserLifeCycleStatusCodeText})
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={simulating}
                    onClick={runFollowUp}
                    className="px-3 py-1.5 bg-[#0A6ED1] hover:bg-[#0854A0] text-white rounded text-[12px] font-medium cursor-pointer shrink-0"
                  >
                    Update SR
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* CENTER COLUMN: Screen-Pop Customer Hub */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#EBEEF2] pb-2">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#0A6ED1]" />
                <h2 className="text-[13px] font-semibold text-[#32363A]">Caller Screen-Pop (Customer Hub)</h2>
              </div>
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="text-[11px] border border-[#C6CDD4] rounded px-2 py-1 bg-white"
              >
                {allStores.map((s) => (
                  <option key={s.StoreID} value={s.StoreID}>
                    {s.StoreID} ({s.Brand})
                  </option>
                ))}
              </select>
            </div>

            {activeStore && (
              <div className="space-y-3 text-[12px]">
                <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded p-3">
                  <div className="text-[14px] font-semibold text-[#32363A]">{activeStore.StoreName}</div>
                  <div className="text-[11px] text-[#6A6D70]">{activeStore.AccountName} · {activeStore.Tier}</div>
                  <div className="grid grid-cols-2 gap-2 mt-2 text-[11px]">
                    <div>
                      <span className="text-[#6A6D70]">Caller Contact:</span>{' '}
                      <strong>{activeStore.PrimaryContactName}</strong>
                    </div>
                    <div>
                      <span className="text-[#6A6D70]">ANI Phone:</span>{' '}
                      <strong className="font-mono">{activeStore.PrimaryContactPhone}</strong>
                    </div>
                    <div>
                      <span className="text-[#6A6D70]">Delivery Window:</span>{' '}
                      <strong>{activeStore.DeliveryWindow}</strong>
                    </div>
                    <div>
                      <span className="text-[#6A6D70]">Order Cutoff:</span>{' '}
                      <strong>{activeStore.CutoffTime}</strong>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-[#515559] uppercase mb-1.5">
                    Recent Store Orders ({storeOrders.length})
                  </div>
                  <div className="space-y-1.5">
                    {storeOrders.map((o) => (
                      <div key={o.OrderID} className="p-2 border border-[#E5E7EB] rounded text-[11px] flex justify-between items-center">
                        <div>
                          <span className="font-mono font-semibold text-[#0A6ED1]">{o.OrderID}</span> ·{' '}
                          <span>{o.DeliveryID}</span>
                          <div className="text-[#6A6D70]">{o.DeliveryStatus}</div>
                        </div>
                        <span className="font-mono font-medium">${o.TotalAmount.toFixed(0)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-[#515559] uppercase mb-1.5">
                    Store Ticket History ({storeTickets.length})
                  </div>
                  <div className="space-y-1.5 max-h-[180px] overflow-y-auto">
                    {storeTickets.map((t) => (
                      <div
                        key={t.ID}
                        onClick={() => onOpenTicket(t.ID)}
                        className="p-2 border border-[#E5E7EB] hover:border-[#0A6ED1] rounded text-[11px] cursor-pointer"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-[#0A6ED1]">{t.ID}</span>
                          <span className="text-[#6A6D70]">{formatDateTime(t.CreationDateTime)}</span>
                        </div>
                        <div className="text-[#32363A] truncate mt-0.5">{t.Name}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Resulting SAP C4C Ticket Preview */}
        <div className="lg:col-span-4">
          <div className="bg-white border border-[#D9D9D9] rounded p-4 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 border-b border-[#EBEEF2] pb-2 mb-3">
                <Bot className="w-4 h-4 text-[#0A6ED1]" />
                <h2 className="text-[13px] font-semibold text-[#32363A]">Live C4C Service Request Output</h2>
              </div>

              {!lastResult ? (
                <div className="py-16 text-center text-[#6A6D70] text-[12px]">
                  Click any CTI Call Scenario on the left to watch the AI Calling Agent identify the store, evaluate CS scope, and create or update a live SAP C4C Service Request here.
                </div>
              ) : (
                <div className="space-y-3 text-[12px]">
                  <div className="p-3 bg-[#E5F3E8] border border-[#B2DFC0] rounded flex items-center gap-2 text-[#107E3E]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      <strong>{lastResult.ID}</strong> synced to SAP C4C via OData API!
                    </span>
                  </div>

                  <div>
                    <div className="text-[11px] text-[#6A6D70]">Ticket Subject</div>
                    <div className="font-semibold text-[#32363A]">{lastResult.Name}</div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <StatusPill
                      label={lastResult.ServiceRequestUserLifeCycleStatusCodeText}
                      semantic="info"
                    />
                    <StatusPill
                      label={lastResult.ServicePriorityCodeText}
                      semantic={getPrioritySemantic(lastResult.ServicePriorityCode)}
                    />
                    <StatusPill
                      label={getScopeMeta(lastResult.Z_ScopeClassification).label}
                      semantic={getScopeMeta(lastResult.Z_ScopeClassification).semantic}
                    />
                  </div>

                  <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded p-2.5 space-y-1.5 text-[11px]">
                    <div>
                      <span className="text-[#6A6D70]">Assigned Team:</span>{' '}
                      <strong>{lastResult.ServiceSupportTeamPartyName}</strong>
                    </div>
                    <div>
                      <span className="text-[#6A6D70]">Detected Intent:</span>{' '}
                      <code className="font-mono text-[#0854A0]">{lastResult.Z_DetectedIntent}</code> ({lastResult.Z_AIConfidenceScore}%)
                    </div>
                    <div>
                      <span className="text-[#6A6D70]">Rationale:</span> {lastResult.Z_RoutingReason}
                    </div>
                  </div>

                  {lastResult.ServiceRequestTextCollection?.[0]?.Transcript && (
                    <div>
                      <div className="text-[11px] font-semibold text-[#515559] mb-1">Captured Voice Transcript</div>
                      <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded p-2 space-y-1 max-h-[160px] overflow-y-auto text-[11px]">
                        {lastResult.ServiceRequestTextCollection[0].Transcript.map((l, i) => (
                          <div key={i}>
                            <strong className={l.speaker.includes('AI') ? 'text-[#0A6ED1]' : 'text-[#107E3E]'}>
                              {l.speaker}:
                            </strong>{' '}
                            {l.text}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {lastResult && (
              <button
                onClick={() => onOpenTicket(lastResult.ID)}
                className="mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0A6ED1] hover:bg-[#0854A0] text-white rounded text-[12px] font-medium cursor-pointer"
              >
                Open Full Ticket {lastResult.ID} in SAP C4C <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
