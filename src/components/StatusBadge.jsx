import React from 'react';
import { CheckCircle2, AlertTriangle, XOctagon } from 'lucide-react';

export function StatusBadge({ verdict, size = 'md' }) {
  const styles = {
    GREEN: {
      bg: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      icon: CheckCircle2,
      label: 'GREEN',
    },
    YELLOW: {
      bg: 'bg-amber-100 text-amber-900 border-amber-300',
      icon: AlertTriangle,
      label: 'YELLOW',
    },
    RED: {
      bg: 'bg-red-100 text-red-900 border-red-300',
      icon: XOctagon,
      label: 'RED',
    },
  };
  const cfg = styles[verdict] || styles.YELLOW;
  const Icon = cfg.icon;
  const pad = size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1 text-xs';

  return (
    <span className={`inline-flex items-center gap-1 font-bold rounded-full border ${cfg.bg} ${pad}`}>
      <Icon className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      {cfg.label}
    </span>
  );
}

export function SkeletonCard({ rows = 3 }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 animate-pulse space-y-3">
      <div className="h-4 bg-slate-200 rounded w-1/3" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-3 bg-slate-100 rounded w-full" />
      ))}
    </div>
  );
}
