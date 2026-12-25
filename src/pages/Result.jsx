import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  AlertTriangle,
  XOctagon,
  Flag,
  Share2,
  Volume2,
  VolumeX,
  MapPin,
  Phone,
  ExternalLink,
  ScanLine,
  Info,
} from 'lucide-react';
import { loadLastResult } from '../lib/storage.js';
import { speakText, stopSpeaking } from '../lib/speech.js';
import { DEMO_PHARMACIES } from '../../shared/seedData.js';
import { useApp } from '../context/AppContext.jsx';
import ScoreChart from '../components/ScoreChart.jsx';
import ReportModal from '../components/ReportModal.jsx';
import MapView from '../components/MapView.jsx';

export default function Result() {
  const { t } = useTranslation();
  const { lang, voiceFirst } = useApp();
  const result = loadLastResult();

  const [reportOpen, setReportOpen] = useState(false);
  const [showPharmacies, setShowPharmacies] = useState(false);
  const [showHelpline, setShowHelpline] = useState(false);
  const [reading, setReading] = useState(false);
  const [shareNote, setShareNote] = useState('');

  const buildSpeechSummary = () => {
    if (!result) return '';
    const vText =
      result.verdict === 'GREEN'
        ? t('result.verdictGreen')
        : result.verdict === 'YELLOW'
          ? t('result.verdictYellow')
          : t('result.verdictRed');
    const med = result.matchedMedicine?.name || result.inputFields?.name || 'medicine';
    const topReasons = (result.reasons || []).slice(0, 3).map((r) => r.text).join('. ');
    const safety = result.verdict === 'RED' ? `${t('redSafetyTitle')}. ` : '';
    return `${safety}${med}. ${t('result.scoreLabel')} ${result.trustScore} out of 100. ${vText}. ${topReasons}. ${t('disclaimer')}`;
  };

  useEffect(() => {
    if (result && voiceFirst) {
      setReading(true);
      speakText(buildSpeechSummary(), lang, () => setReading(false));
    }
    return () => stopSpeaking();
  }, [voiceFirst, lang]);

  if (!result) {
    return (
      <div className="max-w-lg mx-auto text-center bg-white rounded-3xl border border-slate-200 p-8 shadow-card space-y-4">
        <Info className="w-10 h-10 text-brand-700 mx-auto" />
        <h1 className="text-xl font-bold text-slate-900">No scan result yet</h1>
        <p className="text-sm text-slate-600">Scan a medicine strip or pick a Demo Mode case from Home to view a Trust Score breakdown.</p>
        <Link
          to="/scan"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-brand-700 text-white font-semibold"
        >
          <ScanLine className="w-4 h-4" /> Start Scan
        </Link>
      </div>
    );
  }

  const theme =
    result.verdict === 'GREEN'
      ? { bg: 'bg-emerald-600', soft: 'bg-emerald-50 border-emerald-200 text-emerald-900', icon: CheckCircle2, label: t('result.verdictGreen') }
      : result.verdict === 'YELLOW'
        ? { bg: 'bg-amber-500', soft: 'bg-amber-50 border-amber-300 text-amber-900', icon: AlertTriangle, label: t('result.verdictYellow') }
        : { bg: 'bg-red-600', soft: 'bg-red-50 border-red-300 text-red-900', icon: XOctagon, label: t('result.verdictRed') };
  const Icon = theme.icon;

  const handleToggleSpeech = () => {
    if (reading) {
      stopSpeaking();
      setReading(false);
    } else {
      const ok = speakText(buildSpeechSummary(), lang, () => setReading(false));
      setReading(ok);
    }
  };

  const handleShare = async () => {
    const med = result.matchedMedicine?.name || result.inputFields?.name || 'Medicine';
    const summary = `MediCheck result for ${med} (Batch ${result.inputFields?.batchNo || 'N/A'}): ${result.verdict} — ${result.trustScore}/100. ${(result.reasons?.[0]?.text || '')} | ${t('disclaimer')}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MediCheck Verification Summary', text: summary });
        return;
      } catch {
        // user cancelled or unsupported — fall through to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(summary);
      setShareNote('Summary copied to clipboard!');
      setTimeout(() => setShareNote(''), 3000);
    } catch {
      setShareNote('Unable to copy automatically.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Safety-first RED warning banner */}
      {result.verdict === 'RED' && (
        <div className="bg-red-700 text-white rounded-2xl p-5 shadow-lg border-2 border-red-900 flex items-start gap-3">
          <XOctagon className="w-8 h-8 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">{t('redSafetyTitle')}</h2>
            <p className="text-sm text-red-100 mt-1">{t('redSafetyBody')}</p>
          </div>
        </div>
      )}

      {/* Large Status Card */}
      <section className={`${theme.bg} text-white rounded-3xl p-6 sm:p-7 shadow-card`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 bg-white/20 px-3 py-1 rounded-full text-xs font-bold">
              <Icon className="w-4 h-4" />
              <span>{result.verdict}</span>
              {result.offline && <span>· Offline</span>}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              {result.matchedMedicine?.name || result.inputFields?.name || 'Unidentified Strip'}
            </h1>
            <p className="text-sm font-medium text-white/90">{theme.label}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/85 pt-1">
              <span>Batch: <strong className="font-mono">{result.inputFields?.batchNo || '—'}</strong></span>
              <span>{t('result.ocrConfidence')}: <strong>{result.ocrConfidence ?? 0}%</strong></span>
              {result.packagingSimilarityPct !== null && result.packagingSimilarityPct !== undefined && (
                <span>Packaging Match: <strong>{result.packagingSimilarityPct}%</strong></span>
              )}
            </div>
          </div>

          <div className="bg-white/15 backdrop-blur rounded-2xl px-6 py-4 text-center min-w-[128px]">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">{t('result.scoreLabel')}</p>
            <p className="text-5xl font-black leading-none mt-1">{result.trustScore}</p>
            <p className="text-xs text-white/75 mt-1">/ 100</p>
          </div>
        </div>
      </section>

      {/* Action buttons */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => setReportOpen(true)}
          className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold hover:bg-red-100 transition"
        >
          <Flag className="w-4 h-4" />
          <span className="text-center leading-tight">{t('result.reportBtn')}</span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-white border border-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-50 transition"
        >
          <Share2 className="w-4 h-4 text-brand-700" />
          <span className="text-center leading-tight">{t('result.shareBtn')}</span>
        </button>

        <button
          type="button"
          onClick={handleToggleSpeech}
          className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl border text-xs font-semibold transition ${
            reading ? 'bg-brand-700 text-white border-brand-700' : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
          }`}
        >
          {reading ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-brand-700" />}
          <span className="text-center leading-tight">{reading ? t('result.stopReading') : t('result.readAloud')}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowPharmacies((v) => !v)}
          className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-brand-50 border border-brand-200 text-brand-900 text-xs font-semibold hover:bg-brand-100 transition"
        >
          <MapPin className="w-4 h-4" />
          <span className="text-center leading-tight">{t('result.findPharmacy')}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowHelpline((v) => !v)}
          className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-white border border-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-50 transition"
        >
          <Phone className="w-4 h-4 text-brand-700" />
          <span className="text-center leading-tight">{t('result.helplineBtn')}</span>
        </button>
      </section>

      {shareNote && (
        <p className="text-center text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl py-2">
          {shareNote}
        </p>
      )}

      {/* Optional CDSCO Helpline info placeholder */}
      {showHelpline && (
        <div className="bg-white rounded-2xl border border-brand-200 p-4 shadow-card space-y-2 text-sm">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Phone className="w-4 h-4 text-brand-700" />
            CDSCO Complaint & Helpline Info (Placeholder)
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            For suspected spurious or Not-of-Standard-Quality (NSQ) medicines in India, contact the Central Drugs Standard Control Organisation (CDSCO) or your State Drug Control Department. Keep the original strip and purchase bill safely.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href="tel:18001803024"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold"
            >
              <Phone className="w-3.5 h-3.5" /> Call Placeholder Helpline (1800-180-3024)
            </a>
            <a
              href="https://cdsco.gov.in/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold"
            >
              CDSCO Portal <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* Optional Nearby Jan Aushadhi / Licensed Pharmacies Map */}
      {showPharmacies && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <MapPin className="w-4 h-4 text-brand-700" />
              Nearby Jan Aushadhi Kendras & Licensed Pharmacies (DEMO)
            </h3>
            <a
              href="https://www.google.com/maps/search/?api=1&query=Jan+Aushadhi+Kendra+near+me"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
            >
              {t('result.openGoogleMaps')} <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <MapView points={DEMO_PHARMACIES} mode="pharmacies" heightClass="h-64" />
        </div>
      )}

      {/* Reasons & Chart */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <h2 className="font-bold text-slate-900">{t('result.reasonsTitle')}</h2>
          <ul className="space-y-2">
            {(result.reasons || []).map((r, i) => {
              const cls =
                r.severity === 'critical'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : r.severity === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900';
              const RIcon = r.severity === 'critical' ? XOctagon : r.severity === 'warning' ? AlertTriangle : CheckCircle2;
              return (
                <li key={i} className={`flex items-start gap-2 text-xs p-2.5 rounded-xl border ${cls}`}>
                  <RIcon className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{r.text}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h2 className="font-bold text-slate-900 mb-1">{t('result.breakdownTitle')}</h2>
          <ScoreChart breakdown={result.breakdown || []} />
        </div>
      </section>

      {/* Detailed weighted table */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3 font-semibold">Signal</th>
              <th className="py-2 px-3 font-semibold">Score</th>
              <th className="py-2 pl-3 font-semibold">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(result.breakdown || []).map((b) => (
              <tr key={b.key}>
                <td className="py-2.5 pr-3 font-semibold text-slate-800 whitespace-nowrap">{b.label}</td>
                <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                  <span className={b.status === 'good' ? 'text-emerald-700 font-bold' : b.status === 'warn' ? 'text-amber-700 font-bold' : 'text-red-700 font-bold'}>
                    {b.score}/{b.maxScore}
                  </span>
                </td>
                <td className="py-2.5 pl-3 text-slate-600">{b.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Mandatory Disclaimer */}
      <div className="bg-slate-100 border border-slate-200 rounded-2xl p-4 text-center text-xs font-medium text-slate-700">
        {t('disclaimer')}
      </div>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        result={result}
        thumbnail={result.thumbnail}
      />
    </div>
  );
}
