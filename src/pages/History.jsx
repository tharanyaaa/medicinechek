import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Trash2, History as HistoryIcon, ArrowRight } from 'lucide-react';
import { getHistory, clearHistory, saveLastResult } from '../lib/storage.js';
import { exportHistoryPdf } from '../lib/pdf.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export default function History() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('ALL');
  const [items, setItems] = useState(() => getHistory());

  const filtered = useMemo(
    () => (filter === 'ALL' ? items : items.filter((i) => i.verdict === filter)),
    [items, filter]
  );

  const handleOpen = (entry) => {
    if (entry.result) {
      saveLastResult(entry.result);
      navigate('/result');
    }
  };

  const handleClear = () => {
    if (window.confirm('Clear all locally stored scan history?')) {
      clearHistory();
      setItems([]);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <HistoryIcon className="w-6 h-6 text-brand-700" />
            Scan History
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">Stored locally on this device for privacy.</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportHistoryPdf(filtered)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800 disabled:opacity-40 transition"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-red-50 hover:text-red-700 transition"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {['ALL', 'GREEN', 'YELLOW', 'RED'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
              filter === st
                ? 'bg-brand-700 text-white border-brand-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {st} ({st === 'ALL' ? items.length : items.filter((i) => i.verdict === st).length})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 shadow-card">
          No scan records match this filter yet. Scan a strip or run a Demo Mode case to populate your history.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleOpen(item)}
              className="w-full text-left bg-white rounded-2xl border border-slate-200 p-4 shadow-card hover:border-brand-400 transition flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <StatusBadge verdict={item.verdict} size="sm" />
                  <span className="font-bold text-slate-900 truncate">{item.medicineName}</span>
                  {item.batchNo && (
                    <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                      {item.batchNo}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 truncate max-w-xl">{item.topReason}</p>
                <p className="text-[11px] text-slate-400">{new Date(item.createdAt).toLocaleString('en-IN')}</p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <p className="text-lg font-extrabold text-slate-900 leading-none">{item.trustScore}</p>
                  <p className="text-[10px] text-slate-400">/ 100</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
