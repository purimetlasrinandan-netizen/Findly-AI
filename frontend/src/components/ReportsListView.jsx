import React, { useState } from 'react';
import { MapPin, Clock, Eye, Lock } from 'lucide-react';
import { DemoBadge } from './StatusBadges';

export function ReportsListView({ reports }) {
  const [filter, setFilter] = useState('all');

  const filtered = reports.filter((r) => (filter === 'all' ? true : r.type === filter));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#0D1326] border border-slate-800/80 rounded-2xl p-5">
        <div>
          <h1 className="text-xl font-bold text-white">Lost &amp; Found Reports Directory</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Private ownership characteristics are strictly hidden from public listings.
          </p>
        </div>
        <div className="inline-flex p-1 rounded-xl bg-[#070B14] border border-slate-800">
          {['all', 'lost', 'found'].map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer transition ${
                filter === t ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#0D1326] border border-dashed border-slate-800 rounded-2xl p-10 text-center text-slate-400 text-sm">
          No reports found for this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((r) => (
            <div key={r.id} className="bg-[#0D1326] border border-slate-800/90 rounded-2xl p-4 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-400">{r.id}</span>
                  <div className="flex items-center gap-1.5">
                    {r.is_demo && <DemoBadge />}
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${r.type === 'lost' ? 'bg-rose-500/15 text-rose-300' : 'bg-cyan-500/15 text-cyan-300'}`}>
                      {r.type}
                    </span>
                  </div>
                </div>

                {r.image_path && (
                  <img src={r.image_path} alt={r.title} className="w-full h-36 object-cover rounded-xl border border-slate-800" />
                )}

                <div>
                  <h3 className="text-base font-semibold text-white">{r.title}</h3>
                  <div className="text-xs text-violet-300 mt-0.5">{r.category}</div>
                  <p className="text-xs text-slate-300 mt-1.5 line-clamp-3">{r.description}</p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800/80 space-y-1.5 text-[11px] text-slate-400">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400" /> {r.location_name}
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-400" /> {new Date(r.occurred_at).toLocaleString()}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Eye className="w-3 h-3" />
                    {r.vision_analysis?.ai_used ? 'Gemini Vision' : r.vision_status.replace(/_/g, ' ')}
                  </span>
                  {r.has_private_characteristics && (
                    <span className="inline-flex items-center gap-1 text-violet-300">
                      <Lock className="w-3 h-3" /> {r.private_characteristics_count} private trait(s)
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
