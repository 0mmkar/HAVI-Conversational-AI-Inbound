import React from 'react';

type Semantic = 'positive' | 'warning' | 'negative' | 'info' | 'neutral';

const STYLES: Record<Semantic, string> = {
  positive: 'bg-[#E5F3E8] text-[#107E3E] border-[#B2DFC0]',
  warning: 'bg-[#FEF3E6] text-[#C65A00] border-[#F6D2A8]',
  negative: 'bg-[#FDE8E8] text-[#BB0000] border-[#F5B8B8]',
  info: 'bg-[#EBF4FD] text-[#0A6ED1] border-[#B5D6F6]',
  neutral: 'bg-[#F2F4F7] text-[#515559] border-[#D9D9D9]',
};

export const StatusPill: React.FC<{
  label: string;
  semantic?: Semantic;
  dot?: boolean;
  className?: string;
}> = ({ label, semantic = 'neutral', dot = false, className = '' }) => {
  const dotColors: Record<Semantic, string> = {
    positive: 'bg-[#107E3E]',
    warning: 'bg-[#E9730C]',
    negative: 'bg-[#BB0000]',
    info: 'bg-[#0A6ED1]',
    neutral: 'bg-[#6A6D70]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border whitespace-nowrap ${STYLES[semantic]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotColors[semantic]}`} />}
      {label}
    </span>
  );
};

export function getPrioritySemantic(code: string): Semantic {
  if (code === '1') return 'negative';
  if (code === '2') return 'warning';
  if (code === '3') return 'info';
  return 'neutral';
}

export function getStatusSemantic(lifeCycleCode: string): Semantic {
  if (lifeCycleCode === '4') return 'positive';
  if (lifeCycleCode === '2' || lifeCycleCode === '3') return 'warning';
  if (lifeCycleCode === '1') return 'info';
  return 'neutral';
}

export function getScopeMeta(scope: string): { label: string; semantic: Semantic } {
  if (scope === 'L1_CS_IN_SCOPE') return { label: 'L1 CS In-Scope (AI/Desk)', semantic: 'positive' };
  if (scope === 'L3_CRITICAL_ESCALATION') return { label: 'L3 Critical Escalation', semantic: 'negative' };
  return { label: 'L2 Expert Team Routed', semantic: 'warning' };
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const FieldLabel: React.FC<{
  label: string;
  odataName?: string;
  showTechnical?: boolean;
  isExtension?: boolean;
}> = ({ label, odataName, showTechnical, isExtension }) => (
  <div className="flex items-center gap-1.5 text-[11px] text-[#6A6D70] mb-0.5">
    <span>{label}</span>
    {isExtension && (
      <span className="px-1 py-0 bg-[#EEF5FC] text-[#0854A0] border border-[#C6DFF7] rounded text-[9px] font-semibold">
        Z_KUT
      </span>
    )}
    {showTechnical && odataName && (
      <code className="text-[10px] bg-[#F2F4F7] text-[#354A5F] px-1 rounded font-mono">{odataName}</code>
    )}
  </div>
);
