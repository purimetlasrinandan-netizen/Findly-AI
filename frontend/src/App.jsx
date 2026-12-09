import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  Cpu,
  Sparkles,
  FolderOpen,
  ShieldAlert,
  CheckCircle2,
  Menu,
  X
} from 'lucide-react';
import { api } from './api';
import { DashboardView } from './components/DashboardView';
import { ReportFormView } from './components/ReportFormView';
import { InvestigationsView } from './components/InvestigationsView';
import { MatchesView } from './components/MatchesView';
import { ReportsListView } from './components/ReportsListView';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'report', label: 'Report Item', icon: PlusCircle },
  { id: 'investigations', label: 'Live Investigations', icon: Cpu },
  { id: 'matches', label: 'Matches & Recovery', icon: Sparkles },
  { id: 'reports', label: 'All Reports', icon: FolderOpen }
];

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [reportDefaultType, setReportDefaultType] = useState('lost');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState({ gemini_configured: false, vision_mode: 'fallback' });
  const [dashboard, setDashboard] = useState(null);
  const [investigations, setInvestigations] = useState([]);
  const [matches, setMatches] = useState([]);
  const [reports, setReports] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [banner, setBanner] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [h, d, inv, m, r, n] = await Promise.all([
        api.health(),
        api.dashboard(),
        api.listInvestigations(),
        api.listMatches(),
        api.listReports(),
        api.listNotifications()
      ]);
      setHealth(h);
      setDashboard(d);
      setInvestigations(inv.investigations || []);
      setMatches(m.matches || []);
      setReports(r.reports || []);
      setNotifications(n.notifications || []);
    } catch (err) {
      console.error('Failed to load Findly AI state:', err);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleNavigate = (tab, subParam) => {
    if (tab === 'report' && (subParam === 'lost' || subParam === 'found')) {
      setReportDefaultType(subParam);
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handleReportSubmitted = async (result) => {
    await loadAll();
    setBanner(
      `Report ${result.report.id} saved & 5-agent investigation completed (${result.matches_found} candidate match(es) found).`
    );
    setActiveTab(result.matches_found > 0 ? 'matches' : 'investigations');
  };

  const handleMarkRead = async (id) => {
    await api.markNotificationRead(id);
    await loadAll();
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#080D1B]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-950/60 font-extrabold text-white text-sm">
              FA
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-white flex items-center gap-2">
                Findly AI
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Detective
                </span>
              </div>
              <div className="text-[11px] text-slate-400 hidden sm:block">
                Multi-Agent Lost &amp; Found Intelligence
              </div>
            </div>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigate(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600/20 text-cyan-300 border border-indigo-500/40'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                  {item.id === 'matches' && matches.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-violet-500/30 text-violet-200">
                      {matches.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium border ${
                health.gemini_configured
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/35 text-amber-300'
              }`}
            >
              {health.gemini_configured ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Gemini Vision Active
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Fallback Vision Mode
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg bg-slate-800/80 text-slate-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-[#0A1022] px-4 py-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium ${
                    activeTab === item.id ? 'bg-indigo-600/25 text-cyan-300' : 'text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {banner && (
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-200 text-sm">
            <span>{banner}</span>
            <button onClick={() => setBanner('')} className="text-xs underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            data={dashboard}
            notifications={notifications}
            onNavigate={handleNavigate}
            onMarkRead={handleMarkRead}
          />
        )}

        {activeTab === 'report' && (
          <ReportFormView
            key={reportDefaultType}
            initialType={reportDefaultType}
            onSubmitted={handleReportSubmitted}
          />
        )}

        {activeTab === 'investigations' && (
          <InvestigationsView investigations={investigations} onRefresh={loadAll} />
        )}

        {activeTab === 'matches' && (
          <MatchesView matches={matches} onRefresh={loadAll} />
        )}

        {activeTab === 'reports' && (
          <ReportsListView reports={reports} />
        )}
      </main>
    </div>
  );
}
