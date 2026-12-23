import React, { useState } from 'react';
import { X, Plus } from 'lucide-react';
import { Account, Catalogs, HaviOrder } from '../types';

interface QuickCreateModalProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  orders: HaviOrder[];
  catalogs: Catalogs;
  onCreateTicket: (payload: Record<string, unknown>) => Promise<void>;
}

export const QuickCreateModal: React.FC<QuickCreateModalProps> = ({
  open,
  onClose,
  accounts,
  orders,
  catalogs,
  onCreateTicket,
}) => {
  const firstAcc = accounts[0];
  const firstStore = firstAcc?.Stores[0];

  const [name, setName] = useState('');
  const [accountId, setAccountId] = useState(firstAcc?.AccountID || '');
  const [storeId, setStoreId] = useState(firstStore?.StoreID || '');
  const [procType, setProcType] = useState('ZORD');
  const [priority, setPriority] = useState('3');
  const [origin, setOrigin] = useState('1');
  const [serviceCat, setServiceCat] = useState('ORD_MGMT');
  const [incidentCat, setIncidentCat] = useState('NEW_ORDER');
  const [relatedOrder, setRelatedOrder] = useState('');
  const [tempZone, setTempZone] = useState('Multi-Temp (Combined)');
  const [coldFlag, setColdFlag] = useState(false);
  const [recordedTemp, setRecordedTemp] = useState('');
  const [cutoffImpact, setCutoffImpact] = useState(false);
  const [financialImpact, setFinancialImpact] = useState('0');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const selectedAccount = accounts.find((a) => a.AccountID === accountId);
  const selectedCatObj = catalogs.serviceCategories.find((c) => c.id === serviceCat);
  const selectedIncObj = selectedCatObj?.incidents.find((i) => i.id === incidentCat);

  const handleAccountChange = (newAccId: string) => {
    setAccountId(newAccId);
    const acc = accounts.find((a) => a.AccountID === newAccId);
    if (acc?.Stores[0]) setStoreId(acc.Stores[0].StoreID);
  };

  const handleCatChange = (newCat: string) => {
    setServiceCat(newCat);
    const cat = catalogs.serviceCategories.find((c) => c.id === newCat);
    setIncidentCat(cat?.incidents[0]?.id || '');
    if (newCat === 'COLD_CHN') {
      setColdFlag(true);
      setPriority('1');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onCreateTicket({
        Name: name.trim(),
        BuyerPartyID: accountId,
        Z_StoreNumber: storeId,
        ProcessingTypeCode: procType,
        ServicePriorityCode: priority,
        DataOriginTypeCode: origin,
        ServiceIssueCategoryID: serviceCat,
        IncidentServiceIssueCategoryID: incidentCat,
        Z_RelatedOrderID: relatedOrder,
        Z_TemperatureZone: tempZone,
        Z_ColdChainExcursionFlag: coldFlag,
        Z_RecordedTempC: recordedTemp ? Number(recordedTemp) : null,
        Z_OrderCutoffImpact: cutoffImpact,
        Z_FinancialImpactAmount: Number(financialImpact || 0),
        Description: description.trim() || `Ticket logged via SAP C4C Quick Create for store ${storeId}.`,
        Z_RoutingReason: `Auto-determined via SAP C4C Catalog (${selectedIncObj?.name || serviceCat})`,
      });
      setName('');
      setDescription('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <div className="bg-white border border-[#D9D9D9] rounded-md shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="px-4 py-3 bg-[#354A5F] text-white flex items-center justify-between rounded-t-md">
          <div>
            <h2 className="text-[14px] font-semibold">Quick Create — SAP C4C Service Request</h2>
            <p className="text-[11px] text-[#CBD5E1]">Auto-determines L1 CS Scope vs. HAVI Expert Team Routing</p>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-white/15 rounded cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 overflow-y-auto space-y-3 text-[12px]">
          <div>
            <label className="block text-[11px] font-semibold text-[#515559] mb-1">
              Subject / Issue Summary (Name) *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Missing 3 cases of frozen fries on morning truck delivery"
              className="w-full border border-[#C6CDD4] rounded px-2.5 py-1.5 focus:outline-none focus:border-[#0A6ED1]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Restaurant Chain (BuyerPartyID)</label>
              <select
                value={accountId}
                onChange={(e) => handleAccountChange(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                {accounts.map((a) => (
                  <option key={a.AccountID} value={a.AccountID}>
                    {a.Brand} — {a.Name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Store Location (Z_StoreNumber)</label>
              <select
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                {(selectedAccount?.Stores || []).map((s) => (
                  <option key={s.StoreID} value={s.StoreID}>
                    {s.StoreID} — {s.StoreName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Ticket Type (ProcessingTypeCode)</label>
              <select
                value={procType}
                onChange={(e) => setProcType(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                {catalogs.processingTypes.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.text}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Channel (DataOriginTypeCode)</label>
              <select
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                {catalogs.dataOrigins.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.text}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Service Category (L1)</label>
              <select
                value={serviceCat}
                onChange={(e) => handleCatChange(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                {catalogs.serviceCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Incident Category (L2)</label>
              <select
                value={incidentCat}
                onChange={(e) => setIncidentCat(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                {(selectedCatObj?.incidents || []).map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                {catalogs.priorities.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.text}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Link HAVI Order # (Optional)</label>
              <select
                value={relatedOrder}
                onChange={(e) => setRelatedOrder(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                <option value="">— None —</option>
                {orders.map((o) => (
                  <option key={o.OrderID} value={o.OrderID}>
                    {o.OrderID} ({o.StoreID} · {o.DeliveryID})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Temperature Zone</label>
              <select
                value={tempZone}
                onChange={(e) => setTempZone(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 bg-white"
              >
                {catalogs.temperatureZones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#515559] mb-1">Financial / Claim Impact ($)</label>
              <input
                type="number"
                value={financialImpact}
                onChange={(e) => setFinancialImpact(e.target.value)}
                className="w-full border border-[#C6CDD4] rounded px-2 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 py-1">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={coldFlag} onChange={(e) => setColdFlag(e.target.checked)} />
              <span>Cold Chain Excursion Flag</span>
            </label>
            {coldFlag && (
              <input
                type="number"
                step="0.1"
                placeholder="Temp °C"
                value={recordedTemp}
                onChange={(e) => setRecordedTemp(e.target.value)}
                className="w-24 border border-[#BB0000] rounded px-2 py-1 font-mono text-[11px]"
              />
            )}
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={cutoffImpact} onChange={(e) => setCutoffImpact(e.target.checked)} />
              <span>Post-Cutoff Order Impact</span>
            </label>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#515559] mb-1">Initial Interaction / Call Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the store caller's request or issue..."
              className="w-full border border-[#C6CDD4] rounded p-2.5 focus:outline-none focus:border-[#0A6ED1]"
            />
          </div>

          <div className="bg-[#EFF4F9] border border-[#C6DFF7] rounded p-2.5 text-[11px] text-[#0854A0]">
            <strong>Routing Preview:</strong>{' '}
            {coldFlag || serviceCat === 'COLD_CHN'
              ? 'L3 Critical Escalation → Cold Chain & Food Safety QA Team'
              : selectedIncObj
                ? `${selectedIncObj.scope} → ${selectedIncObj.team}`
                : 'L1 CS In-Scope → TEAM-L1-CS'}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 border border-[#C6CDD4] rounded text-[#32363A] hover:bg-[#F5F7FA] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#0A6ED1] hover:bg-[#0854A0] text-white rounded font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {submitting ? 'Creating...' : 'Create Service Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
