import React from 'react';
import {
  ShieldCheck,
  Camera,
  SlidersHorizontal,
  ScanBarcode,
  Edit3,
  Scale,
  AlertTriangle,
  Lock,
} from 'lucide-react';

const STEPS = [
  { icon: Camera, title: '1. Quality-Checked Capture', body: 'Checks sharpness (Laplacian variance), lighting brightness, and foil glare before scanning so unreadable photos are retaken early.' },
  { icon: SlidersHorizontal, title: '2. Preprocessing', body: 'Converts the image to grayscale, stretches contrast, runs adaptive thresholding, and deskews tilted text for clearer OCR.' },
  { icon: ScanBarcode, title: '3. Barcode + Local OCR', body: 'Reads EAN-13, QR, and GS1 DataMatrix codes via ZXing and extracts printed label fields locally via Tesseract.js.' },
  { icon: Edit3, title: '4. Editable Human Review', body: 'Shows per-field confidence scores and lets the user fix any OCR typo before verification.' },
  { icon: Scale, title: '5. Explainable Trust Score (0–100)', body: 'Weighs 8 transparent signals: dates, DB fuzzy match, GS1 check digit, MRP range, packaging similarity, text quality, community reports, and recalls.' },
  { icon: ShieldCheck, title: '6. Safety-First Guidance', body: 'GREEN (80–100), YELLOW (50–79), or RED (0–49) with plain-language reasons, read-aloud voice, nearby Jan Aushadhi pharmacies, and anonymous reporting.' },
];

export default function About() {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-card space-y-3">
        <span className="inline-block text-xs font-bold uppercase tracking-wide bg-brand-50 text-brand-800 border border-brand-200 px-2.5 py-1 rounded-full">
          UN SDG 3.8 & 3.b Prototype
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">How MediCheck Works</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          MediCheck is an AI-assisted, privacy-first web app designed to help families and community pharmacists in India spot warning signs on medicine strips before use. Every signal is explainable—no black-box scores—and works even offline by falling back to a local dataset.
        </p>
      </section>

      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {STEPS.map((st) => {
          const Icon = st.icon;
          return (
            <div key={st.title} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-2">
              <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="font-bold text-slate-900 text-sm">{st.title}</h2>
              <p className="text-xs text-slate-600 leading-relaxed">{st.body}</p>
            </div>
          );
        })}
      </section>

      <section className="grid md:grid-cols-2 gap-4">
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-2">
          <h2 className="font-bold text-emerald-900 flex items-center gap-2 text-sm">
            <Lock className="w-4 h-4" /> Privacy by Default
          </h2>
          <p className="text-xs text-emerald-900/90 leading-relaxed">
            Strip photos are processed inside your browser using Tesseract.js and ZXing. Nothing is uploaded to any server unless you explicitly tap <strong>Report this batch</strong>. Only anonymous device IDs are used.
          </p>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-2">
          <h2 className="font-bold text-amber-900 flex items-center gap-2 text-sm">
            <AlertTriangle className="w-4 h-4" /> Limitations & Future Work
          </h2>
          <ul className="text-xs text-amber-900/90 list-disc pl-4 space-y-1 leading-relaxed">
            <li>Indicative screening tool—<strong>not a chemical lab test</strong>.</li>
            <li>All 40 medicines, 100 batches, and 10 recalls in this demo are fictional sample records.</li>
            <li>Future roadmap: real CDSCO & manufacturer GS1 APIs, tamper-evident track-and-trace ledgers, and fine-tuned packaging vision models.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
