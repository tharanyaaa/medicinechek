import Fuse from 'fuse.js';
import { isValidGs1CheckDigit, normalizeGtin14, parseGs1Payload } from './gs1.js';

export const WEIGHTS = {
  dates: 18,
  database: 22,
  barcode: 12,
  price: 10,
  packaging: 12,
  textQuality: 10,
  community: 8,
  recall: 8,
};

export const DISCLAIMER = 'Indicative check, not a lab test. Consult a pharmacist or doctor.';
export const RED_SAFETY_MESSAGE = 'Do not take this medicine. Quarantine the strip and consult a licensed pharmacist or doctor.';

// Small domain dictionary for OCR spelling-anomaly detection
const MEDICINE_VOCAB = [
  'paracetamol', 'amoxicillin', 'azithromycin', 'cetirizine', 'pantoprazole',
  'omeprazole', 'metformin', 'amlodipine', 'telmisartan', 'atorvastatin',
  'montelukast', 'ibuprofen', 'diclofenac', 'ciprofloxacin', 'doxycycline',
  'levocetirizine', 'ranitidine', 'calcium', 'carbonate', 'ferrous',
  'ascorbate', 'methylcobalamin', 'zinc', 'acetate', 'aspirin', 'losartan',
  'glimepiride', 'levothyroxine', 'albendazole', 'ondansetron', 'domperidone',
  'cefixime', 'clavulanic', 'fluconazole', 'clopidogrel', 'rosuvastatin',
  'salbutamol', 'fexofenadine', 'chloroquine', 'tablet', 'tablets', 'capsule',
  'capsules', 'batch', 'mfg', 'exp', 'mrp', 'licence', 'license', 'manufacturer',
  'pharma', 'schedule', 'india', 'composition', 'storage', 'store', 'warning',
];

/** Parse YYYY-MM-DD, YYYY-MM, MM/YYYY, MM-YYYY, DD/MM/YYYY, or "AUG 2027" */
export function parseFlexibleDate(value, preferEndOfMonth = false) {
  if (!value) return { valid: false, empty: true, date: null, raw: '' };
  const raw = String(value).trim();
  if (!raw) return { valid: false, empty: true, date: null, raw };

  const monthMap = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  };

  let y = 0;
  let m = 0;
  let d = 0;

  let match;
  if ((match = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) {
    y = Number(match[1]); m = Number(match[2]); d = Number(match[3]);
  } else if ((match = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) {
    d = Number(match[1]); m = Number(match[2]); y = Number(match[3]);
  } else if ((match = raw.match(/^(\d{4})[-/.](\d{1,2})$/))) {
    y = Number(match[1]); m = Number(match[2]); d = preferEndOfMonth ? 0 : 1;
  } else if ((match = raw.match(/^(\d{1,2})[-/.](\d{2,4})$/))) {
    m = Number(match[1]); y = Number(match[2]);
    if (y < 100) y += 2000;
    d = preferEndOfMonth ? 0 : 1;
  } else if ((match = raw.match(/^([A-Za-z]{3,9})[\s\-/.']*(\d{2,4})$/))) {
    const key = match[1].toLowerCase().slice(0, 4);
    m = monthMap[key] || monthMap[key.slice(0, 3)] || 0;
    y = Number(match[2]);
    if (y < 100) y += 2000;
    d = preferEndOfMonth ? 0 : 1;
  } else {
    return { valid: false, empty: false, date: null, raw };
  }

  if (y < 1990 || y > 2100 || m < 1 || m > 12) {
    return { valid: false, empty: false, date: null, raw };
  }

  const maxDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d === 0) {
    d = maxDay;
  } else if (d < 1 || d > maxDay) {
    return { valid: false, empty: false, date: null, raw };
  }

  const date = new Date(Date.UTC(y, m - 1, d));
  return { valid: true, empty: false, date, raw, iso: date.toISOString().slice(0, 10) };
}

function monthsBetween(a, b) {
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
}

/** Cosine similarity between two numeric arrays (0..1). */
export function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = Number(a[i]) || 0;
    const y = Number(b[i]) || 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(na) * Math.sqrt(nb))));
}

/** Bit-string Hamming similarity (0..1). */
export function phashSimilarity(h1, h2) {
  if (!h1 || !h2 || typeof h1 !== 'string' || typeof h2 !== 'string' || h1.length !== h2.length) {
    return null;
  }
  let same = 0;
  for (let i = 0; i < h1.length; i++) {
    if (h1[i] === h2[i]) same++;
  }
  return same / h1.length;
}

/** Basic Levenshtein distance for spelling anomaly checks. */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function detectSpellingAnomalies(text) {
  if (!text) return [];
  const words = String(text)
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 6);
  const anomalies = new Set();
  for (const word of words) {
    if (MEDICINE_VOCAB.includes(word)) continue;
    for (const ref of MEDICINE_VOCAB) {
      if (Math.abs(word.length - ref.length) > 2) continue;
      const dist = levenshtein(word, ref);
      if (dist >= 1 && dist <= 2) {
        anomalies.add(`${word} (~${ref})`);
        break;
      }
    }
  }
  return [...anomalies].slice(0, 5);
}

function normalizeStr(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseJsonSafe(val) {
  if (!val) return null;
  if (Array.isArray(val)) return val;
  try {
    return JSON.parse(val);
  } catch {
    return null;
  }
}

/**
 * Pure, explainable verification engine.
 * @param {object} input Extracted strip fields + optional signals
 * @param {object} ctx Database context { medicines, batches, recalls, reports, now }
 */
export function verifyMedicine(input = {}, ctx = {}) {
  const {
    medicines = [],
    batches = [],
    recalls = [],
    reports = [],
    now = new Date(),
  } = ctx;

  const reasons = [];
  const addReason = (severity, code, text) => reasons.push({ severity, code, text });

  const name = String(input.name || '').trim();
  const composition = String(input.composition || '').trim();
  const strength = String(input.strength || '').trim();
  const batchNo = String(input.batchNo || input.batch_no || '').trim().toUpperCase();
  const manufacturer = String(input.manufacturer || '').trim();
  const licenceNo = String(input.licenceNo || input.licence_no || '').trim();
  const mrpRaw = input.mrp !== undefined && input.mrp !== null && input.mrp !== '' ? Number(String(input.mrp).replace(/[^\d.]/g, '')) : NaN;
  const barcodeRaw = String(input.barcode || input.gtin || '').trim();
  const ocrText = String(input.ocrText || '').trim();
  const ocrConfidence = Number.isFinite(Number(input.ocrConfidence))
    ? Math.max(0, Math.min(100, Math.round(Number(input.ocrConfidence))))
    : 85;

  // --- 1. DATABASE MATCH (22 pts) ---
  let matchedMedicine = null;
  let dbMatchScore = 0; // 0..1
  let dbDetail = 'No medicine reference match found.';
  let matchedBatch = null;

  if (medicines.length > 0 && (name || composition)) {
    const fuse = new Fuse(medicines, {
      keys: [
        { name: 'name', weight: 0.55 },
        { name: 'composition', weight: 0.3 },
        { name: 'manufacturer', weight: 0.15 },
      ],
      threshold: 0.45,
      includeScore: true,
    });
    const query = [name, composition, strength].filter(Boolean).join(' ').trim();
    const hits = fuse.search(query || name);
    if (hits.length > 0) {
      const top = hits[0];
      matchedMedicine = top.item;
      const fuseSim = Math.max(0, 1 - (top.score ?? 1));
      dbMatchScore = fuseSim * 0.5;

      // Strength consistency check
      if (strength && matchedMedicine.strength) {
        const sNorm = normalizeStr(strength);
        const mNorm = normalizeStr(matchedMedicine.strength);
        if (sNorm === mNorm || mNorm.includes(sNorm) || sNorm.includes(mNorm)) {
          dbMatchScore += 0.15;
        } else {
          addReason('warning', 'STRENGTH_MISMATCH', `Printed strength "${strength}" differs from expected "${matchedMedicine.strength}".`);
        }
      } else if (!strength) {
        dbMatchScore += 0.05;
      }

      // Manufacturer consistency check
      if (manufacturer && matchedMedicine.manufacturer) {
        const mfgFuse = new Fuse([matchedMedicine], { keys: ['manufacturer'], threshold: 0.45, includeScore: true });
        const mfgHit = mfgFuse.search(manufacturer);
        if (mfgHit.length > 0 && (mfgHit[0].score ?? 1) < 0.4) {
          dbMatchScore += 0.15;
        } else {
          addReason('warning', 'MFG_MISMATCH', `Manufacturer "${manufacturer}" does not match registered "${matchedMedicine.manufacturer}".`);
        }
      } else if (!manufacturer) {
        dbMatchScore += 0.05;
      }

      // Batch pattern check
      if (batchNo && matchedMedicine.batch_regex) {
        try {
          const rx = new RegExp(matchedMedicine.batch_regex, 'i');
          if (rx.test(batchNo)) {
            dbMatchScore += 0.2;
            addReason('ok', 'BATCH_PATTERN_OK', `Batch "${batchNo}" matches ${matchedMedicine.manufacturer}'s format.`);
          } else {
            addReason('warning', 'BATCH_PATTERN_MISMATCH', `Batch pattern "${batchNo}" doesn't match ${matchedMedicine.manufacturer}.`);
          }
        } catch {
          dbMatchScore += 0.1;
        }
      }

      // Lookup exact batch record if present
      if (batchNo && batches.length > 0) {
        matchedBatch = batches.find(
          (b) => String(b.batch_no).toUpperCase() === batchNo && (!b.medicine_id || b.medicine_id === matchedMedicine.id)
        ) || null;
        if (matchedBatch) {
          dbMatchScore = Math.min(1, dbMatchScore + 0.1);
        }
      }

      dbDetail = `Matched "${matchedMedicine.name}" (${Math.round(fuseSim * 100)}% name similarity)${matchedBatch ? ' & verified batch record' : ''}.`;
      if (fuseSim >= 0.72) {
        addReason('ok', 'DB_MATCH_OK', `Matched reference record: ${matchedMedicine.name}.`);
      } else {
        addReason('warning', 'DB_MATCH_PARTIAL', `Only a partial fuzzy match found for "${name}" (${matchedMedicine.name}).`);
      }
    } else {
      addReason('critical', 'DB_NOT_FOUND', `"${name || composition}" was not found in the demo reference registry.`);
    }
  } else {
    addReason('warning', 'DB_NO_INPUT', 'Medicine name is missing — cannot verify against reference registry.');
  }

  dbMatchScore = Math.max(0, Math.min(1, dbMatchScore));
  const databasePts = Math.round(dbMatchScore * WEIGHTS.database);

  // --- 2. EXPIRY & MFG DATE LOGIC (18 pts) ---
  const mfgParsed = parseFlexibleDate(input.mfgDate || input.mfg_date, false);
  const expParsed = parseFlexibleDate(input.expDate || input.exp_date, true);
  let dateRatio = 1;
  let isExpired = false;
  let isImpossibleDate = false;

  if (expParsed.empty && mfgParsed.empty) {
    dateRatio = 0.25;
    addReason('warning', 'DATES_MISSING', 'Both manufacturing and expiry dates are missing.');
  } else if (!expParsed.empty && !expParsed.valid) {
    dateRatio = 0.1;
    isImpossibleDate = true;
    addReason('critical', 'EXP_INVALID', `Expiry date "${expParsed.raw}" is invalid or impossible.`);
  } else if (!mfgParsed.empty && !mfgParsed.valid) {
    dateRatio = 0.3;
    isImpossibleDate = true;
    addReason('critical', 'MFG_INVALID', `Manufacturing date "${mfgParsed.raw}" is invalid or impossible.`);
  } else {
    if (expParsed.valid && expParsed.date.getTime() < now.getTime()) {
      isExpired = true;
      dateRatio = 0;
      addReason('critical', 'EXPIRED', `Expiry date (${expParsed.iso}) is in the past.`);
    }
    if (mfgParsed.valid && mfgParsed.date.getTime() > now.getTime() + 86400000) {
      dateRatio = Math.min(dateRatio, 0.2);
      isImpossibleDate = true;
      addReason('critical', 'MFG_FUTURE', `Manufacturing date (${mfgParsed.iso}) is in the future.`);
    }
    if (mfgParsed.valid && expParsed.valid) {
      if (mfgParsed.date.getTime() >= expParsed.date.getTime()) {
        dateRatio = 0;
        isImpossibleDate = true;
        addReason('critical', 'MFG_AFTER_EXP', 'Manufacturing date is on or after the expiry date.');
      } else {
        const life = monthsBetween(mfgParsed.date, expParsed.date);
        const expected = matchedMedicine?.shelf_life_months || 36;
        if (life < 3 || life < expected * 0.35) {
          dateRatio = Math.min(dateRatio, 0.45);
          addReason('warning', 'SHELF_LIFE_SHORT', `Shelf life (${life} mo) is unusually short for this medicine (expected ~${expected} mo).`);
        } else if (life > 60 || life > expected * 1.7) {
          dateRatio = Math.min(dateRatio, 0.35);
          addReason('warning', 'SHELF_LIFE_LONG', `Shelf life (${life} mo) is unusually long for this medicine (expected ~${expected} mo).`);
        } else if (!isExpired && !isImpossibleDate) {
          addReason('ok', 'DATES_OK', `Valid shelf life (${life} months, expires ${expParsed.iso}).`);
        }
      }
    } else if (expParsed.valid && !isExpired) {
      dateRatio = Math.min(dateRatio, 0.7);
      addReason('warning', 'MFG_MISSING', 'Manufacturing date is missing; expiry date appears in the future.');
    }
  }
  const datePts = Math.round(dateRatio * WEIGHTS.dates);
  const dateDetail = isExpired
    ? `Expired on ${expParsed.iso}`
    : isImpossibleDate
      ? 'Invalid or inconsistent dates detected'
      : expParsed.valid
        ? `Valid through ${expParsed.iso}`
        : 'Incomplete date info';

  // --- 3. BARCODE / GS1 CHECK (12 pts) ---
  let barcodeRatio = 0.55; // neutral when strip lacks readable barcode
  let barcodeDetail = 'No barcode/QR detected on image.';
  if (barcodeRaw) {
    const parsed = parseGs1Payload(barcodeRaw);
    if (parsed.gtin) {
      const checkOk = isValidGs1CheckDigit(parsed.gtin);
      if (!checkOk) {
        barcodeRatio = 0.15;
        barcodeDetail = `GS1 check digit invalid for ${parsed.gtin}.`;
        addReason('critical', 'BARCODE_CHECK_DIGIT', `Barcode check digit is invalid (${parsed.gtin}).`);
      } else {
        barcodeRatio = 0.75;
        barcodeDetail = `Valid ${parsed.format} check digit (${parsed.gtin}).`;
        if (matchedMedicine?.gtin) {
          if (normalizeGtin14(parsed.gtin) === normalizeGtin14(matchedMedicine.gtin)) {
            barcodeRatio = 1;
            barcodeDetail = `GS1 code matches ${matchedMedicine.name}.`;
            addReason('ok', 'BARCODE_MATCH', 'Barcode GTIN is valid and matches the printed medicine.');
          } else {
            barcodeRatio = 0.2;
            barcodeDetail = `GTIN mismatch: scanned ${parsed.gtin} vs expected ${matchedMedicine.gtin}.`;
            addReason('critical', 'BARCODE_MISMATCH', 'Barcode does not match the printed medicine name.');
          }
        } else {
          addReason('ok', 'BARCODE_VALID', `Barcode ${parsed.gtin} passed GS1 check-digit validation.`);
        }
        if (parsed.batchNo && batchNo && parsed.batchNo.toUpperCase() !== batchNo) {
          barcodeRatio = Math.min(barcodeRatio, 0.35);
          addReason('warning', 'BARCODE_BATCH_MISMATCH', `Barcode batch (${parsed.batchNo}) differs from printed batch (${batchNo}).`);
        }
      }
    } else {
      barcodeRatio = 0.3;
      barcodeDetail = 'Unrecognised barcode format.';
      addReason('warning', 'BARCODE_FORMAT', `Barcode "${barcodeRaw.slice(0, 24)}" is not a valid GS1/GTIN format.`);
    }
  } else {
    addReason('warning', 'BARCODE_MISSING', 'No barcode or GS1 DataMatrix was detected.');
  }
  const barcodePts = Math.round(barcodeRatio * WEIGHTS.barcode);

  // --- 4. PRICE CHECK (10 pts) ---
  let priceRatio = 0.6;
  let priceDetail = 'MRP not provided.';
  if (Number.isFinite(mrpRaw) && mrpRaw > 0) {
    if (matchedMedicine && matchedMedicine.mrp_min && matchedMedicine.mrp_max) {
      const low = matchedMedicine.mrp_min * 0.55;
      const high = matchedMedicine.mrp_max * 1.45;
      if (mrpRaw < low) {
        priceRatio = 0.2;
        priceDetail = `₹${mrpRaw} is far below typical range (₹${matchedMedicine.mrp_min}–₹${matchedMedicine.mrp_max}).`;
        addReason('warning', 'MRP_LOW', `MRP ₹${mrpRaw} is suspiciously below the expected range (₹${matchedMedicine.mrp_min}–₹${matchedMedicine.mrp_max}).`);
      } else if (mrpRaw > high) {
        priceRatio = 0.25;
        priceDetail = `₹${mrpRaw} is far above typical range (₹${matchedMedicine.mrp_min}–₹${matchedMedicine.mrp_max}).`;
        addReason('warning', 'MRP_HIGH', `MRP ₹${mrpRaw} is unusually high compared to ₹${matchedMedicine.mrp_min}–₹${matchedMedicine.mrp_max}.`);
      } else if (mrpRaw >= matchedMedicine.mrp_min && mrpRaw <= matchedMedicine.mrp_max) {
        priceRatio = 1;
        priceDetail = `₹${mrpRaw} is within expected range (₹${matchedMedicine.mrp_min}–₹${matchedMedicine.mrp_max}).`;
        addReason('ok', 'MRP_OK', `Printed MRP ₹${mrpRaw} is within the normal range.`);
      } else {
        priceRatio = 0.75;
        priceDetail = `₹${mrpRaw} is slightly outside typical ₹${matchedMedicine.mrp_min}–₹${matchedMedicine.mrp_max}.`;
      }
    } else {
      priceRatio = 0.7;
      priceDetail = `MRP ₹${mrpRaw} recorded (no reference range available).`;
    }
  } else if (input.mrp !== undefined && input.mrp !== '' && (!Number.isFinite(mrpRaw) || mrpRaw <= 0)) {
    priceRatio = 0.3;
    priceDetail = 'Invalid MRP value.';
    addReason('warning', 'MRP_INVALID', `Printed MRP "${input.mrp}" could not be parsed as a valid price.`);
  }
  const pricePts = Math.round(priceRatio * WEIGHTS.price);

  // --- 5. PACKAGING SIMILARITY (12 pts) ---
  let packagingSimilarityPct = null;
  let packagingRatio = 0.65;
  let packagingDetail = 'No packaging image reference compared.';

  if (Number.isFinite(Number(input.packagingSimilarityPct))) {
    packagingSimilarityPct = Math.max(0, Math.min(100, Math.round(Number(input.packagingSimilarityPct))));
  } else if (matchedMedicine && (input.colorHist || input.phash)) {
    const refHist = parseJsonSafe(matchedMedicine.ref_color_hist);
    const colSim = refHist && input.colorHist ? cosineSimilarity(input.colorHist, refHist) : null;
    const hashSim = matchedMedicine.ref_phash && input.phash ? phashSimilarity(input.phash, matchedMedicine.ref_phash) : null;
    if (colSim !== null && hashSim !== null) {
      packagingSimilarityPct = Math.round((colSim * 0.45 + hashSim * 0.55) * 100);
    } else if (colSim !== null) {
      packagingSimilarityPct = Math.round(colSim * 100);
    } else if (hashSim !== null) {
      packagingSimilarityPct = Math.round(hashSim * 100);
    }
  }

  if (packagingSimilarityPct !== null) {
    if (packagingSimilarityPct >= 78) {
      packagingRatio = 1;
      packagingDetail = `${packagingSimilarityPct}% similarity to reference packaging.`;
      addReason('ok', 'PACKAGING_OK', `Packaging layout and colour match reference (${packagingSimilarityPct}%).`);
    } else if (packagingSimilarityPct >= 55) {
      packagingRatio = 0.55;
      packagingDetail = `${packagingSimilarityPct}% similarity — minor visual differences.`;
      addReason('warning', 'PACKAGING_WARN', `Packaging similarity is moderate (${packagingSimilarityPct}%) — compare strip visually.`);
    } else {
      packagingRatio = 0.12;
      packagingDetail = `${packagingSimilarityPct}% similarity — significant visual mismatch.`;
      addReason('critical', 'PACKAGING_LOW', `Packaging colour/layout differs sharply from reference (${packagingSimilarityPct}%).`);
    }
  }
  const packagingPts = Math.round(packagingRatio * WEIGHTS.packaging);

  // --- 6. TEXT-QUALITY SIGNALS (10 pts) ---
  const mandatoryFields = [
    ['Medicine name', name],
    ['Batch no.', batchNo],
    ['Mfg date', input.mfgDate || input.mfg_date],
    ['Expiry date', input.expDate || input.exp_date],
    ['Manufacturer', manufacturer],
    ['Licence no.', licenceNo],
    ['MRP', Number.isFinite(mrpRaw) && mrpRaw > 0 ? String(mrpRaw) : ''],
  ];
  const mandatoryFieldsMissing = mandatoryFields.filter(([, v]) => !String(v || '').trim()).map(([k]) => k);
  const spellingAnomalies = input.spellingErrors || detectSpellingAnomalies(`${name} ${composition} ${ocrText}`);
  const fontAnomaly = Boolean(input.fontInconsistency);

  let textRatio = 1 - mandatoryFieldsMissing.length * 0.11;
  if (mandatoryFieldsMissing.length > 0) {
    addReason(
      mandatoryFieldsMissing.length >= 3 ? 'critical' : 'warning',
      'MISSING_FIELDS',
      `Missing mandatory label field(s): ${mandatoryFieldsMissing.join(', ')}.`
    );
  }
  if (spellingAnomalies.length > 0) {
    textRatio -= Math.min(0.35, spellingAnomalies.length * 0.14);
    addReason('warning', 'SPELLING_ANOMALY', `Possible spelling error(s) in printed text: ${spellingAnomalies.join(', ')}.`);
  }
  if (fontAnomaly) {
    textRatio -= 0.25;
    addReason('warning', 'FONT_ANOMALY', 'Font size or alignment inconsistency detected on strip text.');
  }
  if (ocrConfidence < 55) {
    textRatio -= 0.12;
    addReason('warning', 'LOW_OCR_CONF', `Low OCR clarity (${ocrConfidence}%) — verify extracted fields carefully.`);
  }
  textRatio = Math.max(0, Math.min(1, textRatio));
  const textPts = Math.round(textRatio * WEIGHTS.textQuality);
  const textDetail = mandatoryFieldsMissing.length === 0 && spellingAnomalies.length === 0 && !fontAnomaly
    ? 'All mandatory fields present with clean print.'
    : `${mandatoryFieldsMissing.length} missing field(s), ${spellingAnomalies.length} spelling flag(s)${fontAnomaly ? ', font anomaly' : ''}.`;

  // --- 7. COMMUNITY SIGNAL — LAST 90 DAYS (8 pts) ---
  const ninetyDaysAgo = now.getTime() - 90 * 86400000;
  let batchReports90d = 0;
  let mfgReports90d = 0;
  for (const r of reports) {
    const t = r.created_at ? Date.parse(r.created_at) : now.getTime();
    if (Number.isFinite(t) && t < ninetyDaysAgo) continue;
    if (batchNo && String(r.batch_no || '').toUpperCase() === batchNo) {
      batchReports90d++;
    } else if (manufacturer && r.manufacturer && normalizeStr(r.manufacturer) === normalizeStr(manufacturer)) {
      mfgReports90d++;
    }
  }
  let communityRatio = 1;
  if (batchReports90d >= 3) {
    communityRatio = 0;
    addReason('critical', 'COMMUNITY_BATCH_FLAGGED', `${batchReports90d} community reports filed for batch ${batchNo} in the last 90 days (auto-flagged).`);
  } else if (batchReports90d > 0) {
    communityRatio = 0.45;
    addReason('warning', 'COMMUNITY_BATCH_REPORTS', `${batchReports90d} community report(s) filed for batch ${batchNo} in the last 90 days.`);
  } else if (mfgReports90d >= 8) {
    communityRatio = 0.65;
    addReason('warning', 'COMMUNITY_MFG_ELEVATED', `Elevated community reports (${mfgReports90d}) for this manufacturer in the last 90 days.`);
  }
  const communityPts = Math.round(communityRatio * WEIGHTS.community);
  const communityDetail = batchReports90d > 0
    ? `${batchReports90d} report(s) on this batch (90d).`
    : mfgReports90d > 0
      ? `0 on batch, ${mfgReports90d} on manufacturer (90d).`
      : 'No recent community reports.';

  // --- 8. KNOWN RECALL LIST (8 pts + critical cap) ---
  const recall = batchNo
    ? recalls.find((rc) => String(rc.batch_no || '').toUpperCase() === batchNo) || null
    : null;
  let recallPts = WEIGHTS.recall;
  let recallDetail = 'Not listed in active recalls.';
  if (recall) {
    recallPts = 0;
    recallDetail = `RECALLED (${recall.severity}): ${recall.reason}`;
    addReason('critical', 'RECALLED_BATCH', `Batch ${batchNo} is on the recall list: ${recall.reason}`);
  } else if (matchedBatch?.status === 'escalated') {
    recallPts = 2;
    recallDetail = 'Batch escalated by inspector for investigation.';
    addReason('critical', 'BATCH_ESCALATED', `Batch ${batchNo} has been escalated by an inspector.`);
  }

  // --- TOTAL & VERDICT ---
  let trustScore = datePts + databasePts + barcodePts + pricePts + packagingPts + textPts + communityPts + recallPts;

  // Hard safety caps for critical failure conditions
  if (recall) {
    trustScore = Math.min(trustScore, 22);
  }
  if (isExpired) {
    trustScore = Math.min(trustScore, 42);
  }
  if (batchReports90d >= 5) {
    trustScore = Math.min(trustScore, 48);
  }
  if (matchedBatch?.status === 'escalated') {
    trustScore = Math.min(trustScore, 39);
  }

  trustScore = Math.max(0, Math.min(100, Math.round(trustScore)));
  const verdict = trustScore >= 80 ? 'GREEN' : trustScore >= 50 ? 'YELLOW' : 'RED';

  // Ensure critical reasons come first, then warnings, then ok
  const rank = { critical: 0, warning: 1, ok: 2 };
  reasons.sort((a, b) => rank[a.severity] - rank[b.severity]);

  const statusOf = (pts, max) => {
    const r = max > 0 ? pts / max : 0;
    return r >= 0.78 ? 'good' : r >= 0.45 ? 'warn' : 'bad';
  };

  const breakdown = [
    { key: 'dates', label: 'Date Logic', score: datePts, maxScore: WEIGHTS.dates, pct: Math.round((datePts / WEIGHTS.dates) * 100), status: statusOf(datePts, WEIGHTS.dates), detail: dateDetail },
    { key: 'database', label: 'DB Match', score: databasePts, maxScore: WEIGHTS.database, pct: Math.round((databasePts / WEIGHTS.database) * 100), status: statusOf(databasePts, WEIGHTS.database), detail: dbDetail },
    { key: 'barcode', label: 'Barcode / GS1', score: barcodePts, maxScore: WEIGHTS.barcode, pct: Math.round((barcodePts / WEIGHTS.barcode) * 100), status: statusOf(barcodePts, WEIGHTS.barcode), detail: barcodeDetail },
    { key: 'price', label: 'MRP Check', score: pricePts, maxScore: WEIGHTS.price, pct: Math.round((pricePts / WEIGHTS.price) * 100), status: statusOf(pricePts, WEIGHTS.price), detail: priceDetail },
    { key: 'packaging', label: 'Packaging', score: packagingPts, maxScore: WEIGHTS.packaging, pct: Math.round((packagingPts / WEIGHTS.packaging) * 100), status: statusOf(packagingPts, WEIGHTS.packaging), detail: packagingDetail },
    { key: 'textQuality', label: 'Text Quality', score: textPts, maxScore: WEIGHTS.textQuality, pct: Math.round((textPts / WEIGHTS.textQuality) * 100), status: statusOf(textPts, WEIGHTS.textQuality), detail: textDetail },
    { key: 'community', label: 'Community', score: communityPts, maxScore: WEIGHTS.community, pct: Math.round((communityPts / WEIGHTS.community) * 100), status: statusOf(communityPts, WEIGHTS.community), detail: communityDetail },
    { key: 'recall', label: 'Recall Check', score: recallPts, maxScore: WEIGHTS.recall, pct: Math.round((recallPts / WEIGHTS.recall) * 100), status: statusOf(recallPts, WEIGHTS.recall), detail: recallDetail },
  ];

  return {
    trustScore,
    verdict,
    breakdown,
    reasons,
    matchedMedicine: matchedMedicine
      ? {
          id: matchedMedicine.id,
          name: matchedMedicine.name,
          composition: matchedMedicine.composition,
          strength: matchedMedicine.strength,
          manufacturer: matchedMedicine.manufacturer,
          licenceNo: matchedMedicine.licence_no,
          mrpMin: matchedMedicine.mrp_min,
          mrpMax: matchedMedicine.mrp_max,
          gtin: matchedMedicine.gtin,
        }
      : null,
    matchedBatch: matchedBatch
      ? {
          batchNo: matchedBatch.batch_no,
          mfgDate: matchedBatch.mfg_date,
          expDate: matchedBatch.exp_date,
          status: matchedBatch.status,
          reportCount: matchedBatch.report_count,
        }
      : null,
    recall,
    packagingSimilarityPct,
    communityReports90d: batchReports90d,
    manufacturerReports90d: mfgReports90d,
    ocrConfidence,
    mandatoryFieldsMissing,
    disclaimer: DISCLAIMER,
    safetyWarning: verdict === 'RED' ? RED_SAFETY_MESSAGE : null,
    checkedAt: now.toISOString(),
  };
}
