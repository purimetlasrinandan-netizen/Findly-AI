import React, { useState } from 'react';
import { Cpu, Eye, GitCompare, ShieldQuestion, Bell, Handshake, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { AgentStatusPill, DemoBadge } from './StatusBadges';

const AGENT_ICONS = {
  'Vision Agent': Eye,
  'Matching Agent': GitCompare,
  'Verification Agent': ShieldQuestion,
  'Notification Agent': Bell,
  'Recovery Agent': Handshake
};

export function InvestigationsView({ investigations, onRefresh }) {
  const [expandedId, setExpandedId] = useState(investigations[0]?.id || null);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#0D1326] border border-slate-800/80 rounded-2xl p-5">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Cpu className="w-5 h-5 text-cyan-400" />
            Live Multi-Agent Investigation Inspector
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Real backend execution records for Vision, Matching, Verification, Notification, and Recovery agents.
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Logs
        </button>
      </div>

      {investigations.length === 0 ? (
        <div className="bg-[#0D1326] border border-dashed border-slate-800 rounded-2xl p-10 text-center text-slate-400 text-sm">
          No investigations recorded yet. Submit a Lost or Found report to observe the 5-agent workflow.
        </div>
      ) : (
        <div className="space-y-4">
          {investigations.map((inv) => {
            const isExpanded = expandedId === inv.id;
            return (
              <div
                key={inv.id}
                className="bg-[#0D1326] border border-slate-800/90 rounded-2xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : inv.id)}
                  className="w-full p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/25 transition cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-cyan-400">{inv.id}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${inv.report_type === 'lost' ? 'bg-rose-500/15 text-rose-300' : 'bg-cyan-500/15 text-cyan-300'}`}>
                        {inv.report_type}
                      </span>
                      <span className="text-base font-semibold text-white">{inv.report_title}</span>
                      {inv.report_is_demo && <DemoBadge />}
                    </div>
                    <p className="text-xs text-slate-400">{inv.summary}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <AgentStatusPill status={inv.status === 'completed' ? 'success' : inv.status} label={inv.status} />
                    {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-5 pb-5 pt-2 border-t border-slate-800/80 space-y-3 bg-[#080C18]/70">
                    {(inv.agent_runs || []).map((run) => {
                      const Icon = AGENT_ICONS[run.agent_name] || Cpu;
                      return (
                        <div
                          key={run.id}
                          className="p-4 rounded-xl bg-[#0D1326] border border-slate-800/90"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
                                <Icon className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-white">
                                  {run.step_order}. {run.agent_name}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {run.duration_ms != null ? `${run.duration_ms} ms` : '—'}
                                  {run.completed_at ? ` • ${new Date(run.completed_at).toLocaleTimeString()}` : ''}
                                </div>
                              </div>
                            </div>
                            <AgentStatusPill status={run.status} />
                          </div>

                          {run.error_message && (
                            <div className="mt-2.5 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 font-mono">
                              Error: {run.error_message}
                            </div>
                          )}

                          {run.output_summary && (
                            <pre className="mt-3 p-3 rounded-lg bg-[#060913] border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-56">
                              {JSON.stringify(run.output_summary, null, 2)}
                            </pre>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
