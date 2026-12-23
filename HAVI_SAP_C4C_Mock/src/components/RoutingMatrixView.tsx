import React from 'react';
import { GitBranch, Users, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { ExpertTeam, RoutingRule } from '../types';
import { StatusPill, getScopeMeta } from './StatusPill';

export const RoutingMatrixView: React.FC<{
  teams: ExpertTeam[];
  rules: RoutingRule[];
}> = ({ teams, rules }) => {
  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#D9D9D9] rounded p-4">
        <div className="flex items-center gap-2">
          <GitBranch className="w-5 h-5 text-[#0A6ED1]" />
          <h1 className="text-[16px] font-semibold text-[#32363A]">
            HAVI Customer Service Scope vs. Domain Expert Routing Matrix
          </h1>
        </div>
        <p className="text-[12px] text-[#6A6D70] mt-1">
          Defines which restaurant inquiries the L1 AI Calling Agent resolves autonomously vs. which out-of-scope issues are automatically classified and routed to specialized HAVI expert teams in SAP C4C.
        </p>
      </div>

      {/* Automatic Determination Rules */}
      <div className="bg-white border border-[#D9D9D9] rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E7EB] bg-[#F8FAFC] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#E9730C]" />
          <h2 className="text-[13px] font-semibold text-[#32363A]">
            SAP C4C Automatic Routing & Scope Determination Rules
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#F2F4F7] border-b border-[#D9D9D9] text-[11px] text-[#515559] uppercase">
                <th className="py-2 px-3">Rule ID</th>
                <th className="py-2 px-3">Rule Name</th>
                <th className="py-2 px-3">SAP C4C / AI Condition</th>
                <th className="py-2 px-3">Scope Classification</th>
                <th className="py-2 px-3">Target Team</th>
                <th className="py-2 px-3">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBEEF2]">
              {rules.map((r) => {
                const sm = getScopeMeta(r.Scope);
                return (
                  <tr key={r.RuleID}>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0A6ED1]">{r.RuleID}</td>
                    <td className="py-2.5 px-3 font-medium text-[#32363A]">{r.Name}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] bg-[#FAFCFE] text-[#354A5F]">{r.Condition}</td>
                    <td className="py-2.5 px-3">
                      <StatusPill label={sm.label} semantic={sm.semantic} />
                    </td>
                    <td className="py-2.5 px-3 font-medium">{r.TargetTeamName}</td>
                    <td className="py-2.5 px-3">{r.PriorityOverride}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Expert Teams Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {teams.map((team) => {
          const sm = getScopeMeta(team.scopeType);
          return (
            <div key={team.id} className="bg-white border border-[#D9D9D9] rounded p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#0A6ED1]" />
                    <span className="font-mono text-[11px] font-semibold text-[#0A6ED1]">{team.id}</span>
                  </div>
                  <h3 className="text-[14px] font-semibold text-[#32363A] mt-0.5">{team.name}</h3>
                </div>
                <StatusPill label={sm.label} semantic={sm.semantic} />
              </div>

              <div className="text-[11px] text-[#6A6D70] flex flex-wrap gap-x-4">
                <span>Lead: <strong>{team.lead}</strong></span>
                <span>Queue: <strong className="font-mono">{team.queueEmail}</strong></span>
                <span>SLA: <strong>{team.slaFirstResponseMin}m / {team.slaResolutionMin}m</strong></span>
              </div>

              <div className="text-[12px] bg-[#F8FAFC] border border-[#E5E7EB] rounded p-2.5">
                <div className="text-[11px] font-semibold text-[#515559] mb-1">Scope & Capabilities:</div>
                <ul className="space-y-1">
                  {team.capabilities.map((cap, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-[#32363A]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#107E3E] shrink-0 mt-0.5" />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="text-[11px] text-[#6A6D70]">
                <strong>Routing Trigger:</strong> {team.routingCriteria}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
