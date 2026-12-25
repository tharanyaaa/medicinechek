import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ShieldCheck, Loader2, Sparkles, FlaskConical } from 'lucide-react';
import { loadPendingReview, saveLastResult, addHistoryItem } from '../lib/storage.js';
import { verifyFields } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';

const FIELD_META = [
  { key: 'name', label: 'Medicine Name', placeholder: 'e.g. DEMO-Paracetamex 500' },
  { key: 'composition', label: 'Composition / Generic', placeholder: 'e.g. Paracetamol' },
  { key: 'strength', label: 'Strength', placeholder: 'e.g. 500 mg' },
  { key: 'batchNo', label: 'Batch Number', placeholder: 'e.g. KV260142A', mono: true },
  { key: 'mfgDate', label: 'Mfg Date', placeholder: 'YYYY-MM-DD or MM/YYYY' },
  { key: 'expDate', label: 'Expiry Date', placeholder: 'YYYY-MM-DD or MM/YYYY' },
  { key: 'manufacturer', label: 'Manufacturer', placeholder: 'e.g. Kaveri BioLabs (DEMO)' },
  { key: 'licenceNo', label: 'Licence No.', placeholder: 'e.g. TN/DEMO/2024/101', mono: true },
  { key: 'mrp', label: 'MRP (₹)', placeholder: 'e.g. 30' },
  { key: 'barcode', label: 'Barcode / GS1 GTIN', placeholder: 'EAN-13 / DataMatrix GTIN', mono: true },
];

export default function Review() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lang, bumpLiveRefresh } = useApp();
  const pending = loadPendingReview();

  const [fields, setFields] = useState(() => ({
    name: pending?.fields?.name || '',
    composition: pending?.fields?.composition || '',
    strength: pending?.fields?.strength || '',
    batchNo: pending?.fields?.batchNo || '',
    mfgDate: pending?.fields?.mfgDate || '',
    expDate: pending?.fields?.expDate || '',
    manufacturer: pending?.fields?.manufacturer || '',
    licenceNo: pending?.fields?.licenceNo || '',
    mrp: pending?.fields?.mrp || '',
    barcode: pending?.fields?.barcode || '',
  }));
  const [verifying, setVerifying] = useState(false);

  const conf = pending?.confidence || {};

  const confBadge = (val) => {
    if (val === undefined || val === null) return null;
    const tone =
      val >= 80 ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : val >= 50 ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-slate-100 text-slate-500 border-slate-200';
    return (
      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${tone}`}>
        {val}% {t('review.confidence')}
      </span>
    );
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setVerifying(true);
    try {
      const payload = {
        ...fields,
        ocrText: pending?.ocrText || `${fields.name} ${fields.composition} ${fields.strength}`,
        ocrConfidence: pending?.ocrConfidence ?? 88,
        fontInconsistency: Boolean(pending?.fontInconsistency),
        colorHist: pending?.colorHist,
        phash: pending?.phash,
        packagingSimilarityPct: pending?.packagingSimilarityPct,
      };
      const result = await verifyFields(payload, { lang });
      const enriched = {
        ...result,
        inputFields: fields,
        thumbnail: pending?.thumbnail || null,
        demoLabel: pending?.demoLabel || null,
        usedGemini: Boolean(pending?.usedGemini),
        preprocessSteps: pending?.preprocessSteps || [],
      };
      saveLastResult(enriched);
      addHistoryItem({
        medicineName: fields.name || result.matchedMedicine?.name || 'Unknown',
        batchNo: fields.batchNo || '',
        trustScore: result.trustScore,
        verdict: result.verdict,
        topReason: result.reasons?.[0]?.text || '',
        result: enriched,
      });
      bumpLiveRefresh();
      navigate('/result');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <Link to="/scan" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900">
          <ArrowLeft className="w-4 h-4" />
          {t('review.backScan')}
        </Link>
        {pending?.fromDemo && (
          <span className="inline-flex items-center gap-1 text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-1 rounded-full">
            <FlaskConical className="w-3.5 h-3.5" /> Demo: {pending.demoLabel}
          </span>
        )}
        {pending?.usedGemini && (
          <span className="inline-flex items-center gap-1 text-xs font-bold bg-brand-50 text-brand-800 border border-brand-200 px-2.5 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" /> Gemini assisted
          </span>
        )}
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-card space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">{t('review.title')}</h1>
          <p className="text-xs sm:text-sm text-slate-600">{t('review.subtitle')}</p>
        </div>

        {pending?.thumbnail && (
          <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <img src={pending.thumbnail} alt="Captured strip thumbnail" className="w-24 h-16 object-cover rounded-lg border border-slate-200" />
            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-800">Local OCR confidence: {pending.ocrConfidence ?? 0}%</p>
              {pending.preprocessSteps?.length > 0 && (
                <p className="text-[11px] text-slate-500">Steps: {pending.preprocessSteps.join(' → ')}</p>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            {FIELD_META.map((fm) => (
              <div key={fm.key}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor={`field-${fm.key}`} className="text-xs font-bold text-slate-700">
                    {fm.label}
                  </label>
                  {confBadge(conf[fm.key])}
                </div>
                <input
                  id={`field-${fm.key}`}
                  value={fields[fm.key]}
                  onChange={(e) => setFields((prev) => ({ ...prev, [fm.key]: e.target.value }))}
                  placeholder={fm.placeholder}
                  className={`w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-100 ${fm.mono ? 'font-mono uppercase' : ''}`}
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={verifying}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-brand-700 text-white font-bold shadow-lg hover:bg-brand-800 disabled:opacity-60 transition"
          >
            {verifying ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Verifying...
              </>
            ) : (
              <>
                <ShieldCheck className="w-5 h-5" />
                {t('review.verifyBtn')}
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
