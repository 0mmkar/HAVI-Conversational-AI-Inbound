import React from 'react';
import {
  PhoneCall,
  Bot,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  Snowflake,
  Server,
  Plus,
  Users,
} from 'lucide-react';
import { ServiceRequest, ApiLog, ExpertTeam } from '../types';
import { StatusPill, getPrioritySemantic, getScopeMeta, formatDateTime } from './StatusPill';

interface HomeDashboardProps {
  tickets: ServiceRequest[];
  apiLogs: ApiLog[];
  expertTeams: ExpertTeam[];
  onOpenTicket: (id: string) => void;
  onNavigate: (tab: string) => void;
  onOpenQuickCreate: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  tickets,
  apiLogs,
  expertTeams,
  onOpenTicket,
  onNavigate,
  onOpenQuickCreate,
}) => {
  const total = tickets.length;
  const openOrInProcess = tickets.filter((t) => ['1', '2', '3'].includes(t.ServiceRequestLifeCycleStatusCode)).length;
  const l1Resolved = tickets.filter((t) => t.Z_ScopeClassification === 'L1_CS_IN_SCOPE').length;
  const expertRouted = tickets.filter((t) => t.Z_ScopeClassification !== 'L1_CS_IN_SCOPE').length;
  const coldChainCrit = tickets.filter((t) => t.Z_ColdChainExcursionFlag || t.ServicePriorityCode === '1').length;
  const l1Pct = total ? Math.round((l1Resolved / total) * 100) : 0;

  const urgentTickets = tickets
    .filter((t) => ['1', '2'].includes(t.ServicePriorityCode) && !['4', '5'].includes(t.ServiceRequestLifeCycleStatusCode))
    .slice(0, 5);

  // Breakdown by Support Team
  const teamCounts = expertTeams.map((team) => ({
    ...team,
    count: tickets.filter((t) => t.ServiceSupportTeamPartyID === team.id).length,
  }));

  return (
    <div className="space-y-4">
      {/* SAP Fiori Launchpad Greeting Banner */}
      <div className="bg-white border border-[#D9D9D9] rounded p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[18px] font-semibold text-[#32363A]">HAVI Service Cloud — Operations Cockpit</h1>
            <StatusPill label="POC Mock Tenant: HAVI-C4C-SANDBOX" semantic="info" />
          </div>
          <p className="text-[12px] text-[#6A6D70] mt-1">
            Unified SAP C4C Service Request hub for restaurant chain incoming calls: L1 AI Voice Agent resolution vs. domain expert team routing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('agent-desktop')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A6ED1] hover:bg-[#0854A0] text-white rounded text-[12px] font-medium cursor-pointer"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            Simulate AI Call (CTI)
          </button>
          <button
            onClick={onOpenQuickCreate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#F5F7FA] text-[#0A6ED1] border border-[#0A6ED1] rounded text-[12px] font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Quick Create Ticket
          </button>
        </div>
      </div>

      {/* KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div
          onClick={() => onNavigate('tickets')}
          className="bg-white border border-[#D9D9D9] hover:border-[#0A6ED1] rounded p-3.5 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between text-[11px] text-[#6A6D70] font-medium">
            <span>TOTAL SERVICE REQUESTS</span>
            <CheckCircle2 className="w-4 h-4 text-[#0A6ED1]" />
          </div>
          <div className="text-[26px] font-semibold text-[#32363A] mt-1">{total}</div>
          <div className="text-[11px] text-[#6A6D70] mt-1">{openOrInProcess} active open / in-process</div>
        </div>

        <div className="bg-white border border-[#D9D9D9] rounded p-3.5">
          <div className="flex items-center justify-between text-[11px] text-[#6A6D70] font-medium">
            <span>AI VOICE L1 IN-SCOPE</span>
            <Bot className="w-4 h-4 text-[#107E3E]" />
          </div>
          <div className="text-[26px] font-semibold text-[#107E3E] mt-1">{l1Pct}%</div>
          <div className="text-[11px] text-[#6A6D70] mt-1">
            {l1Resolved} of {total} tickets handled at L1
          </div>
        </div>

        <div
          onClick={() => onNavigate('routing')}
          className="bg-white border border-[#D9D9D9] hover:border-[#0A6ED1] rounded p-3.5 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between text-[11px] text-[#6A6D70] font-medium">
            <span>EXPERT TEAM ROUTED</span>
            <Users className="w-4 h-4 text-[#E9730C]" />
          </div>
          <div className="text-[26px] font-semibold text-[#C65A00] mt-1">{expertRouted}</div>
          <div className="text-[11px] text-[#6A6D70] mt-1">QA, Dispatch, Allocation, Claims, EDI</div>
        </div>

        <div className="bg-white border border-[#D9D9D9] rounded p-3.5">
          <div className="flex items-center justify-between text-[11px] text-[#6A6D70] font-medium">
            <span>CRITICAL / COLD CHAIN</span>
            <Snowflake className="w-4 h-4 text-[#BB0000]" />
          </div>
          <div className="text-[26px] font-semibold text-[#BB0000] mt-1">{coldChainCrit}</div>
          <div className="text-[11px] text-[#6A6D70] mt-1">Immediate priority / HACCP risk</div>
        </div>

        <div
          onClick={() => onNavigate('api-explorer')}
          className="bg-white border border-[#D9D9D9] hover:border-[#0A6ED1] rounded p-3.5 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between text-[11px] text-[#6A6D70] font-medium">
            <span>ODATA API CALLS LOGGED</span>
            <Server className="w-4 h-4 text-[#354A5F]" />
          </div>
          <div className="text-[26px] font-semibold text-[#354A5F] mt-1">{apiLogs.length}</div>
          <div className="text-[11px] text-[#0A6ED1] mt-1 flex items-center gap-1">
            Inspect C4C OData Endpoints <ArrowRight className="w-3 h-3" />
          </div>
        </div>
      </div>

      {/* Main 2-Column Cockpit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: High Priority & SLA Watchlist */}
        <div className="lg:col-span-7 bg-white border border-[#D9D9D9] rounded">
          <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#E9730C]" />
              <h2 className="text-[14px] font-semibold text-[#32363A]">Active Escalations & High-Priority Queue</h2>
            </div>
            <button
              onClick={() => onNavigate('tickets')}
              className="text-[12px] text-[#0A6ED1] hover:underline font-medium cursor-pointer"
            >
              View All Tickets →
            </button>
          </div>
          <div className="divide-y divide-[#EBEEF2]">
            {urgentTickets.length === 0 ? (
              <div className="p-6 text-center text-[#6A6D70]">No active urgent or immediate tickets.</div>
            ) : (
              urgentTickets.map((t) => {
                const scopeMeta = getScopeMeta(t.Z_ScopeClassification);
                return (
                  <div
                    key={t.ID}
                    onClick={() => onOpenTicket(t.ID)}
                    className="p-3.5 hover:bg-[#F5F9FD] cursor-pointer transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[12px] font-semibold text-[#0A6ED1]">{t.ID}</span>
                          <StatusPill label={t.ServicePriorityCodeText} semantic={getPrioritySemantic(t.ServicePriorityCode)} dot />
                          <StatusPill label={scopeMeta.label} semantic={scopeMeta.semantic} />
                          {t.Z_ColdChainExcursionFlag && (
                            <StatusPill label={`Cold Chain ${t.Z_RecordedTempC}°C`} semantic="negative" />
                          )}
                        </div>
                        <div className="text-[13px] font-medium text-[#32363A] mt-1 truncate">{t.Name}</div>
                        <div className="text-[11px] text-[#6A6D70] mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>Store: <strong>{t.Z_StoreNumber}</strong> ({t.Z_RestaurantBrand})</span>
                          <span>Team: <strong>{t.ServiceSupportTeamPartyName}</strong></span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Due: {formatDateTime(t.ResolutionDueDateTime)}
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#9AA5B1] shrink-0 mt-1" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Team Distribution + Live OData API Feed */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#D9D9D9] rounded">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#32363A]">Ticket Distribution by Support Team</h2>
              <button
                onClick={() => onNavigate('routing')}
                className="text-[12px] text-[#0A6ED1] hover:underline font-medium cursor-pointer"
              >
                Routing Rules
              </button>
            </div>
            <div className="p-4 space-y-2.5">
              {teamCounts.map((team) => {
                const pct = total ? Math.round((team.count / total) * 100) : 0;
                return (
                  <div key={team.id}>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-medium text-[#32363A] truncate pr-2">{team.name}</span>
                      <span className="text-[#6A6D70] font-mono shrink-0">{team.count} ({pct}%)</span>
                    </div>
                    <div className="w-full h-2 bg-[#EFF4F9] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          team.scopeType === 'L1_CS_IN_SCOPE'
                            ? 'bg-[#107E3E]'
                            : team.scopeType === 'L3_CRITICAL_ESCALATION'
                              ? 'bg-[#BB0000]'
                              : 'bg-[#0A6ED1]'
                        }`}
                        style={{ width: `${Math.max(pct, team.count > 0 ? 6 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#D9D9D9] rounded">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#32363A]">Live Integration Feed (OData / CTI)</h2>
              <button
                onClick={() => onNavigate('api-explorer')}
                className="text-[12px] text-[#0A6ED1] hover:underline font-medium cursor-pointer"
              >
                API Playground
              </button>
            </div>
            <div className="divide-y divide-[#EBEEF2] max-h-[210px] overflow-y-auto">
              {apiLogs.slice(0, 6).map((log) => (
                <div key={log.ID} className="px-4 py-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono font-semibold text-[10px] ${
                          log.Method === 'POST'
                            ? 'bg-[#E5F3E8] text-[#107E3E]'
                            : log.Method === 'PATCH'
                              ? 'bg-[#FEF3E6] text-[#C65A00]'
                              : 'bg-[#EBF4FD] text-[#0A6ED1]'
                        }`}
                      >
                        {log.Method}
                      </span>
                      <span className="font-mono text-[#32363A]">{log.Status}</span>
                      <span className="text-[#6A6D70]">by {log.Actor}</span>
                    </div>
                    <span className="text-[#6A6D70]">{formatDateTime(log.Timestamp)}</span>
                  </div>
                  <div className="text-[#32363A] mt-0.5 truncate">{log.Summary}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
