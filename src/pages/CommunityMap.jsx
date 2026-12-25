import React, { useEffect, useState } from 'react';
import { MapPin, Filter, Radio, CheckCircle2 } from 'lucide-react';
import { fetchReports } from '../lib/api.js';
import { simulateLiveReports } from '../lib/demoCases.js';
import { useApp } from '../context/AppContext.jsx';
import MapView from '../components/MapView.jsx';
import { SkeletonCard } from '../components/StatusBadge.jsx';

export default function CommunityMap() {
  const { liveRefreshTick, bumpLiveRefresh } = useApp();
  const [medicine, setMedicine] = useState('');
  const [days, setDays] = useState(90);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchReports({ medicine, days }).then((res) => {
      if (!active) return;
      setReports(res.items || []);
      setLoading(false);
    });
    return () => { active = false; };
  }, [medicine, days, liveRefreshTick]);

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const added = await simulateLiveReports(3);
      bumpLiveRefresh();
      setToast(`Added ${added.length} live report(s) across ${added.map((a) => a.city).join(', ')}.`);
      setTimeout(() => setToast(''), 4500);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <MapPin className="w-6 h-6 text-brand-700" />
            Community Report Map
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Heatmap-style clusters of anonymous batch reports across India (demo data).
          </p>
        </div>

        <button
          type="button"
          onClick={handleSimulate}
          disabled={simulating}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800 disabled:opacity-60 transition shadow-sm"
        >
          <Radio className="w-4 h-4" />
          {simulating ? 'Simulating...' : 'Simulate live reports'}
        </button>
      </div>

      {toast && (
        <div className="flex items-center gap-2 text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3.5 py-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
            <Filter className="w-3.5 h-3.5" /> Filter by medicine or batch
          </label>
          <input
            value={medicine}
            onChange={(e) => setMedicine(e.target.value)}
            placeholder="e.g. Amoxicare, NR250911R..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-brand-600"
          />
        </div>

        <div>
          <label className="text-xs font-bold text-slate-600 block mb-1">Date range</label>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-medium bg-white"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={365}>Last 1 year</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-slate-600 pb-2">
          Showing <span className="font-bold text-brand-800">{reports.length}</span> report(s)
        </div>
      </div>

      {/* Map */}
      {loading && reports.length === 0 ? (
        <SkeletonCard rows={6} />
      ) : (
        <MapView points={reports} mode="reports" heightClass="h-[440px]" />
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-amber-600 inline-block" /> 1–2 reports
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-orange-600 inline-block" /> 3–4 reports (Auto-flagged)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> 5+ reports (Cluster alert)
        </span>
      </div>

      {/* Recent reports list */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <h2 className="font-bold text-slate-900 text-sm">Recent Anonymous Reports</h2>
        <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto scrollbar-thin">
          {reports.slice(0, 20).map((r) => (
            <div key={r.id} className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs">
              <div>
                <p className="font-bold text-slate-800">
                  {r.medicine_name}{' '}
                  <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 ml-1">
                    {r.batch_no}
                  </span>
                </p>
                <p className="text-slate-600 mt-0.5">{r.note || 'Reported via MediCheck'}</p>
              </div>
              <div className="text-right text-[11px] text-slate-500 shrink-0">
                <p className="font-semibold text-slate-700">{r.city || r.district}</p>
                <p>{new Date(r.created_at).toLocaleDateString('en-IN')}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
