import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ScanLine,
  Search,
  FlaskConical,
  Volume2,
  MapPin,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Lock,
  Radio,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { fetchRecalls, fetchReportStats, searchMedicines } from '../lib/api.js';
import { DEMO_CASES, simulateLiveReports } from '../lib/demoCases.js';
import { savePendingReview } from '../lib/storage.js';
import { SUPPORTED_LANGUAGES } from '../i18n/index.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export default function Home() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { demoMode, setDemoMode, voiceFirst, setVoiceFirst, lang, setLang, liveRefreshTick, bumpLiveRefresh } = useApp();

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [stats, setStats] = useState({ totalReports: 60, flaggedBatches: 12, totalScans: 36 });
  const [recalls, setRecalls] = useState([]);
  const [simulating, setSimulating] = useState(false);
  const [simToast, setSimToast] = useState('');

  useEffect(() => {
    fetchReportStats().then((s) => {
      if (s && typeof s.totalReports === 'number') setStats(s);
    });
    fetchRecalls().then((r) => setRecalls((r?.items || []).slice(0, 4)));
  }, [liveRefreshTick]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      const res = await searchMedicines(trimmed);
      setSearchResults((res.items || []).slice(0, 6));
      setSearching(false);
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  const handleOpenDemoCase = (demoCase) => {
    savePendingReview({
      fields: demoCase.fields,
      confidence: demoCase.confidence,
      ocrText: demoCase.fields.ocrText,
      ocrConfidence: demoCase.fields.ocrConfidence,
      packagingSimilarityPct: demoCase.fields.packagingSimilarityPct,
      fontInconsistency: demoCase.fields.fontInconsistency,
      demoLabel: demoCase.label,
      fromDemo: true,
    });
    navigate('/review');
  };

  const handleSelectMedicine = (med) => {
    savePendingReview({
      fields: {
        name: med.name,
        composition: med.composition,
        strength: med.strength,
        batchNo: '',
        mfgDate: '',
        expDate: '',
        manufacturer: med.manufacturer,
        licenceNo: med.licence_no,
        mrp: String(Math.round((med.mrp_min + med.mrp_max) / 2)),
        barcode: med.gtin || '',
      },
      confidence: {
        name: 100, composition: 100, strength: 100, batchNo: 0, mfgDate: 0, expDate: 0, manufacturer: 100, licenceNo: 100, mrp: 70, barcode: 95,
      },
      ocrConfidence: 100,
      fromSearch: true,
    });
    navigate('/review');
  };

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const added = await simulateLiveReports(2);
      bumpLiveRefresh();
      setSimToast(`Added ${added.length} live demo report(s): ${added.map((a) => `${a.batch_no} (${a.city})`).join(', ')}`);
      setTimeout(() => setSimToast(''), 5500);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero section */}
      <section className="rounded-3xl bg-gradient-to-br from-brand-800 via-brand-700 to-teal-600 text-white p-6 sm:p-8 shadow-card relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="relative max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur px-3 py-1 rounded-full text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-brand-200" />
            <span>{t('tagline')}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            {t('home.heroTitle')}
          </h1>
          <p className="text-brand-100 text-sm sm:text-base max-w-xl">
            {t('home.heroSub')}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/scan"
              role="button"
              className="inline-flex items-center gap-2 bg-white text-brand-900 font-bold px-5 py-3.5 rounded-2xl shadow-lg hover:bg-brand-50 transition text-sm sm:text-base"
            >
              <ScanLine className="w-5 h-5" />
              {t('home.scanBtn')}
            </Link>

            <button
              type="button"
              onClick={() => setDemoMode(!demoMode)}
              className={`inline-flex items-center gap-2 font-semibold px-4 py-3.5 rounded-2xl border transition text-sm ${
                demoMode
                  ? 'bg-amber-400 text-amber-950 border-amber-300 shadow'
                  : 'bg-white/15 text-white border-white/30 hover:bg-white/25'
              }`}
            >
              <FlaskConical className="w-4 h-4" />
              {demoMode ? t('home.demoModeOn') : t('home.demoMode')}
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-brand-100/90 pt-1">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>{t('privacyNote')}</span>
          </div>
        </div>
      </section>

      {/* Search by Name + Quick Controls */}
      <section className="grid md:grid-cols-3 gap-4">
        <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Search className="w-4 h-4 text-brand-700" />
            <span>{t('home.searchBtn')}</span>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('home.searchPlaceholder')}
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            />
          </div>
          {searching && <p className="text-xs text-slate-500">Searching sample registry...</p>}
          {searchResults.length > 0 && (
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {searchResults.map((med) => (
                <li key={med.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectMedicine(med)}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-brand-50 flex items-center justify-between gap-2 transition"
                  >
                    <div>
                      <p className="font-semibold text-sm text-slate-900">{med.name}</p>
                      <p className="text-xs text-slate-500">
                        {med.composition} · {med.strength} · {med.manufacturer}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-brand-700 shrink-0">
                      ₹{med.mrp_min}–₹{med.mrp_max} &rarr;
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Language & Voice-First Accessibility Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">Language</p>
            <div className="grid grid-cols-2 gap-2">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`py-2 rounded-xl text-xs font-semibold border transition ${
                    lang === l.code
                      ? 'bg-brand-700 text-white border-brand-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-brand-50'
                  }`}
                >
                  {l.native}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setVoiceFirst(!voiceFirst)}
            className={`w-full flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition ${
              voiceFirst
                ? 'bg-brand-50 border-brand-400 text-brand-900'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Volume2 className={`w-5 h-5 ${voiceFirst ? 'text-brand-700' : 'text-slate-500'}`} />
              <div>
                <p className="text-xs font-bold">{t('home.voiceFirst')}</p>
                <p className="text-[11px] text-slate-500">{t('home.voiceFirstDesc')}</p>
              </div>
            </div>
            <span
              className={`w-9 h-5 rounded-full relative transition ${voiceFirst ? 'bg-brand-700' : 'bg-slate-300'}`}
            >
              <span
                className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition ${voiceFirst ? 'left-4' : 'left-0.5'}`}
              />
            </span>
          </button>
        </div>
      </section>

      {/* Live Quick Stats */}
      <section className="grid grid-cols-3 gap-3 sm:gap-4">
        {[
          { label: t('home.quickStatsScans'), value: stats.totalScans, color: 'text-brand-700' },
          { label: t('home.quickStatsReports'), value: stats.totalReports, color: 'text-amber-700' },
          { label: t('home.quickStatsFlagged'), value: stats.flaggedBatches, color: 'text-red-700' },
        ].map((st) => (
          <div key={st.label} className="bg-white rounded-2xl border border-slate-200 p-4 text-center shadow-card">
            <p className={`text-2xl sm:text-3xl font-extrabold ${st.color}`}>{st.value}</p>
            <p className="text-[11px] sm:text-xs font-medium text-slate-600 mt-1">{st.label}</p>
          </div>
        ))}
      </section>

      {/* Demo Mode Cases Panel (always prominent when toggled, collapsible compact preview otherwise) */}
      <section className={`rounded-2xl border p-5 shadow-card space-y-4 ${demoMode ? 'bg-amber-50/70 border-amber-300' : 'bg-white border-slate-200'}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-amber-600" />
              {t('home.demoCasesTitle')}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">{t('home.demoCasesSub')}</p>
          </div>
          <button
            type="button"
            onClick={handleSimulate}
            disabled={simulating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800 disabled:opacity-60 transition shadow-sm"
          >
            <Radio className="w-3.5 h-3.5" />
            {simulating ? 'Adding...' : t('home.simulateReports')}
          </button>
        </div>

        {simToast && (
          <div className="flex items-center gap-2 text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{simToast}</span>
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DEMO_CASES.map((dc) => (
            <button
              key={dc.id}
              type="button"
              onClick={() => handleOpenDemoCase(dc)}
              className="text-left bg-white rounded-xl border border-slate-200 p-4 hover:border-brand-500 hover:shadow-md transition flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge verdict={dc.badge} size="sm" />
                  <span className="text-[11px] font-mono text-slate-400">{dc.fields.batchNo}</span>
                </div>
                <p className="font-bold text-sm text-slate-900">{dc.label}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{dc.description}</p>
              </div>
              <span className="text-xs font-semibold text-brand-700 inline-flex items-center gap-1">
                {t('home.checkCase')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Active Recalls & Community Map teaser */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm sm:text-base">
              <AlertTriangle className="w-4 h-4 text-red-600" />
              {t('home.recentRecalls')}
            </h2>
            <span className="text-[11px] font-semibold text-slate-400">DEMO DATA</span>
          </div>
          <ul className="space-y-2">
            {recalls.map((rc) => (
              <li key={rc.id} className="p-3 rounded-xl bg-red-50/60 border border-red-100 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-red-900">{rc.medicine_name}</span>
                  <span className="font-mono text-[11px] bg-white border border-red-200 px-1.5 py-0.5 rounded text-red-800">
                    {rc.batch_no}
                  </span>
                </div>
                <p className="text-slate-600">{rc.reason}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm sm:text-base">
              <MapPin className="w-4 h-4 text-brand-700" />
              Community Alert Network
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Every anonymous report updates the India-wide community map. Once a batch receives <strong>3 or more reports</strong>, MediCheck automatically flags it for the Inspector Dashboard.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/map"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800 transition"
            >
              <MapPin className="w-4 h-4" />
              {t('home.viewAllMap')}
            </Link>
            <Link
              to="/about"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
            >
              How it works
            </Link>
          </div>
        </div>
      </section>

      {/* Always-visible indicative disclaimer */}
      <p className="text-center text-xs text-slate-500 pt-1">
        {t('disclaimer')}
      </p>
    </div>
  );
}
