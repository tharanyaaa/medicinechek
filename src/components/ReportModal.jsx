import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { submitReport } from '../lib/api.js';
import { INDIAN_CITIES } from '../../shared/seedData.js';
import { useApp } from '../context/AppContext.jsx';

export default function ReportModal({ open, onClose, result, thumbnail }) {
  const { t } = useTranslation();
  const { bumpLiveRefresh } = useApp();
  const [medicineName, setMedicineName] = useState(result?.matchedMedicine?.name || result?.inputFields?.name || '');
  const [batchNo, setBatchNo] = useState(result?.inputFields?.batchNo || result?.matchedBatch?.batchNo || '');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState('600001');
  const [note, setNote] = useState('');
  const [includeThumb, setIncludeThumb] = useState(Boolean(thumbnail));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  useEffect(() => {
    if (open) {
      setMedicineName(result?.matchedMedicine?.name || result?.inputFields?.name || '');
      setBatchNo(result?.inputFields?.batchNo || result?.matchedBatch?.batchNo || '');
      setIncludeThumb(Boolean(thumbnail));
      setError('');
      setDone(null);
    }
  }, [open, result, thumbnail]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!medicineName.trim() || !batchNo.trim()) {
      setError('Medicine name and batch number are required.');
      return;
    }
    if (pincode && !/^\d{6}$/.test(pincode.trim())) {
      setError('Please enter a valid 6-digit Indian pincode.');
      return;
    }
    setSubmitting(true);
    try {
      const cityObj = INDIAN_CITIES.find((c) => c.pincode.slice(0, 3) === pincode.trim().slice(0, 3));
      const res = await submitReport({
        medicineName: medicineName.trim(),
        batchNo: batchNo.trim().toUpperCase(),
        manufacturer: result?.matchedMedicine?.manufacturer || result?.inputFields?.manufacturer || '',
        area: area.trim() || cityObj?.area || '',
        city: cityObj?.city || '',
        district: cityObj?.district || '',
        pincode: pincode.trim(),
        note: note.trim(),
        thumbnail: includeThumb && thumbnail ? thumbnail : undefined,
      });
      setDone(res);
      bumpLiveRefresh();
    } catch (err) {
      setError(err.message || 'Could not submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-600" />
            <h2 className="font-bold text-slate-900">{t('report.title')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">
          {done ? (
            <div className="text-center space-y-4 py-3">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <p className="font-semibold text-slate-900">{t('report.success')}</p>
              <p className="text-xs text-slate-600">
                Reports on batch <span className="font-mono font-semibold">{done.batch_no}</span>:{' '}
                <span className="font-bold">{done.reportCount}</span>
                {done.offline ? ' (saved locally offline)' : ''}
              </p>
              {done.autoFlagged && (
                <div className="bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium rounded-xl p-3">
                  {t('report.autoFlagged')}
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-brand-700 text-white font-semibold hover:bg-brand-800 transition"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <p className="text-xs text-slate-600 bg-brand-50 border border-brand-100 rounded-xl p-2.5">
                {t('report.privacy')}
              </p>

              {error && (
                <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('report.medicine')}</label>
                <input
                  value={medicineName}
                  onChange={(e) => setMedicineName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('report.batch')}</label>
                <input
                  value={batchNo}
                  onChange={(e) => setBatchNo(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono uppercase focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t('report.area')}</label>
                  <input
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="e.g. T. Nagar"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:border-brand-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t('report.pincode')}</label>
                  <input
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="600001"
                    inputMode="numeric"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono focus:border-brand-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('report.note')}</label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="Blurry expiry print, unusual foil colour, no bill..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:border-brand-600"
                />
              </div>

              {thumbnail && (
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeThumb}
                    onChange={(e) => setIncludeThumb(e.target.checked)}
                    className="rounded border-slate-300 text-brand-700"
                  />
                  <span>{t('report.includeThumb')}</span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-60 transition"
              >
                {submitting ? 'Submitting...' : t('report.submit')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
