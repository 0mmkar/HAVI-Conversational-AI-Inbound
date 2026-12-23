import React, { useState } from 'react';
import { Truck, Snowflake, Eye, EyeOff } from 'lucide-react';
import { HaviOrder } from '../types';
import { StatusPill, formatDateTime } from './StatusPill';

export const OrdersView: React.FC<{ orders: HaviOrder[] }> = ({ orders }) => {
  const [maskSuppliers, setMaskSuppliers] = useState(true);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#D9D9D9] rounded p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[16px] font-semibold text-[#32363A]">
            HAVI Orders, Deliveries & Cold Chain Telemetry (ERP Reference)
          </h1>
          <p className="text-[12px] text-[#6A6D70] mt-0.5">
            Simulated S/4HANA / HAVI Order Management data queried by the AI Calling Agent during customer calls. Restaurant customers never see upstream supplier identities.
          </p>
        </div>
        <button
          onClick={() => setMaskSuppliers(!maskSuppliers)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-[12px] font-medium border cursor-pointer ${
            maskSuppliers
              ? 'bg-[#E5F3E8] text-[#107E3E] border-[#B2DFC0]'
              : 'bg-[#FEF3E6] text-[#C65A00] border-[#F6D2A8]'
          }`}
        >
          {maskSuppliers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {maskSuppliers ? 'Customer View: Upstream Suppliers Masked' : 'Internal Expert View: Suppliers Visible'}
        </button>
      </div>

      <div className="space-y-3">
        {orders.map((ord) => {
          const breach = ord.ColdChainSummary.Compliance.includes('BREACH');
          return (
            <div key={ord.OrderID} className="bg-white border border-[#D9D9D9] rounded overflow-hidden">
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <Truck className="w-4 h-4 text-[#0A6ED1]" />
                  <span className="font-mono text-[14px] font-bold text-[#0A6ED1]">{ord.OrderID}</span>
                  <span className="font-mono text-[12px] text-[#515559]">Delivery: {ord.DeliveryID}</span>
                  <StatusPill label={`${ord.Brand} · ${ord.StoreID}`} semantic="info" />
                  <StatusPill
                    label={ord.DeliveryStatus}
                    semantic={
                      ord.DeliveryStatus.includes('Rejected')
                        ? 'negative'
                        : ord.DeliveryStatus.includes('Delayed') || ord.DeliveryStatus.includes('Exception')
                          ? 'warning'
                          : 'positive'
                    }
                  />
                </div>
                <div className="flex items-center gap-3 text-[12px]">
                  <span className="flex items-center gap-1 font-mono text-[11px]">
                    <Snowflake className={`w-3.5 h-3.5 ${breach ? 'text-[#BB0000]' : 'text-[#0A6ED1]'}`} />
                    Frozen: {ord.ColdChainSummary.FrozenAvgC ?? 'N/A'}°C | Chilled: {ord.ColdChainSummary.ChilledAvgC ?? 'N/A'}°C
                  </span>
                  <StatusPill label={ord.ColdChainSummary.Compliance} semantic={breach ? 'negative' : 'positive'} />
                </div>
              </div>

              <div className="px-4 py-2 text-[11px] text-[#6A6D70] flex flex-wrap gap-x-5 gap-y-1 border-b border-[#EBEEF2]">
                <span>DC Hub: <strong>{ord.DC}</strong></span>
                <span>Route: <strong className="font-mono">{ord.RouteID}</strong> ({ord.TruckPlate})</span>
                <span>Driver: <strong>{ord.DriverName}</strong></span>
                <span>Window: <strong>{ord.ScheduledWindow}</strong></span>
                <span>Booked: {formatDateTime(ord.OrderDate)}</span>
                <span>Total Value: <strong>${ord.TotalAmount.toFixed(2)} {ord.Currency}</strong></span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[#F2F4F7] border-b border-[#D9D9D9] text-[11px] text-[#515559] uppercase">
                      <th className="py-2 px-3">HAVI SKU</th>
                      <th className="py-2 px-3">Item Description</th>
                      <th className="py-2 px-3">Temp Zone</th>
                      <th className="py-2 px-3">Ordered</th>
                      <th className="py-2 px-3">Delivered</th>
                      <th className="py-2 px-3">Unit Price</th>
                      <th className="py-2 px-3">Lot / Batch</th>
                      <th className="py-2 px-3">Upstream Supplier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBEEF2]">
                    {ord.Items.map((it) => (
                      <tr key={it.SKU}>
                        <td className="py-2 px-3 font-mono font-semibold text-[#0A6ED1]">{it.SKU}</td>
                        <td className="py-2 px-3 font-medium">{it.Name}</td>
                        <td className="py-2 px-3">{it.TempZone}</td>
                        <td className="py-2 px-3 font-mono">{it.OrderedQty}</td>
                        <td className="py-2 px-3 font-mono">{it.DeliveredQty}</td>
                        <td className="py-2 px-3 font-mono">${it.UnitPrice.toFixed(2)}</td>
                        <td className="py-2 px-3 font-mono">{it.LotNumber}</td>
                        <td className="py-2 px-3 text-[11px]">
                          {maskSuppliers ? (
                            <span className="text-[#107E3E] italic">HAVI Direct (Supplier Hidden)</span>
                          ) : (
                            <span className="font-mono text-[#C65A00]">{it.InternalSupplier}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
