import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  Lock,
  Download,
  CheckCircle2,
  AlertOctagon,
  LogOut,
  Radio,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';
import {
  inspectorLogin,
  inspectorOverview,
  updateBatchStatus,
  downloadInspectorCsv,
} from '../lib/api.js';
import { simulateLiveReports } from '../lib/demoCases.js';
import { getPref, setPref } from '../lib/storage.js';
import { useApp } from '../context/AppContext.jsx';
import { SkeletonCard } from '../components/StatusBadge.jsx';

const PIE_COLORS = { GREEN: '#16a34a', YELLOW: '#d97706', RED: '#dc2626' };

export default function Inspector() {
  const { liveRefreshTick, bumpLiveRefresh } = useApp();
  const [authed, setAuthed] = useState(() => Boolean(getPref('inspectorToken', '')));
  const [password, setPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busyBatch, setBusyBatch] = useState('');
  const [simulating, setSimulating] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await inspectorOverview();
      setData(res);
    } catch (err) {
      if (err.status === 401) {
        setPref('inspectorToken', '');
        setAuthed(false);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authed) loadData();
  }, [authed, liveRefreshTick]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginErr('');
    try {
      await inspectorLogin(password);
      setAuthed(true);
      setPassword('');
    } catch (err) {
      setLoginErr(err.message || 'Login failed.');
    }
  };

  const handleLogout = () => {
    setPref('inspectorToken', '');
    setAuthed(false);
    setData(null);
  };

  const handleStatus = async (batchNo, status) => {
    setBusyBatch(batchNo);
    try {
      await updateBatchStatus(batchNo, status);
      await loadData();
    } finally {
      setBusyBatch('');
    }
  };

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      await simulateLiveReports(2);
      bumpLiveRefresh();
    } finally {
      setSimulating(false);
    }
  };

  if (!authed) {
    return (
      <div className="max-w-md mx-auto mt-6 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-card space-y-5">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-brand-700 text-white flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Inspector Dashboard</h1>
          <p className="text-xs text-slate-500">
            Protected with <code className="font-mono bg-slate-100 px-1 rounded">INSPECTOR_PASSWORD</code> from{' '}
            <code className="font-mono bg-slate-100 px-1 rounded">.env</code>.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter inspector password"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            required
          />
          {loginErr && <p className="text-xs font-medium text-red-700">{loginErr}</p>}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-brand-700 text-white font-bold text-sm hover:bg-brand-800 transition"
          >
            Sign In
          </button>
        </form>

        <p className="text-[11px] text-center text-slate-400">
          Default demo password in <code>.env.example</code>: <code>medicheck-demo-2026</code>
        </p>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <SkeletonCard rows={2} />
        <SkeletonCard rows={5} />
      </div>
    );
  }

  const pieData = data
    ? ['GREEN', 'YELLOW', 'RED'].map((k) => ({ name: k, value: data.verdictSplit?.[k] || 0 }))
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-brand-700" />
            Inspector Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Drug-control triage overview of flagged batches, citizen reports, and scan signals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSimulate}
            disabled={simulating}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-50 border border-brand-200 text-brand-800 text-xs font-semibold hover:bg-brand-100"
          >
            <Radio className="w-3.5 h-3.5" /> {simulating ? 'Adding...' : 'Simulate live'}
          </button>
          <button
            type="button"
            onClick={() => downloadInspectorCsv(data?.flaggedBatches || [])}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Scans', value: data?.totals?.scans ?? 0, tone: 'text-brand-800' },
          { label: 'Community Reports', value: data?.totals?.reports ?? 0, tone: 'text-amber-700' },
          { label: 'Flagged / Escalated', value: data?.totals?.flagged ?? 0, tone: 'text-red-700' },
          { label: 'Active Recalls', value: data?.totals?.recalls ?? 0, tone: 'text-slate-900' },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card">
            <p className="text-xs font-semibold text-slate-500">{k.label}</p>
            <p className={`text-3xl font-black mt-1 ${k.tone}`}>{k.value}</p>
          </div>
        ))}
      </section>

      {/* Charts row */}
      <section className="grid lg:grid-cols-3 gap-4">
        {/* Verdict Split Pie */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h2 className="font-bold text-slate-900 text-sm mb-2">Scan Verdicts (R / Y / G)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={PIE_COLORS[entry.name]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-4 text-xs font-semibold">
            {pieData.map((d) => (
              <span key={d.name} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: PIE_COLORS[d.name] }} />
                {d.name}: {d.value}
              </span>
            ))}
          </div>
        </div>

        {/* Reports by District */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h2 className="font-bold text-slate-900 text-sm mb-2">Reports by District</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(data?.reportsByDistrict || []).slice(0, 7)} layout="vertical" margin={{ left: 6, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="district" width={88} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f766e" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Reports Over Time */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h2 className="font-bold text-slate-900 text-sm mb-2">Reports Over Time</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.reportsOverTime || []} margin={{ left: -12, right: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Top suspicious manufacturers & batches */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-2.5">
          <h2 className="font-bold text-slate-900 text-sm">Top Reported Manufacturers</h2>
          <ul className="divide-y divide-slate-100 text-xs">
            {(data?.topManufacturers || []).map((m) => (
              <li key={m.manufacturer} className="py-2 flex items-center justify-between gap-2">
                <span className="font-medium text-slate-800 truncate">{m.manufacturer}</span>
                <span className="font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded-full">
                  {m.report_count} reports
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-2.5">
          <h2 className="font-bold text-slate-900 text-sm">Top Suspicious Batches</h2>
          <ul className="divide-y divide-slate-100 text-xs">
            {(data?.topBatches || []).slice(0, 8).map((b) => (
              <li key={b.batch_no} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-mono font-bold text-slate-900">{b.batch_no}</span>
                  <span className="text-slate-500 ml-2 truncate">{b.medicine_name}</span>
                </div>
                <span className="font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full shrink-0">
                  {b.report_count} reports
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Flagged Batches Action Table */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3 overflow-x-auto">
        <h2 className="font-bold text-slate-900 text-sm">Flagged Batches Queue</h2>
        <table className="w-full text-xs text-left min-w-[640px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3">Batch</th>
              <th className="py-2 px-3">Medicine</th>
              <th className="py-2 px-3">Reports</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 pl-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.flaggedBatches || []).map((b) => {
              const badgeCls =
                b.status === 'escalated'
                  ? 'bg-red-100 text-red-900 border-red-300'
                  : b.status === 'verified'
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                    : 'bg-amber-100 text-amber-900 border-amber-300';
              return (
                <tr key={b.batch_no}>
                  <td className="py-2.5 pr-3 font-mono font-bold text-slate-900">
                    {b.batch_no}
                    {b.is_recalled ? (
                      <span className="ml-1.5 text-[10px] bg-red-600 text-white px-1.5 py-0.5 rounded">RECALL</span>
                    ) : null}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{b.medicine_name}</td>
                  <td className="py-2.5 px-3 font-bold">{b.report_count}</td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded-full border font-bold uppercase text-[10px] ${badgeCls}`}>
                      {b.status}
                    </span>
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      disabled={busyBatch === b.batch_no || b.status === 'verified'}
                      onClick={() => handleStatus(b.batch_no, 'verified')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold hover:bg-emerald-100 disabled:opacity-40"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark verified
                    </button>
                    <button
                      type="button"
                      disabled={busyBatch === b.batch_no || b.status === 'escalated'}
                      onClick={() => handleStatus(b.batch_no, 'escalated')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-800 font-semibold hover:bg-red-100 disabled:opacity-40"
                    >
                      <AlertOctagon className="w-3.5 h-3.5" /> Escalate
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
