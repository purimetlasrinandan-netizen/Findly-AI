import React from 'react';
import { CheckCircle2, Clock, Loader2, XCircle, MinusCircle, ShieldCheck, AlertTriangle } from 'lucide-react';

export function AgentStatusPill({ status, label }) {
  const styles = {
    pending: 'bg-slate-800/80 text-slate-400 border-slate-700/70',
    running: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40 animate-pulse',
    success: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    failed: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    skipped: 'bg-slate-800/50 text-slate-500 border-slate-700/50'
  };

  const icons = {
    pending: <Clock className="w-3 h-3" />,
    running: <Loader2 className="w-3 h-3 animate-spin" />,
    success: <CheckCircle2 className="w-3 h-3" />,
    failed: <XCircle className="w-3 h-3" />,
    skipped: <MinusCircle className="w-3 h-3" />
  };

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status] || styles.pending}`}>
      {icons[status] || icons.pending}
      <span>{label || status}</span>
    </span>
  );
}

export function ConfidenceBadge({ confidence, score }) {
  const styles = {
    high: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
    medium: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
    low: 'bg-amber-500/15 text-amber-300 border-amber-500/40'
  };

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${styles[confidence] || styles.low}`}>
      <span>{score}%</span>
      <span className="uppercase tracking-wider text-[10px] opacity-90">{confidence}</span>
    </span>
  );
}

export function VerificationBadge({ status }) {
  const map = {
    pending: { cls: 'bg-slate-800 text-slate-300 border-slate-700', text: 'Verification Pending', icon: <Clock className="w-3 h-3" /> },
    questions_ready: { cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40', text: 'Questions Ready', icon: <AlertTriangle className="w-3 h-3" /> },
    verified: { cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', text: 'Ownership Verified', icon: <ShieldCheck className="w-3 h-3" /> },
    rejected: { cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40', text: 'Verification Failed', icon: <XCircle className="w-3 h-3" /> }
  };
  const cfg = map[status] || map.pending;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${cfg.cls}`}>
      {cfg.icon}
      {cfg.text}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
      Demo Data
    </span>
  );
}
