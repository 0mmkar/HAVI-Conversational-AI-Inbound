import React, { useState } from 'react';
import { Building2, MapPin, Clock, Phone, Mail, Snowflake } from 'lucide-react';
import { Account, ServiceRequest } from '../types';
import { StatusPill } from './StatusPill';

interface CustomersViewProps {
  accounts: Account[];
  tickets: ServiceRequest[];
  onOpenTicket: (id: string) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({ accounts, tickets, onOpenTicket }) => {
  const [selectedAccId, setSelectedAccId] = useState(accounts[0]?.AccountID || '');
  const selected = accounts.find((a) => a.AccountID === selectedAccId) || accounts[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Accounts List */}
      <div className="lg:col-span-4 bg-white border border-[#D9D9D9] rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E7EB] bg-[#F8FAFC]">
          <h2 className="text-[14px] font-semibold text-[#32363A]">Restaurant Chain Accounts</h2>
          <p className="text-[11px] text-[#6A6D70]">SAP C4C AccountCollection ({accounts.length} active groups)</p>
        </div>
        <div className="divide-y divide-[#EBEEF2]">
          {accounts.map((acc) => {
            const count = tickets.filter((t) => t.BuyerPartyID === acc.AccountID).length;
            return (
              <div
                key={acc.AccountID}
                onClick={() => setSelectedAccId(acc.AccountID)}
                className={`p-3.5 cursor-pointer transition-colors ${
                  selected?.AccountID === acc.AccountID ? 'bg-[#EBF4FD] border-l-4 border-l-[#0A6ED1]' : 'hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold text-[#0A6ED1]">{acc.AccountID}</span>
                  <StatusPill label={`${count} SRs`} semantic="info" />
                </div>
                <div className="text-[13px] font-semibold text-[#32363A] mt-0.5">{acc.Name}</div>
                <div className="text-[11px] text-[#6A6D70] mt-0.5">
                  Brand: <strong>{acc.Brand}</strong> · DC: {acc.PrimaryDC} · {acc.StoreCount} stores
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Account Fact Sheet & Stores */}
      {selected && (
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white border border-[#D9D9D9] rounded p-4">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EBEEF2] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#0A6ED1]" />
                  <h2 className="text-[16px] font-semibold text-[#32363A]">{selected.Name}</h2>
                </div>
                <div className="text-[11px] text-[#6A6D70] mt-1">
                  Billing Entity: {selected.BillingEntity} · KAM: {selected.AccountManager}
                </div>
              </div>
              <StatusPill label={selected.Tier} semantic="positive" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 text-[12px]">
              <div>
                <div className="text-[11px] text-[#6A6D70]">SLA Profile</div>
                <div className="font-mono font-medium">{selected.SLAProfile}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#6A6D70]">Primary HAVI DC</div>
                <div className="font-mono font-medium">{selected.PrimaryDC}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#6A6D70]">HQ Phone</div>
                <div className="font-mono">{selected.Phone}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#6A6D70]">HQ Email</div>
                <div className="truncate">{selected.Email}</div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
            <h3 className="text-[13px] font-semibold text-[#32363A]">
              Registered Restaurant Store Locations (Ship-To Parties)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {selected.Stores.map((st) => {
                const stTickets = tickets.filter((t) => t.Z_StoreNumber === st.StoreID);
                return (
                  <div key={st.StoreID} className="border border-[#D9D9D9] rounded p-3.5 bg-[#FAFCFE] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[12px] font-bold text-[#0A6ED1]">{st.StoreID}</span>
                      <StatusPill label={`${stTickets.length} Tickets`} semantic="neutral" />
                    </div>
                    <div className="font-semibold text-[13px] text-[#32363A]">{st.StoreName}</div>
                    <div className="text-[11px] text-[#6A6D70] flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{st.Address}</span>
                    </div>
                    <div className="text-[11px] text-[#32363A] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#0A6ED1]" />
                      <span>
                        Window: <strong>{st.DeliveryWindow}</strong> (Cutoff: {st.CutoffTime})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {st.TempZonesRequired.map((tz) => (
                        <span
                          key={tz}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-white border border-[#D9D9D9] rounded text-[10px]"
                        >
                          <Snowflake className="w-2.5 h-2.5 text-[#0A6ED1]" />
                          {tz}
                        </span>
                      ))}
                    </div>
                    <div className="pt-2 border-t border-[#EBEEF2] text-[11px]">
                      <div className="font-medium text-[#32363A]">
                        {st.PrimaryContactName} ({st.PrimaryContactRole})
                      </div>
                      <div className="flex items-center gap-3 text-[#6A6D70] mt-0.5">
                        <span className="flex items-center gap-1 font-mono">
                          <Phone className="w-3 h-3" /> {st.PrimaryContactPhone}
                        </span>
                        <span className="flex items-center gap-1">
                          <Mail className="w-3 h-3" /> {st.PrimaryContactEmail}
                        </span>
                      </div>
                    </div>

                    {stTickets.length > 0 && (
                      <div className="pt-2 border-t border-[#EBEEF2] space-y-1">
                        {stTickets.map((t) => (
                          <div
                            key={t.ID}
                            onClick={() => onOpenTicket(t.ID)}
                            className="text-[11px] text-[#0A6ED1] hover:underline cursor-pointer truncate"
                          >
                            {t.ID}: {t.Name}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
