import { describe, it, expect } from 'vitest';
import { buildSeedData } from '../shared/seedData.js';
import { verifyMedicine, parseFlexibleDate } from '../shared/verify.js';
import { computeGs1CheckDigit, isValidGs1CheckDigit, parseGs1Payload } from '../shared/gs1.js';

const seed = buildSeedData();
const NOW = new Date('2026-12-25T06:00:00Z');
const med1 = seed.medicines[0]; // DEMO-Paracetamex 500 (Kaveri BioLabs)
const med2 = seed.medicines[1]; // DEMO-Paracetamex 650
const recalled = seed.recalls[0]; // NR250911R

const baseCtx = {
  medicines: seed.medicines,
  batches: seed.batches,
  recalls: seed.recalls,
  reports: seed.reports,
  now: NOW,
};

function makeGenuineInput() {
  return {
    name: med1.name,
    composition: med1.composition,
    strength: med1.strength,
    batchNo: 'KV260142A',
    mfgDate: '2026-01-15',
    expDate: '2028-12-31',
    manufacturer: med1.manufacturer,
    licenceNo: med1.licence_no,
    mrp: 30,
    barcode: med1.gtin,
    packagingSimilarityPct: 92,
    ocrConfidence: 94,
    ocrText: 'DEMO-Paracetamex 500 Paracetamol 500 mg batch mfg exp mrp licence',
  };
}

describe('GS1 helper functions', () => {
  it('validates real EAN-13 / GTIN check digits', () => {
    const check = computeGs1CheckDigit('890103089552');
    const full = `890103089552${check}`;
    expect(isValidGs1CheckDigit(full)).toBe(true);
    expect(isValidGs1CheckDigit(`890103089552${(check + 1) % 10}`)).toBe(false);
  });

  it('rejects malformed barcodes of wrong length', () => {
    expect(isValidGs1CheckDigit('12345')).toBe(false);
    expect(isValidGs1CheckDigit('ABC1234567890')).toBe(false);
  });

  it('parses bracketed GS1 DataMatrix strings accurately', () => {
    const raw = `(01)0${med1.gtin}(17)281231(10)KV260142A(21)SN9981`;
    const parsed = parseGs1Payload(raw);
    expect(parsed.format).toBe('GS1_DATAMATRIX');
    expect(parsed.gtin).toBe(`0${med1.gtin}`);
    expect(parsed.batchNo).toBe('KV260142A');
    expect(parsed.expDate).toBe('2028-12-31');
    expect(parsed.validCheckDigit).toBe(true);
  });
});

describe('Date parsing edge cases', () => {
  it('parses MM/YYYY, YYYY-MM, and month-name formats', () => {
    expect(parseFlexibleDate('08/2027', true).iso).toBe('2027-08-31');
    expect(parseFlexibleDate('2026-02', true).iso).toBe('2026-02-28');
    expect(parseFlexibleDate('DEC 2028', true).iso).toBe('2028-12-31');
  });

  it('rejects impossible calendar dates', () => {
    expect(parseFlexibleDate('2026-13-01').valid).toBe(false);
    expect(parseFlexibleDate('32/01/2026').valid).toBe(false);
    expect(parseFlexibleDate('2026-02-30').valid).toBe(false);
  });
});

describe('verifyMedicine engine', () => {
  it('1. scores a clean genuine demo strip as GREEN (80-100)', () => {
    const res = verifyMedicine(makeGenuineInput(), { ...baseCtx, reports: [] });
    expect(res.verdict).toBe('GREEN');
    expect(res.trustScore).toBeGreaterThanOrEqual(80);
    expect(res.safetyWarning).toBeNull();
    expect(res.disclaimer).toContain('Indicative check');
  });

  it('2. flags an expired medicine as RED with safety warning', () => {
    const res = verifyMedicine(
      { ...makeGenuineInput(), mfgDate: '2023-01-01', expDate: '2025-12-31' },
      baseCtx
    );
    expect(res.verdict).toBe('RED');
    expect(res.trustScore).toBeLessThanOrEqual(42);
    expect(res.safetyWarning).toMatch(/Do not take this medicine/i);
    expect(res.reasons.some((r) => r.code === 'EXPIRED')).toBe(true);
  });

  it('3. flags manufacturing date after expiry date', () => {
    const res = verifyMedicine(
      { ...makeGenuineInput(), mfgDate: '2028-05-01', expDate: '2027-05-01' },
      baseCtx
    );
    expect(res.reasons.some((r) => r.code === 'MFG_AFTER_EXP')).toBe(true);
    expect(res.trustScore).toBeLessThan(80);
  });

  it('4. flags manufacturing date in the future', () => {
    const res = verifyMedicine(
      { ...makeGenuineInput(), mfgDate: '2027-06-01', expDate: '2029-06-01' },
      baseCtx
    );
    expect(res.reasons.some((r) => r.code === 'MFG_FUTURE')).toBe(true);
  });

  it('5. flags impossible expiry date format (e.g. 99/2099)', () => {
    const res = verifyMedicine(
      { ...makeGenuineInput(), expDate: '99/2099' },
      baseCtx
    );
    expect(res.reasons.some((r) => r.code === 'EXP_INVALID')).toBe(true);
  });

  it('6. flags unusually short shelf life', () => {
    const res = verifyMedicine(
      { ...makeGenuineInput(), mfgDate: '2026-12-01', expDate: '2027-01-15' },
      baseCtx
    );
    expect(res.reasons.some((r) => r.code === 'SHELF_LIFE_SHORT')).toBe(true);
  });

  it('7. flags unusually long shelf life (e.g. 10 years)', () => {
    const res = verifyMedicine(
      { ...makeGenuineInput(), mfgDate: '2026-01-01', expDate: '2036-01-01' },
      baseCtx
    );
    expect(res.reasons.some((r) => r.code === 'SHELF_LIFE_LONG')).toBe(true);
  });

  it('8. forces RED verdict for a recalled batch', () => {
    const recMed = seed.medicines.find((m) => m.id === recalled.medicine_id);
    const res = verifyMedicine(
      {
        ...makeGenuineInput(),
        name: recMed.name,
        composition: recMed.composition,
        strength: recMed.strength,
        manufacturer: recMed.manufacturer,
        licenceNo: recMed.licence_no,
        batchNo: recalled.batch_no,
        barcode: recMed.gtin,
      },
      baseCtx
    );
    expect(res.verdict).toBe('RED');
    expect(res.trustScore).toBeLessThanOrEqual(22);
    expect(res.recall).not.toBeNull();
    expect(res.reasons.some((r) => r.code === 'RECALLED_BATCH')).toBe(true);
  });

  it('9. flags invalid GS1 check digit on barcode', () => {
    const badBarcode = med1.gtin.slice(0, -1) + String((Number(med1.gtin.slice(-1)) + 3) % 10);
    const res = verifyMedicine({ ...makeGenuineInput(), barcode: badBarcode }, baseCtx);
    expect(res.reasons.some((r) => r.code === 'BARCODE_CHECK_DIGIT')).toBe(true);
  });

  it('10. flags barcode GTIN mismatching printed medicine', () => {
    const res = verifyMedicine({ ...makeGenuineInput(), barcode: med2.gtin }, baseCtx);
    expect(res.reasons.some((r) => r.code === 'BARCODE_MISMATCH')).toBe(true);
  });

  it('11. flags MRP far below known range', () => {
    const res = verifyMedicine({ ...makeGenuineInput(), mrp: 4 }, baseCtx);
    expect(res.reasons.some((r) => r.code === 'MRP_LOW')).toBe(true);
  });

  it('12. flags MRP far above known range', () => {
    const res = verifyMedicine({ ...makeGenuineInput(), mrp: 299 }, baseCtx);
    expect(res.reasons.some((r) => r.code === 'MRP_HIGH')).toBe(true);
  });

  it('13. flags batch pattern mismatch for manufacturer', () => {
    const res = verifyMedicine({ ...makeGenuineInput(), batchNo: 'ZZ9999' }, baseCtx);
    expect(res.reasons.some((r) => r.code === 'BATCH_PATTERN_MISMATCH')).toBe(true);
  });

  it('14. flags unknown medicine not in reference registry', () => {
    const res = verifyMedicine(
      { ...makeGenuineInput(), name: 'QuackMiracleXyz 999', composition: 'Unknownium' },
      baseCtx
    );
    expect(res.reasons.some((r) => r.code === 'DB_NOT_FOUND')).toBe(true);
    expect(res.matchedMedicine).toBeNull();
  });

  it('15. penalises low packaging similarity (<55%)', () => {
    const res = verifyMedicine({ ...makeGenuineInput(), packagingSimilarityPct: 32 }, baseCtx);
    expect(res.packagingSimilarityPct).toBe(32);
    expect(res.reasons.some((r) => r.code === 'PACKAGING_LOW')).toBe(true);
  });

  it('16. flags 3+ community reports in the last 90 days', () => {
    const mockReports = [1, 2, 3].map((i) => ({
      batch_no: 'KV260142A',
      manufacturer: med1.manufacturer,
      created_at: new Date(NOW.getTime() - i * 86400000).toISOString(),
    }));
    const res = verifyMedicine(makeGenuineInput(), { ...baseCtx, reports: mockReports });
    expect(res.communityReports90d).toBe(3);
    expect(res.reasons.some((r) => r.code === 'COMMUNITY_BATCH_FLAGGED')).toBe(true);
  });

  it('17. ignores community reports older than 90 days', () => {
    const oldReports = [1, 2, 3, 4].map((i) => ({
      batch_no: 'KV260142A',
      manufacturer: med1.manufacturer,
      created_at: new Date(NOW.getTime() - (120 + i) * 86400000).toISOString(),
    }));
    const res = verifyMedicine(makeGenuineInput(), { ...baseCtx, reports: oldReports });
    expect(res.communityReports90d).toBe(0);
  });

  it('18. detects missing mandatory fields, spelling anomalies, and font inconsistencies', () => {
    const res = verifyMedicine(
      {
        name: 'Paracetmol 500',
        ocrText: 'amoxcillin tablt batch',
        fontInconsistency: true,
        ocrConfidence: 42,
      },
      baseCtx
    );
    expect(res.mandatoryFieldsMissing.length).toBeGreaterThanOrEqual(4);
    expect(res.reasons.some((r) => r.code === 'MISSING_FIELDS')).toBe(true);
    expect(res.reasons.some((r) => r.code === 'SPELLING_ANOMALY')).toBe(true);
    expect(res.reasons.some((r) => r.code === 'FONT_ANOMALY')).toBe(true);
    expect(res.reasons.some((r) => r.code === 'LOW_OCR_CONF')).toBe(true);
  });
});
