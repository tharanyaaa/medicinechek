import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Camera,
  Upload,
  StopCircle,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Edit3,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { assessImageQuality } from '../lib/pipeline/quality.js';
import { preprocessForOcr } from '../lib/pipeline/preprocess.js';
import { decodeBarcodeFromCanvas } from '../lib/pipeline/barcode.js';
import { runLocalOcr } from '../lib/pipeline/ocr.js';
import { parseExtractedFields } from '../lib/pipeline/parse.js';
import { computePackagingFeatures } from '../lib/pipeline/packaging.js';
import { searchMedicines, tryGeminiExtract } from '../lib/api.js';
import { savePendingReview } from '../lib/storage.js';
import { useApp } from '../context/AppContext.jsx';

export default function Scan() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { geminiEnabled } = useApp();

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [liveQuality, setLiveQuality] = useState(null);
  const [capturedUrl, setCapturedUrl] = useState('');
  const [capturedQuality, setCapturedQuality] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [pipelineNote, setPipelineNote] = useState('');

  // Clean up camera stream on unmount
  useEffect(() => {
    return () => stopCamera();
  }, []);

  // Poll live quality check while camera is active
  useEffect(() => {
    if (!cameraActive) return;
    const id = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      const tmp = document.createElement('canvas');
      tmp.width = Math.min(480, video.videoWidth || 480);
      tmp.height = Math.round((tmp.width * (video.videoHeight || 360)) / Math.max(1, video.videoWidth || 480));
      tmp.getContext('2d').drawImage(video, 0, 0, tmp.width, tmp.height);
      setLiveQuality(assessImageQuality(tmp));
    }, 650);
    return () => clearInterval(id);
  }, [cameraActive]);

  const startCamera = async () => {
    setCameraError('');
    setCapturedUrl('');
    setCapturedQuality(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError('Camera access unavailable or denied. You can upload a photo or use Demo Mode.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const canvas = canvasRef.current || document.createElement('canvas');
    canvasRef.current = canvas;
    canvas.width = video.videoWidth || 960;
    canvas.height = video.videoHeight || 720;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    const q = assessImageQuality(canvas);
    setCapturedQuality(q);
    setCapturedUrl(canvas.toDataURL('image/jpeg', 0.85));
    stopCamera();
    if (q.passed) {
      runPipeline(canvas, q);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvasRef.current = canvas;
        canvas.width = img.naturalWidth || 960;
        canvas.height = img.naturalHeight || 720;
        canvas.getContext('2d').drawImage(img, 0, 0);
        const q = assessImageQuality(canvas);
        setCapturedQuality(q);
        setCapturedUrl(canvas.toDataURL('image/jpeg', 0.85));
        if (q.passed) {
          runPipeline(canvas, q);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const runPipeline = async (sourceCanvas, qualityInfo) => {
    setProcessing(true);
    setPipelineNote('');
    setProgressPct(5);
    try {
      // 1. Preprocessing
      setProgressMsg('Preprocessing (grayscale, contrast, threshold, deskew)...');
      const prep = preprocessForOcr(sourceCanvas);
      setProgressPct(18);

      // 2. Packaging visual features
      setProgressMsg('Computing packaging colour histogram & perceptual hash...');
      const pkg = computePackagingFeatures(sourceCanvas);
      setProgressPct(26);

      // 3. Barcode / QR / GS1 DataMatrix decode
      setProgressMsg('Scanning barcode / QR / GS1 DataMatrix...');
      const barcodeRes = (await decodeBarcodeFromCanvas(sourceCanvas)) || (await decodeBarcodeFromCanvas(prep.canvas));
      setProgressPct(38);

      // 4. Local OCR via Tesseract.js
      setProgressMsg('Running local Tesseract OCR...');
      const ocrRes = await runLocalOcr(prep.canvas, (p) => {
        if (p.status === 'recognizing text') {
          setProgressPct(38 + Math.round(p.progress * 0.48));
          setProgressMsg(`Reading strip text (${p.progress}%)...`);
        }
      });

      // 5. Catalog lookup + regex/fuzzy parse
      setProgressMsg('Parsing medicine fields...');
      const cat = await searchMedicines('');
      const parsed = parseExtractedFields(ocrRes.text, barcodeRes, cat.items || [], ocrRes.confidence);

      // 6. Optional Gemini Vision cross-check if server has GEMINI_API_KEY
      let finalFields = parsed.fields;
      let finalConf = parsed.confidence;
      let usedGemini = false;
      if (geminiEnabled) {
        setProgressMsg('Cross-checking with Gemini Vision...');
        setProgressPct(92);
        const ai = await tryGeminiExtract(capturedUrl || pkg.thumbnail, 'image/jpeg');
        if (ai?.enabled && ai.fields) {
          usedGemini = true;
          for (const key of ['name', 'composition', 'strength', 'batchNo', 'mfgDate', 'expDate', 'manufacturer', 'licenceNo', 'mrp', 'barcode']) {
            if (!finalFields[key] && ai.fields[key]) {
              finalFields[key] = String(ai.fields[key]);
              finalConf[key] = Math.round(ai.fields.confidence || 84);
            }
          }
        }
      }

      setProgressPct(100);
      savePendingReview({
        fields: finalFields,
        confidence: finalConf,
        ocrText: ocrRes.text,
        ocrConfidence: ocrRes.confidence,
        fontInconsistency: ocrRes.fontInconsistency,
        barcodeResult: barcodeRes,
        colorHist: pkg.colorHist,
        phash: pkg.phash,
        thumbnail: pkg.thumbnail,
        preprocessSteps: prep.steps,
        quality: qualityInfo,
        usedGemini,
      });
      navigate('/review');
    } catch (err) {
      setPipelineNote(`Scan pipeline encountered an issue: ${err.message}. You can still enter details manually.`);
    } finally {
      setProcessing(false);
    }
  };

  const handleManual = () => {
    savePendingReview({
      fields: {
        name: '', composition: '', strength: '', batchNo: '', mfgDate: '', expDate: '', manufacturer: '', licenceNo: '', mrp: '', barcode: '',
      },
      confidence: {},
      ocrConfidence: 100,
      manual: true,
    });
    navigate('/review');
  };

  const qPill = (label, ok, val) => (
    <div
      className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
        ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-900'
      }`}
    >
      <span className="flex items-center gap-1">
        {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
        {label}
      </span>
      <span className="font-mono text-[11px]">{val}</span>
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="text-center space-y-1">
        <h1 className="text-2xl font-extrabold text-slate-900">{t('scan.title')}</h1>
        <p className="text-sm text-slate-600">{t('scan.subtitle')}</p>
        {geminiEnabled && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-brand-50 text-brand-800 border border-brand-200 px-2.5 py-0.5 rounded-full">
            <Sparkles className="w-3 h-3" /> Gemini Vision cross-check enabled
          </span>
        )}
      </div>

      {/* Viewfinder / Preview card */}
      <div className="bg-slate-900 rounded-3xl overflow-hidden shadow-card relative aspect-[4/3] flex items-center justify-center">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
        />

        {capturedUrl && !cameraActive && (
          <img src={capturedUrl} alt="Captured medicine strip" className="w-full h-full object-contain bg-slate-950" />
        )}

        {!cameraActive && !capturedUrl && (
          <div className="text-center px-6 space-y-3 text-slate-300">
            <Camera className="w-12 h-12 mx-auto text-brand-300" />
            <p className="text-sm font-medium">Open your camera or upload a clear photo of the blister strip</p>
            <p className="text-xs text-slate-400">Tip: avoid foil glare and keep batch + expiry flat inside the frame.</p>
          </div>
        )}

        {/* Guide overlay */}
        {(cameraActive || (!capturedUrl && !processing)) && (
          <div className="pointer-events-none absolute inset-6 sm:inset-8 border-2 border-dashed border-brand-300/80 rounded-2xl">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-900/90 text-brand-100 text-[10px] font-semibold px-2.5 py-0.5 rounded-full">
              Align printed text & barcode here
            </div>
          </div>
        )}

        {/* Processing overlay */}
        {processing && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-white text-center space-y-4">
            <Loader2 className="w-10 h-10 text-brand-400 animate-spin" />
            <div className="space-y-1">
              <p className="font-bold text-base">{t('scan.processing')}</p>
              <p className="text-xs text-brand-200">{progressMsg}</p>
            </div>
            <div className="w-full max-w-xs h-2 bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-brand-400 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Live / Captured quality checks */}
      {(liveQuality || capturedQuality) && !processing && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t('scan.qualityTitle')}</p>
          <div className="grid grid-cols-3 gap-2">
            {(() => {
              const q = capturedQuality || liveQuality;
              return (
                <>
                  {qPill(t('scan.blur'), q.blurOk, q.blurVariance)}
                  {qPill(t('scan.brightness'), q.brightnessOk, q.brightness)}
                  {qPill(t('scan.glare'), q.glareOk, `${q.glarePct}%`)}
                </>
              );
            })()}
          </div>
          {capturedQuality && !capturedQuality.passed && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-2">
              <p className="text-xs font-bold text-amber-900">{t('scan.poorQuality')}</p>
              <ul className="text-xs text-amber-800 list-disc pl-4 space-y-0.5">
                {capturedQuality.issues.map((issue, idx) => (
                  <li key={idx}>{issue}</li>
                ))}
              </ul>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCapturedUrl('');
                    setCapturedQuality(null);
                    startCamera();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> {t('scan.retake')}
                </button>
                <button
                  type="button"
                  onClick={() => canvasRef.current && runPipeline(canvasRef.current, capturedQuality)}
                  className="flex-1 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100"
                >
                  {t('scan.proceedAnyway')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {cameraError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl p-3">
          {cameraError}
        </div>
      )}
      {pipelineNote && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl p-3">
          {pipelineNote}
        </div>
      )}

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-3">
        {!cameraActive ? (
          <button
            type="button"
            onClick={startCamera}
            disabled={processing}
            className="flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-brand-700 text-white font-bold shadow hover:bg-brand-800 disabled:opacity-60 transition text-sm"
          >
            <Camera className="w-5 h-5" />
            {t('scan.startCamera')}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleCaptureFrame}
            className="flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-emerald-600 text-white font-bold shadow hover:bg-emerald-700 transition text-sm"
          >
            <CheckCircle2 className="w-5 h-5" />
            {t('scan.capture')}
          </button>
        )}

        {cameraActive ? (
          <button
            type="button"
            onClick={stopCamera}
            className="flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-slate-200 text-slate-800 font-semibold hover:bg-slate-300 transition text-sm"
          >
            <StopCircle className="w-5 h-5" />
            {t('scan.stopCamera')}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={processing}
            className="flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50 disabled:opacity-60 transition text-sm"
          >
            <Upload className="w-5 h-5" />
            {t('scan.upload')}
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileUpload}
        className="hidden"
      />

      <div className="text-center">
        <button
          type="button"
          onClick={handleManual}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-900 underline"
        >
          <Edit3 className="w-3.5 h-3.5" />
          {t('scan.manualEntry')}
        </button>
      </div>
    </div>
  );
}
