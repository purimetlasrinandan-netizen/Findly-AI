import React from 'react';
import {
  Search,
  PackageCheck,
  Sparkles,
  AlertCircle,
  Bell,
  ArrowRight,
  Cpu,
  PlusCircle
} from 'lucide-react';
import { AgentStatusPill, ConfidenceBadge, VerificationBadge, DemoBadge } from './StatusBadges';

export function DashboardView({ data, notifications, onNavigate, onMarkRead }) {
  const metrics = data?.metrics || {
    total_lost: 0,
    total_found: 0,
    potential_matches: 0,
    recovered_items: 0,
    unread_notifications: 0
  };
  const investigations = data?.recent_investigations || [];
  const matches = data?.recent_matches || [];

  const kpis = [
    {
      label: 'Total Lost Reports',
      value: metrics.total_lost,
      icon: AlertCircle,
      accent: 'from-rose-500/20 to-rose-500/5 border-rose-500/25 text-rose-300'
    },
    {
      label: 'Total Found Reports',
      value: metrics.total_found,
      icon: Search,
      accent: 'from-cyan-500/20 to-cyan-500/5 border-cyan-500/25 text-cyan-300'
    },
    {
      label: 'Potential Matches',
      value: metrics.potential_matches,
      icon: Sparkles,
      accent: 'from-violet-500/20 to-violet-500/5 border-violet-500/25 text-violet-300'
    },
    {
      label: 'Recovered Items',
      value: metrics.recovered_items,
      icon: PackageCheck,
      accent: 'from-emerald-500/20 to-emerald-500/5 border-emerald-500/25 text-emerald-300'
    }
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[#0D1326] border border-slate-800/80 rounded-2xl p-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Findly AI Command Center
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Autonomous multi-agent Lost &amp; Found investigation, verification, and recovery pipeline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onNavigate('report', 'lost')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-semibold shadow-lg shadow-violet-900/30 transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Report Lost Item
          </button>
          <button
            onClick={() => onNavigate('report', 'found')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-cyan-500/35 text-cyan-300 text-sm font-semibold transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Report Found Item
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`bg-gradient-to-br ${kpi.accent} border rounded-2xl p-4 sm:p-5 backdrop-blur-sm`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300 uppercase tracking-wider">
                  {kpi.label}
                </span>
                <Icon className="w-5 h-5 opacity-80" />
              </div>
              <div className="mt-3 text-3xl font-extrabold text-white tracking-tight">
                {kpi.value}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Investigations & Live Agent Status */}
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-[#0D1326] border border-slate-800/80 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 text-cyan-400" />
                <h2 className="text-base font-semibold text-white">Recent Agent Investigations</h2>
              </div>
              <button
                onClick={() => onNavigate('investigations')}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
              >
                Live Inspector <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {investigations.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-400 border border-dashed border-slate-800 rounded-xl">
                No investigations yet. Submit a Lost or Found report to trigger the 5-agent pipeline.
              </div>
            ) : (
              <div className="space-y-3">
                {investigations.slice(0, 5).map((inv) => (
                  <div
                    key={inv.id}
                    className="p-4 rounded-xl bg-[#090E1D] border border-slate-800/90 hover:border-indigo-500/40 transition"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-400">{inv.id}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${inv.report_type === 'lost' ? 'bg-rose-500/15 text-rose-300' : 'bg-cyan-500/15 text-cyan-300'}`}>
                          {inv.report_type}
                        </span>
                        <span className="text-sm font-medium text-white">{inv.report_title}</span>
                        {inv.report_is_demo && <DemoBadge />}
                      </div>
                      <AgentStatusPill status={inv.status === 'completed' ? 'success' : inv.status} label={inv.status} />
                    </div>
                    <p className="text-xs text-slate-400 mt-1.5">{inv.summary}</p>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {(inv.agent_runs || []).map((run) => (
                        <AgentStatusPill
                          key={run.id}
                          status={run.status}
                          label={run.agent_name.replace(' Agent', '')}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Potential Matches Table */}
          <div className="bg-[#0D1326] border border-slate-800/80 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-violet-400" />
                <h2 className="text-base font-semibold text-white">Candidate Matches</h2>
              </div>
              <button
                onClick={() => onNavigate('matches')}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
              >
                Verify &amp; Recover <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {matches.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-400 border border-dashed border-slate-800 rounded-xl">
                No candidate matches detected yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="py-2.5 pr-3">Match</th>
                      <th className="py-2.5 pr-3">Lost / Found Pair</th>
                      <th className="py-2.5 pr-3">Confidence</th>
                      <th className="py-2.5 pr-3">Verification</th>
                      <th className="py-2.5">Recovery</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-sm">
                    {matches.map((m) => (
                      <tr
                        key={m.id}
                        onClick={() => onNavigate('matches')}
                        className="hover:bg-slate-800/35 cursor-pointer transition"
                      >
                        <td className="py-3 pr-3 font-mono text-xs text-slate-300">{m.id}</td>
                        <td className="py-3 pr-3">
                          <div className="text-white font-medium truncate max-w-[220px]">
                            {m.lost_report?.title || m.lost_report_id}
                          </div>
                          <div className="text-xs text-slate-400 truncate max-w-[220px]">
                            ↔ {m.found_report?.title || m.found_report_id}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <ConfidenceBadge confidence={m.confidence} score={m.overall_score} />
                        </td>
                        <td className="py-3 pr-3">
                          <VerificationBadge status={m.verification_status} />
                        </td>
                        <td className="py-3">
                          <span className="text-xs capitalize text-slate-300">
                            {m.recovery_status.replace(/_/g, ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Activity & Notifications Feed */}
        <div className="bg-[#0D1326] border border-slate-800/80 rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-indigo-400" />
              <h2 className="text-base font-semibold text-white">Activity &amp; Alerts</h2>
            </div>
            {metrics.unread_notifications > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
                {metrics.unread_notifications} new
              </span>
            )}
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto max-h-[540px] pr-1">
            {notifications.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-400 border border-dashed border-slate-800 rounded-xl">
                No notifications yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.is_read && onMarkRead(n.id)}
                  className={`p-3.5 rounded-xl border transition cursor-pointer ${
                    n.is_read
                      ? 'bg-[#090E1D]/60 border-slate-800/60 opacity-75'
                      : 'bg-indigo-950/25 border-indigo-500/35 hover:border-cyan-400/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{n.title}</span>
                    {!n.is_read && <span className="w-2 h-2 rounded-full bg-cyan-400 mt-1 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{n.message}</p>
                  <div className="text-[10px] text-slate-500 mt-2 font-mono">
                    {new Date(n.created_at).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
