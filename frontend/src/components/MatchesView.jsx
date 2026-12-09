import React, { useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Handshake,
  MapPin,
  Clock,
  Lock,
  Loader2
} from 'lucide-react';
import { api } from '../api';
import { ConfidenceBadge, VerificationBadge, DemoBadge } from './StatusBadges';

export function MatchesView({ matches, onRefresh }) {
  const [selectedId, setSelectedId] = useState(matches[0]?.id || null);
  const [answers, setAnswers] = useState({});
  const [handoverLocation, setHandoverLocation] = useState('Campus Security Desk');
  const [handoverTime, setHandoverTime] = useState('Tomorrow 2:00 PM');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const selected = matches.find((m) => m.id === selectedId) || matches[0] || null;

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.verifyMatch(selected.id, answers);
      setFeedback({
        type: res.evaluation.passed ? 'success' : 'error',
        text: res.evaluation.passed
          ? `Ownership verified (${res.evaluation.score_percent}% match). Recovery Agent unlocked!`
          : `Verification did not pass (${res.evaluation.score_percent}%). Please check private details.`
      });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handlePlanHandover = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      await api.recoveryAction(selected.id, {
        action: 'plan_handover',
        handover_location: handoverLocation,
        handover_time: handoverTime,
        handover_notes: handoverNotes
      });
      setFeedback({ type: 'success', text: 'Handover scheduled and parties notified.' });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmParty = async (party) => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.recoveryAction(selected.id, { action: 'confirm_recovery', party });
      setFeedback({
        type: 'success',
        text: res.result.fully_recovered
          ? 'Both parties confirmed! Item marked as RECOVERED.'
          : `${party === 'owner' ? 'Owner' : 'Finder'} confirmation recorded. Waiting for the other party.`
      });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (matches.length === 0) {
    return (
      <div className="bg-[#0D1326] border border-dashed border-slate-800 rounded-2xl p-10 text-center text-slate-400 text-sm">
        No candidate matches yet. Submit both a Lost and a Found report to run matching &amp; verification.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left List */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 px-1">
          Candidate Matches ({matches.length})
        </h2>
        {matches.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setSelectedId(m.id);
              setFeedback(null);
              setAnswers({});
            }}
            className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
              selected?.id === m.id
                ? 'bg-indigo-950/35 border-cyan-400/50 shadow-lg shadow-cyan-950/20'
                : 'bg-[#0D1326] border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-slate-400">{m.id}</span>
              <ConfidenceBadge confidence={m.confidence} score={m.overall_score} />
            </div>
            <div className="mt-2 text-sm font-semibold text-white truncate">
              {m.lost_report?.title}
            </div>
            <div className="text-xs text-slate-400 truncate mt-0.5">
              ↔ {m.found_report?.title}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <VerificationBadge status={m.verification_status} />
              {(m.lost_report?.is_demo || m.found_report?.is_demo) && <DemoBadge />}
            </div>
          </button>
        ))}
      </div>

      {/* Right Detail */}
      {selected && (
        <div className="lg:col-span-2 space-y-5">
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-sm ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Match Overview Card */}
          <div className="bg-[#0D1326] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-400" />
                  <span className="font-mono text-xs text-cyan-400">{selected.id}</span>
                  <VerificationBadge status={selected.verification_status} />
                </div>
                <h2 className="text-lg font-bold text-white mt-1">
                  {selected.lost_report?.title} ↔ {selected.found_report?.title}
                </h2>
                <p className="text-xs text-amber-300/90 mt-1">
                  Note: Match score indicates candidate similarity only — never proof of ownership.
                </p>
              </div>
              <ConfidenceBadge confidence={selected.confidence} score={selected.overall_score} />
            </div>

            {/* Side-by-side Lost vs Found */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-3.5 rounded-xl bg-[#080C18] border border-slate-800">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300 mb-1">
                  Lost Report ({selected.lost_report_id})
                </div>
                {selected.lost_report?.image_path && (
                  <img
                    src={selected.lost_report.image_path}
                    alt="Lost item"
                    className="w-full h-32 object-cover rounded-lg mb-2 border border-slate-800"
                  />
                )}
                <p className="text-xs text-slate-300">{selected.lost_report?.description}</p>
                <div className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-rose-400" /> {selected.lost_report?.location_name}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#080C18] border border-slate-800">
                <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 mb-1">
                  Found Report ({selected.found_report_id})
                </div>
                {selected.found_report?.image_path && (
                  <img
                    src={selected.found_report.image_path}
                    alt="Found item"
                    className="w-full h-32 object-cover rounded-lg mb-2 border border-slate-800"
                  />
                )}
                <p className="text-xs text-slate-300">{selected.found_report?.description}</p>
                {selected.found_report?.additional_observations && (
                  <p className="text-[11px] text-cyan-300/80 mt-1">
                    Obs: {selected.found_report.additional_observations}
                  </p>
                )}
                <div className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-cyan-400" /> {selected.found_report?.location_name}
                </div>
              </div>
            </div>

            {/* Weighted Factor Breakdown */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                Weighted Matching Factors
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {Object.entries(selected.factors || {}).map(([key, val]) => (
                  <div key={key} className="p-2.5 rounded-xl bg-[#080C18] border border-slate-800/80">
                    <div className="text-[11px] text-slate-400 capitalize">{key.replace(/_/g, ' ')}</div>
                    <div className="flex items-baseline justify-between mt-1">
                      <span className="text-sm font-bold text-white">{val.score}%</span>
                      <span className="text-[10px] font-mono text-slate-500">w={Math.round(val.weight * 100)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Supporting vs Contradicting */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl bg-emerald-950/15 border border-emerald-500/25">
                <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5 mb-2">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Supporting Evidence
                </div>
                <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
                  {(selected.supporting_reasons || []).length > 0
                    ? selected.supporting_reasons.map((r, i) => <li key={i}>{r}</li>)
                    : <li>No strong supporting signals</li>}
                </ul>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-950/15 border border-amber-500/25">
                <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5 mb-2">
                  <AlertTriangle className="w-3.5 h-3.5" /> Contradicting Evidence
                </div>
                <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
                  {(selected.contradicting_evidence || []).length > 0
                    ? selected.contradicting_evidence.map((c, i) => <li key={i}>{c}</li>)
                    : <li>No contradicting evidence detected</li>}
                </ul>
              </div>
            </div>
          </div>

          {/* Verification Agent Card */}
          <div className="bg-[#0D1326] border border-indigo-500/30 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-violet-400" />
                <h3 className="text-base font-semibold text-white">Private Ownership Verification</h3>
              </div>
              <VerificationBadge status={selected.verification_status} />
            </div>

            {selected.verification_challenge ? (
              <form onSubmit={handleVerify} className="space-y-3">
                <p className="text-xs text-slate-400">
                  Answer the Verification Agent&apos;s private questions. Expected answers are never exposed to the client.
                </p>
                {selected.verification_challenge.questions.map((q) => (
                  <div key={q.id}>
                    <label className="block text-xs font-medium text-slate-200 mb-1">
                      {q.id}: {q.prompt}
                    </label>
                    <input
                      type="text"
                      required
                      disabled={selected.verification_status === 'verified'}
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      placeholder="Enter your private verification answer..."
                      className="w-full px-3.5 py-2 rounded-xl bg-[#070B14] border border-slate-700 text-white text-sm focus:outline-none focus:border-violet-400 disabled:opacity-60"
                    />
                  </div>
                ))}
                {selected.verification_status !== 'verified' && (
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                    Validate Ownership Server-Side
                  </button>
                )}
              </form>
            ) : (
              <p className="text-xs text-slate-400">No verification challenge generated yet.</p>
            )}
          </div>

          {/* Recovery Agent Card */}
          <div className="bg-[#0D1326] border border-cyan-500/30 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Handshake className="w-4 h-4 text-cyan-400" />
                <h3 className="text-base font-semibold text-white">Recovery &amp; Handover Coordination</h3>
              </div>
              <span className="text-xs font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {selected.recovery_status.replace(/_/g, ' ')}
              </span>
            </div>

            {selected.verification_status !== 'verified' ? (
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-400">
                Handover planning and recovery confirmation are locked until private ownership verification passes.
              </div>
            ) : (
              <div className="space-y-4">
                <form onSubmit={handlePlanHandover} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={handoverLocation}
                    onChange={(e) => setHandoverLocation(e.target.value)}
                    placeholder="Safe handover location"
                    className="px-3 py-2 rounded-xl bg-[#070B14] border border-slate-700 text-white text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={handoverTime}
                    onChange={(e) => setHandoverTime(e.target.value)}
                    placeholder="Proposed time"
                    className="px-3 py-2 rounded-xl bg-[#070B14] border border-slate-700 text-white text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Schedule Handover
                  </button>
                </form>

                {selected.handover_location && (
                  <div className="p-3 rounded-xl bg-[#080C18] border border-slate-800 text-xs text-slate-300 flex flex-wrap gap-4">
                    <span><MapPin className="w-3.5 h-3.5 inline text-cyan-400 mr-1" />{selected.handover_location}</span>
                    <span><Clock className="w-3.5 h-3.5 inline text-violet-400 mr-1" />{selected.handover_time}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={busy || selected.owner_confirmed}
                    onClick={() => handleConfirmParty('owner')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      selected.owner_confirmed
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                    }`}
                  >
                    {selected.owner_confirmed ? '✓ Owner Confirmed Receipt' : 'Confirm Recovery (Owner)'}
                  </button>
                  <button
                    type="button"
                    disabled={busy || selected.finder_confirmed}
                    onClick={() => handleConfirmParty('finder')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      selected.finder_confirmed
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                    }`}
                  >
                    {selected.finder_confirmed ? '✓ Finder Confirmed Handover' : 'Confirm Handover (Finder)'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
