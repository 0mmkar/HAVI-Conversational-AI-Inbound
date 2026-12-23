import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Download,
  Bot,
  Phone,
  Monitor,
  Snowflake,
  RefreshCw,
  Filter,
} from 'lucide-react';
import { ServiceRequest } from '../types';
import {
  StatusPill,
  getPrioritySemantic,
  getStatusSemantic,
  getScopeMeta,
  formatDateTime,
} from './StatusPill';

interface TicketsOWLProps {
  tickets: ServiceRequest[];
  onOpenTicket: (id: string) => void;
  onOpenQuickCreate: () => void;
  onRefresh: () => void;
}

const QUERIES = [
  { id: 'ALL', label: 'All Service Requests' },
  { id: 'OPEN', label: 'Open & In Process' },
  { id: 'L1_AI', label: 'AI Agent Handled (L1 Scope)' },
  { id: 'EXPERT', label: 'Routed to Expert Teams (L2/L3)' },
  { id: 'COLD', label: 'Cold Chain & Critical Alerts' },
  { id: 'COMPLETED', label: 'Completed / Closed' },
];

export const TicketsOWL: React.FC<TicketsOWLProps> = ({
  tickets,
  onOpenTicket,
  onOpenQuickCreate,
  onRefresh,
}) => {
  const [activeQuery, setActiveQuery] = useState('ALL');
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');

  const brands = useMemo(() => {
    const s = new Set(tickets.map((t) => t.Z_RestaurantBrand).filter(Boolean));
    return ['ALL', ...Array.from(s)];
  }, [tickets]);

  const teams = useMemo(() => {
    const map = new Map<string, string>();
    tickets.forEach((t) => {
      if (t.ServiceSupportTeamPartyID) map.set(t.ServiceSupportTeamPartyID, t.ServiceSupportTeamPartyName);
    });
    return Array.from(map.entries());
  }, [tickets]);

  const filtered = useMemo(() => {
    return tickets.filter((t) => {
      if (activeQuery === 'OPEN' && !['1', '2', '3'].includes(t.ServiceRequestLifeCycleStatusCode)) return false;
      if (activeQuery === 'L1_AI' && t.Z_ScopeClassification !== 'L1_CS_IN_SCOPE') return false;
      if (activeQuery === 'EXPERT' && t.Z_ScopeClassification === 'L1_CS_IN_SCOPE') return false;
      if (activeQuery === 'COLD' && !t.Z_ColdChainExcursionFlag && t.ServicePriorityCode !== '1') return false;
      if (activeQuery === 'COMPLETED' && !['4', '5'].includes(t.ServiceRequestLifeCycleStatusCode)) return false;

      if (brandFilter !== 'ALL' && t.Z_RestaurantBrand !== brandFilter) return false;
      if (priorityFilter !== 'ALL' && t.ServicePriorityCode !== priorityFilter) return false;
      if (teamFilter !== 'ALL' && t.ServiceSupportTeamPartyID !== teamFilter) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = [
          t.ID,
          t.Name,
          t.BuyerPartyName,
          t.Z_StoreNumber,
          t.Z_RestaurantBrand,
          t.Z_RelatedOrderID,
          t.Z_DeliveryNumber,
          t.BuyerMainContactPartyName,
          t.Z_CallerANI,
          t.ServiceSupportTeamPartyName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, activeQuery, brandFilter, priorityFilter, teamFilter, search]);

  const exportCsv = () => {
    const headers = [
      'ID',
      'Subject',
      'Status',
      'UserStatus',
      'Priority',
      'Scope',
      'SupportTeam',
      'Brand',
      'StoreID',
      'OrderID',
      'FinancialImpactUSD',
      'ColdChainExcursion',
      'CreatedOn',
    ];
    const rows = filtered.map((t) =>
      [
        t.ID,
        `"${(t.Name || '').replace(/"/g, '""')}"`,
        t.ServiceRequestLifeCycleStatusCodeText,
        t.ServiceRequestUserLifeCycleStatusCodeText,
        t.ServicePriorityCodeText,
        t.Z_ScopeClassification,
        `"${t.ServiceSupportTeamPartyName}"`,
        t.Z_RestaurantBrand,
        t.Z_StoreNumber,
        t.Z_RelatedOrderID,
        t.Z_FinancialImpactAmount,
        t.Z_ColdChainExcursionFlag,
        t.CreationDateTime,
      ].join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SAP_C4C_HAVI_Tickets_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderChannelIcon = (code: string) => {
    if (code === 'ZAI') return <span title="AI Voice Calling Agent"><Bot className="w-3.5 h-3.5 text-[#0A6ED1]" /></span>;
    if (code === '4') return <span title="Phone / CTI"><Phone className="w-3.5 h-3.5 text-[#107E3E]" /></span>;
    return <span title="Manual UI / Portal"><Monitor className="w-3.5 h-3.5 text-[#6A6D70]" /></span>;
  };

  return (
    <div className="bg-white border border-[#D9D9D9] rounded shadow-xs flex flex-col">
      {/* SAP C4C OWL Header Bar */}
      <div className="px-4 py-3 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-[16px] font-semibold text-[#32363A]">Tickets</h1>
          <select
            value={activeQuery}
            onChange={(e) => setActiveQuery(e.target.value)}
            className="text-[13px] font-medium text-[#0A6ED1] bg-[#EFF4F9] border border-[#C6DFF7] rounded px-2.5 py-1 focus:outline-none cursor-pointer"
          >
            {QUERIES.map((q) => (
              <option key={q.id} value={q.id}>
                {q.label}
              </option>
            ))}
          </select>
          <span className="text-[12px] text-[#6A6D70]">({filtered.length} items)</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            className="p-1.5 text-[#32363A] hover:bg-[#EFF4F9] border border-[#D9D9D9] rounded cursor-pointer"
            title="Refresh List"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] text-[#32363A] hover:bg-[#EFF4F9] border border-[#D9D9D9] rounded cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={onOpenQuickCreate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A6ED1] hover:bg-[#0854A0] text-white rounded text-[12px] font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Ticket
          </button>
        </div>
      </div>

      {/* SAP Filter Bar */}
      <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E5E7EB] flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-3.5 h-3.5 text-[#6A6D70] absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Ticket ID, Subject, Store #, Brand, Order #, Caller ANI..."
            className="w-full pl-8 pr-3 py-1.5 text-[12px] bg-white border border-[#C6CDD4] rounded focus:outline-none focus:border-[#0A6ED1]"
          />
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[#6A6D70]">
          <Filter className="w-3.5 h-3.5" />
          <span>Filters:</span>
        </div>

        <select
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          className="text-[12px] bg-white border border-[#C6CDD4] rounded px-2 py-1.5"
        >
          {brands.map((b) => (
            <option key={b} value={b}>
              {b === 'ALL' ? 'All Brands' : b}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="text-[12px] bg-white border border-[#C6CDD4] rounded px-2 py-1.5"
        >
          <option value="ALL">All Priorities</option>
          <option value="1">1 - Immediate</option>
          <option value="2">2 - Urgent</option>
          <option value="3">3 - Normal</option>
          <option value="7">7 - Low</option>
        </select>

        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="text-[12px] bg-white border border-[#C6CDD4] rounded px-2 py-1.5 max-w-[210px]"
        >
          <option value="ALL">All Support Teams</option>
          {teams.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {/* Dense SAP Enterprise Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F2F4F7] border-b border-[#D9D9D9] text-[11px] font-semibold text-[#515559] uppercase tracking-wider">
              <th className="py-2.5 px-3 whitespace-nowrap">Ticket ID</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Channel</th>
              <th className="py-2.5 px-3 min-w-[260px]">Subject</th>
              <th className="py-2.5 px-3 whitespace-nowrap">User Status</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Priority</th>
              <th className="py-2.5 px-3 whitespace-nowrap">CS Scope / Routing</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Restaurant / Store</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Order / Delivery</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Support Team</th>
              <th className="py-2.5 px-3 whitespace-nowrap">SLA Status</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Created On</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBEEF2] text-[12px]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-10 text-center text-[#6A6D70]">
                  No Service Requests match your current query and filters.
                </td>
              </tr>
            ) : (
              filtered.map((t) => {
                const scopeMeta = getScopeMeta(t.Z_ScopeClassification);
                return (
                  <tr
                    key={t.ID}
                    onClick={() => onOpenTicket(t.ID)}
                    className="hover:bg-[#EBF4FD]/60 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0A6ED1] whitespace-nowrap">
                      {t.ID}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {renderChannelIcon(t.DataOriginTypeCode)}
                        <span className="text-[11px] text-[#6A6D70]">
                          {t.DataOriginTypeCode === 'ZAI' ? 'Voice AI' : t.DataOriginTypeCode === '4' ? 'CTI' : 'UI'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#32363A]">
                      <div className="flex items-center gap-1.5">
                        {t.Z_ColdChainExcursionFlag && (
                          <span title="Cold Chain Breach" className="shrink-0">
                            <Snowflake className="w-3.5 h-3.5 text-[#BB0000]" />
                          </span>
                        )}
                        <span className="line-clamp-2">{t.Name}</span>
                      </div>
                      <div className="text-[11px] text-[#6A6D70] font-normal mt-0.5">
                        {t.ServiceIssueCategoryName} → {t.IncidentServiceIssueCategoryName || t.ProcessingTypeCodeText}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusPill
                        label={t.ServiceRequestUserLifeCycleStatusCodeText}
                        semantic={getStatusSemantic(t.ServiceRequestLifeCycleStatusCode)}
                        dot
                      />
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusPill
                        label={`${t.ServicePriorityCode} · ${t.ServicePriorityCodeText}`}
                        semantic={getPrioritySemantic(t.ServicePriorityCode)}
                      />
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusPill label={scopeMeta.label} semantic={scopeMeta.semantic} />
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-[#32363A]">{t.Z_StoreNumber || t.BuyerPartyID}</div>
                      <div className="text-[11px] text-[#6A6D70]">
                        {t.Z_RestaurantBrand} · {t.BuyerMainContactPartyName}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px]">
                      <div>{t.Z_RelatedOrderID || '—'}</div>
                      <div className="text-[#6A6D70]">{t.Z_DeliveryNumber || ''}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                      <div className="font-medium text-[#32363A]">{t.ServiceSupportTeamPartyName}</div>
                      <div className="text-[#6A6D70]">{t.ProcessorPartyName}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusPill
                        label={t.SLAComplianceStatus}
                        semantic={
                          t.SLAComplianceStatus === 'Met'
                            ? 'positive'
                            : t.SLAComplianceStatus.includes('Warning')
                              ? 'warning'
                              : t.SLAComplianceStatus === 'Breached'
                                ? 'negative'
                                : 'info'
                        }
                      />
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-[#6A6D70]">
                      {formatDateTime(t.CreationDateTime)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
