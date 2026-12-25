import { buildSeedData, INDIAN_CITIES } from '../../shared/seedData.js';
import { submitReport } from './api.js';

const seed = buildSeedData();
const m1 = seed.medicines[0]; // DEMO-Paracetamex 500
const m2 = seed.medicines[1]; // DEMO-Paracetamex 650
const m3 = seed.medicines[2]; // DEMO-Amoxicare 500
const m4 = seed.medicines[3]; // DEMO-AzithroSafe 500

export const DEMO_CASES = [
  {
    id: 'genuine',
    label: 'Genuine Strip',
    badge: 'GREEN',
    description: 'Valid dates, matching GS1 barcode, expected MRP, clean packaging.',
    fields: {
      name: m1.name,
      composition: m1.composition,
      strength: m1.strength,
      batchNo: 'KV260142A',
      mfgDate: '2026-01-15',
      expDate: '2028-12-31',
      manufacturer: m1.manufacturer,
      licenceNo: m1.licence_no,
      mrp: '30',
      barcode: m1.gtin,
      packagingSimilarityPct: 93,
      ocrConfidence: 95,
      ocrText: `${m1.name} ${m1.composition} ${m1.strength} Batch KV260142A Mfg 01/2026 Exp 12/2028 MRP 30 Licence ${m1.licence_no}`,
      fontInconsistency: false,
    },
    confidence: {
      name: 96, composition: 94, strength: 95, batchNo: 97, mfgDate: 93, expDate: 95, manufacturer: 92, licenceNo: 90, mrp: 95, barcode: 98,
    },
  },
  {
    id: 'expired',
    label: 'Expired Batch',
    badge: 'RED',
    description: 'Otherwise legitimate strip whose expiry date has already passed.',
    fields: {
      name: m2.name,
      composition: m2.composition,
      strength: m2.strength,
      batchNo: 'DC240318B',
      mfgDate: '2024-03-01',
      expDate: '2026-02-28',
      manufacturer: m2.manufacturer,
      licenceNo: m2.licence_no,
      mrp: '42',
      barcode: m2.gtin,
      packagingSimilarityPct: 86,
      ocrConfidence: 91,
      ocrText: `${m2.name} ${m2.composition} ${m2.strength} Batch DC240318B Mfg 03/2024 Exp 02/2026 MRP 42 Licence ${m2.licence_no}`,
      fontInconsistency: false,
    },
    confidence: {
      name: 94, composition: 92, strength: 93, batchNo: 92, mfgDate: 89, expDate: 93, manufacturer: 90, licenceNo: 88, mrp: 92, barcode: 96,
    },
  },
  {
    id: 'suspicious',
    label: 'Suspicious Packaging',
    badge: 'YELLOW',
    description: 'Low packaging match, steep discount MRP, spelling glitch & font variance.',
    fields: {
      name: m3.name,
      composition: 'Amoxcillin',
      strength: m3.strength,
      batchNo: 'XX9981Z',
      mfgDate: '2026-04-10',
      expDate: '2028-03-31',
      manufacturer: m3.manufacturer,
      licenceNo: '',
      mrp: '35',
      barcode: '',
      packagingSimilarityPct: 48,
      ocrConfidence: 68,
      ocrText: `${m3.name} Amoxcillin 500 mg tablt Batch XX9981Z MRP 35`,
      fontInconsistency: true,
    },
    confidence: {
      name: 74, composition: 61, strength: 78, batchNo: 68, mfgDate: 70, expDate: 72, manufacturer: 65, licenceNo: 0, mrp: 75, barcode: 0,
    },
  },
  {
    id: 'recalled',
    label: 'Recalled Batch',
    badge: 'RED',
    description: 'Matches an active recall alert in the database plus multiple citizen reports.',
    fields: {
      name: m4.name,
      composition: m4.composition,
      strength: m4.strength,
      batchNo: 'NR250911R',
      mfgDate: '2025-09-01',
      expDate: '2027-08-31',
      manufacturer: m4.manufacturer,
      licenceNo: m4.licence_no,
      mrp: '125',
      barcode: m4.gtin,
      packagingSimilarityPct: 81,
      ocrConfidence: 90,
      ocrText: `${m4.name} ${m4.composition} ${m4.strength} Batch NR250911R Mfg 09/2025 Exp 08/2027 MRP 125 Licence ${m4.licence_no}`,
      fontInconsistency: false,
    },
    confidence: {
      name: 95, composition: 93, strength: 92, batchNo: 96, mfgDate: 90, expDate: 91, manufacturer: 92, licenceNo: 89, mrp: 94, barcode: 97,
    },
  },
];

const LIVE_NOTES = [
  'Live demo report: unusual blister foil sheen spotted at shop counter.',
  'Live demo report: expiry print rubbed off easily when touched.',
  'Live demo report: batch number flagged during stage simulation.',
  'Live demo report: deep discount without GST invoice reported.',
];

/** Simulate 1-3 real-time reports across India so Map & Inspector Dashboard update live. */
export async function simulateLiveReports(count = 2) {
  const candidates = [m3, m4, seed.medicines[6], seed.medicines[11]];
  const batches = ['SM260777X', 'NR250911R', 'GH251204A', 'KV268811C'];
  const created = [];
  for (let i = 0; i < count; i++) {
    const pick = Math.floor(Math.random() * candidates.length);
    const med = candidates[pick];
    const loc = INDIAN_CITIES[Math.floor(Math.random() * INDIAN_CITIES.length)];
    const r = await submitReport({
      medicineName: med.name,
      batchNo: batches[pick],
      manufacturer: med.manufacturer,
      area: loc.area,
      city: loc.city,
      district: loc.district,
      pincode: loc.pincode,
      lat: Number((loc.lat + (Math.random() - 0.5) * 0.06).toFixed(5)),
      lng: Number((loc.lng + (Math.random() - 0.5) * 0.06).toFixed(5)),
      note: LIVE_NOTES[Math.floor(Math.random() * LIVE_NOTES.length)],
    });
    created.push(r);
  }
  return created;
}
