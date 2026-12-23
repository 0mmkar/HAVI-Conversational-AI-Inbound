import React, { useEffect, useState, useCallback } from 'react';
import {
  Home,
  Ticket,
  PhoneCall,
  Building2,
  Package,
  GitBranch,
  Server,
  Menu,
  Plus,
  RotateCcw,
  Search,
  Bell,
  Radio,
} from 'lucide-react';
import { BootstrapData, ServiceRequest } from './types';
import { HomeDashboard } from './components/HomeDashboard';
import { TicketsOWL } from './components/TicketsOWL';
import { TicketDetailView } from './components/TicketDetailView';
import { AgentDesktopCTI } from './components/AgentDesktopCTI';
import { CustomersView } from './components/CustomersView';
import { OrdersView } from './components/OrdersView';
import { RoutingMatrixView } from './components/RoutingMatrixView';
import { ApiExplorerView } from './components/ApiExplorerView';
import { QuickCreateModal } from './components/QuickCreateModal';

type NavTab =
  | 'home'
  | 'agent-desktop'
  | 'tickets'
  | 'customers'
  | 'orders'
  | 'routing'
  | 'api-explorer';

export function App() {
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState<NavTab>('home');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [sseConnected, setSseConnected] = useState(false);
  const [toast, setToast] = useState<{ title: string; subtitle: string } | null>(null);

  const showToast = (title: string, subtitle: string) => {
    setToast({ title, subtitle });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      const json: BootstrapData = await res.json();
      setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  // Real-time SSE Listener so OData API calls from external AI Agent update UI immediately
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('connected', () => setSseConnected(true));
    es.addEventListener('ticket_created', (e) => {
      const ticket: ServiceRequest = JSON.parse((e as MessageEvent).data);
      fetchBootstrap();
      showToast(`New Ticket ${ticket.ID} Created`, `${ticket.Name} (${ticket.ServiceSupportTeamPartyName})`);
    });
    es.addEventListener('ticket_updated', (e) => {
      const ticket: ServiceRequest = JSON.parse((e as MessageEvent).data);
      fetchBootstrap();
      showToast(`Ticket ${ticket.ID} Updated`, `Status: ${ticket.ServiceRequestUserLifeCycleStatusCodeText}`);
    });
    es.addEventListener('demo_reset', () => {
      fetchBootstrap();
      showToast('Demo Reset', 'Restored initial HAVI SAP C4C dataset.');
    });
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, [fetchBootstrap]);

  const handleOpenTicket = (id: string) => {
    setSelectedTicketId(id);
    setActiveNav('tickets');
  };

  const handleNavigate = (tab: string) => {
    setSelectedTicketId(null);
    setActiveNav(tab as NavTab);
  };

  const handleCreateTicket = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const created: ServiceRequest = await res.json();
    await fetchBootstrap();
    handleOpenTicket(created.ID);
  };

  const handleUpdateTicket = async (id: string, patch: Record<string, unknown>) => {
    await fetch(`/api/tickets/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    await fetchBootstrap();
  };

  const handleAddInteraction = async (id: string, payload: Record<string, unknown>) => {
    await fetch(`/api/tickets/${id}/interactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await fetchBootstrap();
  };

  const handleAddParty = async (id: string, payload: Record<string, unknown>) => {
    await fetch(`/api/tickets/${id}/parties`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await fetchBootstrap();
  };

  const handleAddFollowUp = async (id: string, payload: Record<string, unknown>) => {
    await fetch(`/api/tickets/${id}/followups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await fetchBootstrap();
  };

  const handleAddAttachment = async (id: string, payload: Record<string, unknown>) => {
    await fetch(`/api/tickets/${id}/attachments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await fetchBootstrap();
  };

  const handleSimulateCall = async (payload: { scenarioKey?: string; existingTicketId?: string }) => {
    const res = await fetch('/api/cti/simulate-call', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    await fetchBootstrap();
    return json.ticket || null;
  };

  const handleResetDemo = async () => {
    await fetch('/api/reset-demo', { method: 'POST' });
    setSelectedTicketId(null);
    await fetchBootstrap();
  };

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !globalSearch.trim()) return;
    const q = globalSearch.trim().toLowerCase();
    const match = data.tickets.find(
      (t) =>
        t.ID.toLowerCase() === q ||
        t.Z_StoreNumber.toLowerCase().includes(q) ||
        t.Name.toLowerCase().includes(q)
    );
    if (match) {
      handleOpenTicket(match.ID);
      setGlobalSearch('');
    } else {
      setSelectedTicketId(null);
      setActiveNav('tickets');
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EFF4F9] text-[#354A5F] text-[14px] font-medium">
        Loading SAP Cloud for Customer — HAVI Service Cloud...
      </div>
    );
  }

  const selectedTicket = selectedTicketId ? data.tickets.find((t) => t.ID === selectedTicketId) : null;

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'agent-desktop', label: 'Agent Desktop (CTI)', icon: <PhoneCall className="w-4 h-4" /> },
    { id: 'tickets', label: 'Service → Tickets', icon: <Ticket className="w-4 h-4" />, badge: data.tickets.length },
    { id: 'customers', label: 'Customers & Stores', icon: <Building2 className="w-4 h-4" /> },
    { id: 'orders', label: 'Orders & Cold Chain', icon: <Package className="w-4 h-4" /> },
    { id: 'routing', label: 'Expert Routing Rules', icon: <GitBranch className="w-4 h-4" /> },
    { id: 'api-explorer', label: 'OData API & Schema', icon: <Server className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#EFF4F9]">
      {/* SAP C4C Shell Top Bar */}
      <header className="h-12 bg-[#354A5F] text-white px-3 flex items-center justify-between gap-3 sticky top-0 z-40 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 hover:bg-white/10 rounded cursor-pointer"
            title="Toggle Work Center Navigation"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-2 cursor-pointer select-none"
          >
            <div className="px-2 py-0.5 bg-[#0A6ED1] rounded font-bold text-[12px] tracking-wide">SAP</div>
            <div className="leading-tight">
              <div className="text-[13px] font-semibold">Cloud for Customer</div>
              <div className="text-[10px] text-[#B8C7D9]">HAVI Service Cloud · POC Mock</div>
            </div>
          </div>
        </div>

        {/* Global Shell Search */}
        <form onSubmit={handleGlobalSearchSubmit} className="hidden md:flex items-center flex-1 max-w-md relative">
          <Search className="w-3.5 h-3.5 text-[#CBD5E1] absolute left-2.5" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Jump to SR-100482, Store ID, or keyword..."
            className="w-full pl-8 pr-3 py-1 text-[12px] bg-[#283848] border border-[#4E657D] rounded text-white placeholder-[#9FB3C8] focus:outline-none focus:border-[#7CC4FA]"
          />
        </form>

        {/* Right Shell Actions */}
        <div className="flex items-center gap-2">
          <div
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#283848] text-[11px]"
            title="Real-time SSE link to SAP C4C OData Backend"
          >
            <Radio className={`w-3 h-3 ${sseConnected ? 'text-[#4ADE80]' : 'text-[#F87171]'}`} />
            <span className="text-[#E2E8F0]">{sseConnected ? 'Live OData Sync' : 'Offline'}</span>
          </div>

          <button
            onClick={() => setQuickCreateOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0A6ED1] hover:bg-[#0854A0] rounded text-[12px] font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Quick Create</span>
          </button>

          <button
            onClick={handleResetDemo}
            className="p-1.5 hover:bg-white/10 rounded text-[#CBD5E1] hover:text-white cursor-pointer"
            title="Reset Demo Data to Initial HAVI State"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <div className="w-7 h-7 rounded-full bg-[#0A6ED1] border border-[#7CC4FA] flex items-center justify-center text-[11px] font-semibold">
            HV
          </div>
        </div>
      </header>

      {/* Main Body: Work Center Rail + Workspace */}
      <div className="flex-1 flex min-h-0">
        {sidebarOpen && (
          <aside className="w-56 bg-[#2C3E50] text-[#D7E2EC] shrink-0 flex flex-col border-r border-[#243342]">
            <div className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#8FA4B8] border-b border-[#3A5066]">
              Work Centers
            </div>
            <nav className="p-2 space-y-1 flex-1">
              {navItems.map((item) => {
                const isActive = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded text-[12px] font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#0A6ED1] text-white'
                        : 'text-[#D7E2EC] hover:bg-[#354A5F] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {item.icon}
                      <span>{item.label}</span>
                    </div>
                    {item.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                          isActive ? 'bg-white/20 text-white' : 'bg-[#22303E] text-[#A9BCCF]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[#3A5066] text-[11px] text-[#9FB3C8] space-y-1">
              <div className="font-semibold text-white">AI Calling Agent API</div>
              <div className="font-mono text-[10px] break-all text-[#7CC4FA]">
                /sap/c4c/odata/v1/c4codataapi
              </div>
              <div>Port 4000 · Persistent JSON DB</div>
            </div>
          </aside>
        )}

        {/* Active Workspace Canvas */}
        <main className="flex-1 p-4 overflow-y-auto min-w-0">
          {activeNav === 'home' && (
            <HomeDashboard
              tickets={data.tickets}
              apiLogs={data.apiLogs}
              expertTeams={data.catalogs.expertTeams}
              onOpenTicket={handleOpenTicket}
              onNavigate={handleNavigate}
              onOpenQuickCreate={() => setQuickCreateOpen(true)}
            />
          )}

          {activeNav === 'agent-desktop' && (
            <AgentDesktopCTI
              accounts={data.accounts}
              orders={data.orders}
              tickets={data.tickets}
              onSimulateCall={handleSimulateCall}
              onOpenTicket={handleOpenTicket}
            />
          )}

          {activeNav === 'tickets' && !selectedTicket && (
            <TicketsOWL
              tickets={data.tickets}
              onOpenTicket={handleOpenTicket}
              onOpenQuickCreate={() => setQuickCreateOpen(true)}
              onRefresh={fetchBootstrap}
            />
          )}

          {activeNav === 'tickets' && selectedTicket && (
            <TicketDetailView
              ticket={selectedTicket}
              catalogs={data.catalogs}
              orders={data.orders}
              onBack={() => setSelectedTicketId(null)}
              onUpdateTicket={handleUpdateTicket}
              onAddInteraction={handleAddInteraction}
              onAddParty={handleAddParty}
              onAddFollowUp={handleAddFollowUp}
              onAddAttachment={handleAddAttachment}
              onSimulateFollowUpCall={async (id) => {
                await handleSimulateCall({ existingTicketId: id });
              }}
            />
          )}

          {activeNav === 'customers' && (
            <CustomersView
              accounts={data.accounts}
              tickets={data.tickets}
              onOpenTicket={handleOpenTicket}
            />
          )}

          {activeNav === 'orders' && <OrdersView orders={data.orders} />}

          {activeNav === 'routing' && (
            <RoutingMatrixView teams={data.catalogs.expertTeams} rules={data.routingRules} />
          )}

          {activeNav === 'api-explorer' && (
            <ApiExplorerView
              apiLogs={data.apiLogs}
              attributeDictionary={data.catalogs.attributeDictionary}
              onRefresh={fetchBootstrap}
            />
          )}
        </main>
      </div>

      {/* Quick Create Modal */}
      <QuickCreateModal
        open={quickCreateOpen}
        onClose={() => setQuickCreateOpen(false)}
        accounts={data.accounts}
        orders={data.orders}
        catalogs={data.catalogs}
        onCreateTicket={handleCreateTicket}
      />

      {/* Live Notification Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 bg-[#354A5F] text-white border border-[#7CC4FA] rounded shadow-lg px-4 py-3 max-w-sm flex items-start gap-2.5">
          <Bell className="w-4 h-4 text-[#7CC4FA] shrink-0 mt-0.5" />
          <div className="text-[12px]">
            <div className="font-semibold">{toast.title}</div>
            <div className="text-[#CBD5E1] text-[11px] mt-0.5">{toast.subtitle}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
