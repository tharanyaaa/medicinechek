import { makeValidGtin13 } from './gs1.js';

/**
 * Clearly-labelled FAKE / FICTIONAL sample dataset for MediCheck India demo.
 * NONE of these medicine brands or manufacturers are real commercial entities.
 * Shared so offline localStorage fallback has the exact same 40 medicines,
 * 100 batches, 10 recalls, and 60 demo reports as the SQLite database.
 */

export const SAMPLE_MANUFACTURERS = [
  { name: 'Kaveri BioLabs (DEMO)', licence: 'TN/DEMO/2024/101', prefix: 'KV', city: 'Chennai', hist: [0.18, 0.34, 0.48], phash: '1011001011010100101010110011010110010110101011000101101011001010' },
  { name: 'Deccan Care Formulations (DEMO)', licence: 'TS/DEMO/2023/204', prefix: 'DC', city: 'Hyderabad', hist: [0.42, 0.28, 0.30], phash: '1100101001101001110010100101101010110100011010101001110001010110' },
  { name: 'Sahyadri MedTech (DEMO)', licence: 'MH/DEMO/2022/309', prefix: 'SM', city: 'Pune', hist: [0.22, 0.46, 0.32], phash: '0110110010010110010110101100011010101001011011001001010110110010' },
  { name: 'Narmada Remedies (DEMO)', licence: 'GJ/DEMO/2024/415', prefix: 'NR', city: 'Ahmedabad', hist: [0.35, 0.35, 0.30], phash: '1010010111000011101001010011110011010010010110110011110010010110' },
  { name: 'Ganga HealthWorks (DEMO)', licence: 'UP/DEMO/2021/522', prefix: 'GH', city: 'Lucknow', hist: [0.50, 0.25, 0.25], phash: '0011110010100101110000110101101010010110001111001101001001011010' },
  { name: 'Malabar Generics (DEMO)', licence: 'KL/DEMO/2023/618', prefix: 'MG', city: 'Kochi', hist: [0.16, 0.40, 0.44], phash: '1110000101011010100101100110100111000011101001010101101011001001' },
  { name: 'Aravalli PharmaTrust (DEMO)', licence: 'RJ/DEMO/2022/731', prefix: 'AP', city: 'Jaipur', hist: [0.29, 0.39, 0.32], phash: '0101101011001100011010011001011010100101110000110011110001101010' },
  { name: 'Hooghly LifeSciences (DEMO)', licence: 'WB/DEMO/2024/842', prefix: 'HL', city: 'Kolkata', hist: [0.38, 0.32, 0.30], phash: '1001011001101001101101000100101111010010001011011010010101011010' },
];

const MEDICINE_TEMPLATES = [
  ['DEMO-Paracetamex 500', 'Paracetamol', '500 mg', 18, 42, 36],
  ['DEMO-Paracetamex 650', 'Paracetamol', '650 mg', 28, 56, 36],
  ['DEMO-Amoxicare 500', 'Amoxicillin', '500 mg', 75, 140, 24],
  ['DEMO-AzithroSafe 500', 'Azithromycin', '500 mg', 95, 165, 24],
  ['DEMO-CetriClear 10', 'Cetirizine', '10 mg', 15, 38, 36],
  ['DEMO-PantoShield 40', 'Pantoprazole', '40 mg', 65, 130, 24],
  ['DEMO-OmepraCalm 20', 'Omeprazole', '20 mg', 40, 88, 24],
  ['DEMO-MetforBalance 500', 'Metformin', '500 mg', 25, 62, 36],
  ['DEMO-MetforBalance 850', 'Metformin', '850 mg', 38, 78, 36],
  ['DEMO-AmloGuard 5', 'Amlodipine', '5 mg', 24, 58, 36],
  ['DEMO-TelmiPulse 40', 'Telmisartan', '40 mg', 80, 155, 24],
  ['DEMO-AtorvaLine 10', 'Atorvastatin', '10 mg', 55, 118, 24],
  ['DEMO-AtorvaLine 20', 'Atorvastatin', '20 mg', 95, 180, 24],
  ['DEMO-MontelEase 10', 'Montelukast', '10 mg', 85, 160, 24],
  ['DEMO-IbuRelief 400', 'Ibuprofen', '400 mg', 16, 40, 36],
  ['DEMO-DicloFlex 50', 'Diclofenac', '50 mg', 20, 48, 36],
  ['DEMO-ORS-HydraPlus', 'Oral Rehydration Salts', '21.8 g', 18, 32, 24],
  ['DEMO-CiproShield 500', 'Ciprofloxacin', '500 mg', 42, 85, 24],
  ['DEMO-DoxyTrust 100', 'Doxycycline', '100 mg', 35, 72, 24],
  ['DEMO-LevoCet 5', 'Levocetirizine', '5 mg', 22, 54, 36],
  ['DEMO-RaniQuiet 150', 'Ranitidine', '150 mg', 15, 34, 24],
  ['DEMO-CalciumCore 500', 'Calcium Carbonate + D3', '500 mg', 65, 125, 24],
  ['DEMO-IronPlus Folic', 'Ferrous Ascorbate', '100 mg', 70, 138, 24],
  ['DEMO-VitaB12 Nerve', 'Methylcobalamin', '1500 mcg', 80, 155, 24],
  ['DEMO-ZincImmune 50', 'Zinc Acetate', '50 mg', 25, 55, 24],
  ['DEMO-AspiThin 75', 'Aspirin', '75 mg', 10, 24, 36],
  ['DEMO-LosarSteady 50', 'Losartan', '50 mg', 42, 88, 36],
  ['DEMO-GlimeNorm 2', 'Glimepiride', '2 mg', 48, 98, 24],
  ['DEMO-Levothyro 50', 'Levothyroxine', '50 mcg', 95, 165, 24],
  ['DEMO-AlbenClear 400', 'Albendazole', '400 mg', 12, 28, 36],
  ['DEMO-OndemCalm 4', 'Ondansetron', '4 mg', 35, 78, 24],
  ['DEMO-DomQuiet 10', 'Domperidone', '10 mg', 24, 52, 24],
  ['DEMO-CefixPrime 200', 'Cefixime', '200 mg', 92, 168, 24],
  ['DEMO-AmoxClav 625', 'Amoxicillin + Clavulanic', '625 mg', 145, 260, 18],
  ['DEMO-FluconSafe 150', 'Fluconazole', '150 mg', 28, 65, 24],
  ['DEMO-ClopiFlow 75', 'Clopidogrel', '75 mg', 60, 125, 24],
  ['DEMO-RosuClear 10', 'Rosuvastatin', '10 mg', 78, 152, 24],
  ['DEMO-SalbuBreathe 4', 'Salbutamol', '4 mg', 14, 35, 24],
  ['DEMO-FexoClear 120', 'Fexofenadine', '120 mg', 88, 172, 24],
  ['DEMO-ChloroDemo 250', 'Chloroquine (DEMO)', '250 mg', 18, 45, 36],
];

export const INDIAN_CITIES = [
  { city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', pincode: '600001', lat: 13.0827, lng: 80.2707, area: 'T. Nagar' },
  { city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641001', lat: 11.0168, lng: 76.9558, area: 'RS Puram' },
  { city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', pincode: '625001', lat: 9.9252, lng: 78.1198, area: 'Anna Nagar' },
  { city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', pincode: '560001', lat: 12.9716, lng: 77.5946, area: 'Indiranagar' },
  { city: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', pincode: '500001', lat: 17.385, lng: 78.4867, area: 'Banjara Hills' },
  { city: 'Mumbai', district: 'Mumbai Suburban', state: 'Maharashtra', pincode: '400001', lat: 19.076, lng: 72.8777, area: 'Andheri West' },
  { city: 'Pune', district: 'Pune', state: 'Maharashtra', pincode: '411001', lat: 18.5204, lng: 73.8567, area: 'Kothrud' },
  { city: 'Delhi', district: 'New Delhi', state: 'Delhi', pincode: '110001', lat: 28.6139, lng: 77.209, area: 'Connaught Place' },
  { city: 'Lucknow', district: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001', lat: 26.8467, lng: 80.9462, area: 'Hazratganj' },
  { city: 'Jaipur', district: 'Jaipur', state: 'Rajasthan', pincode: '302001', lat: 26.9124, lng: 75.7873, area: 'Malviya Nagar' },
  { city: 'Ahmedabad', district: 'Ahmedabad', state: 'Gujarat', pincode: '380001', lat: 23.0225, lng: 72.5714, area: 'Navrangpura' },
  { city: 'Kolkata', district: 'Kolkata', state: 'West Bengal', pincode: '700001', lat: 22.5726, lng: 88.3639, area: 'Park Street' },
  { city: 'Kochi', district: 'Ernakulam', state: 'Kerala', pincode: '682001', lat: 9.9312, lng: 76.2673, area: 'Edappally' },
  { city: 'Bhopal', district: 'Bhopal', state: 'Madhya Pradesh', pincode: '462001', lat: 23.2599, lng: 77.4126, area: 'MP Nagar' },
  { city: 'Patna', district: 'Patna', state: 'Bihar', pincode: '800001', lat: 25.5941, lng: 85.1376, area: 'Kankarbagh' },
  { city: 'Guwahati', district: 'Kamrup Metro', state: 'Assam', pincode: '781001', lat: 26.1445, lng: 91.7362, area: 'Paltan Bazaar' },
];

/** Deterministic pseudo-random generator so seeds stay reproducible. */
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export function buildSeedData() {
  const rand = seededRandom(20260308);

  const medicines = MEDICINE_TEMPLATES.map((tpl, idx) => {
    const [name, composition, strength, mrpMin, mrpMax, shelfLife] = tpl;
    const mfg = SAMPLE_MANUFACTURERS[idx % SAMPLE_MANUFACTURERS.length];
    const gtin = makeValidGtin13(`890999${String(idx + 1).padStart(6, '0')}`);
    // Slight deterministic variation per medicine around manufacturer template
    const shift = ((idx % 5) - 2) * 0.03;
    const r = Math.max(0.05, Math.min(0.85, mfg.hist[0] + shift));
    const g = Math.max(0.05, Math.min(0.85, mfg.hist[1] - shift / 2));
    const b = Math.max(0.05, 1 - r - g);
    const norm = r + g + b;
    return {
      id: idx + 1,
      name,
      composition,
      strength,
      manufacturer: mfg.name,
      licence_no: mfg.licence,
      batch_regex: `^${mfg.prefix}[2][4-7]\\d{4}[A-Z]?$`,
      gtin,
      mrp_min: mrpMin,
      mrp_max: mrpMax,
      shelf_life_months: shelfLife,
      ref_color_hist: JSON.stringify([
        Number((r / norm).toFixed(3)),
        Number((g / norm).toFixed(3)),
        Number((b / norm).toFixed(3)),
      ]),
      ref_phash: mfg.phash,
      is_demo_sample: 1,
    };
  });

  // 100 batches spread across the 40 medicines
  const batches = [];
  let batchId = 1;
  // First 4 deterministic batches used for Demo Mode cases
  const fixedBatches = [
    { medicine_id: 1, batch_no: 'KV260142A', mfg_date: '2026-01-15', exp_date: '2028-12-31', mrp: 30, status: 'active' },
    { medicine_id: 2, batch_no: 'DC240318B', mfg_date: '2024-03-01', exp_date: '2026-02-28', mrp: 42, status: 'active' },
    { medicine_id: 3, batch_no: 'SM260777X', mfg_date: '2026-04-10', exp_date: '2028-03-31', mrp: 108, status: 'flagged' },
    { medicine_id: 4, batch_no: 'NR250911R', mfg_date: '2025-09-01', exp_date: '2027-08-31', mrp: 125, status: 'flagged' },
  ];
  for (const fb of fixedBatches) {
    batches.push({ id: batchId++, ...fb, report_count: fb.status === 'flagged' ? 4 : 0 });
  }

  const years = ['24', '25', '26'];
  const suffixes = ['A', 'B', 'C', 'D', ''];
  while (batches.length < 100) {
    const med = medicines[(batchId - 1) % medicines.length];
    const mfg = SAMPLE_MANUFACTURERS[(med.id - 1) % SAMPLE_MANUFACTURERS.length];
    const yr = years[Math.floor(rand() * years.length)];
    const seq = String(1000 + Math.floor(rand() * 8999));
    const suf = suffixes[Math.floor(rand() * suffixes.length)];
    const batch_no = `${mfg.prefix}${yr}${seq}${suf}`;
    if (batches.some((b) => b.batch_no === batch_no)) continue;
    const month = String(1 + Math.floor(rand() * 12)).padStart(2, '0');
    const mfgYear = 2000 + Number(yr);
    const expYear = mfgYear + Math.round(med.shelf_life_months / 12);
    const mrp = Number((med.mrp_min + rand() * (med.mrp_max - med.mrp_min)).toFixed(2));
    batches.push({
      id: batchId++,
      medicine_id: med.id,
      batch_no,
      mfg_date: `${mfgYear}-${month}-01`,
      exp_date: `${expYear}-${month}-28`,
      mrp,
      status: 'active',
      report_count: 0,
    });
  }

  // 10 clearly-labelled DEMO recalls
  const recallReasons = [
    'Substandard dissolution profile found in simulated lab QA (DEMO)',
    'Mislabelled strength detected in sample inspection (DEMO)',
    'Moisture ingress reported in blister foil seal (DEMO)',
    'Counterfeit batch number cloning reported across 3 districts (DEMO)',
    'Missing mandatory Schedule H warning on foil strip (DEMO)',
    'Incorrect manufacturer licence number printed on pack (DEMO)',
    'Abnormal discoloration reported in demo stability test (DEMO)',
    'Active ingredient below threshold in mock quality audit (DEMO)',
    'Unauthorised relabelling of expired stock suspected (DEMO)',
    'Packaging tamper seal integrity failure in sample check (DEMO)',
  ];
  const recallIndices = [3, 6, 11, 16, 22, 29, 36, 44, 53, 64]; // index 3 is NR250911R (Demo Recalled Case)
  const recalls = recallIndices.map((bIdx, i) => {
    const batch = batches[bIdx];
    const med = medicines.find((m) => m.id === batch.medicine_id);
    const daysAgo = 5 + i * 7;
    const issued = new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);
    return {
      id: i + 1,
      medicine_id: med.id,
      medicine_name: med.name,
      batch_no: batch.batch_no,
      reason: recallReasons[i],
      severity: i % 3 === 0 ? 'CRITICAL' : i % 3 === 1 ? 'HIGH' : 'MODERATE',
      issued_date: issued,
      authority: 'CDSCO-DEMO Alert Board (Fictional)',
    };
  });

  // 60 demo reports spread across Indian cities over last 90 days
  const sampleNotes = [
    'Print quality looked blurry and smudged near the expiry date.',
    'Blister foil colour was noticeably lighter than previous strip.',
    'Sold at a steep discount without a proper bill.',
    'QR code on the back failed to scan or returned mismatch.',
    'Tablet odour felt unusual compared to regular pharmacy pack.',
    'Batch font appeared inconsistent with the rest of the label.',
    'Licence number missing or partially cut off on the edge.',
    'Reported during community pharmacy awareness check (DEMO).',
  ];

  // Focus extra reports on a few batches so auto-flagging & inspector dashboard look realistic
  const hotBatchIndices = [2, 3, 6, 11, 16, 22, 29, 36, 41, 48, 55, 62];
  const reports = [];
  for (let i = 0; i < 60; i++) {
    const bIdx = i < 38 ? hotBatchIndices[i % hotBatchIndices.length] : Math.floor(rand() * batches.length);
    const batch = batches[bIdx];
    const med = medicines.find((m) => m.id === batch.medicine_id);
    const loc = INDIAN_CITIES[i % INDIAN_CITIES.length];
    const jitterLat = (rand() - 0.5) * 0.08;
    const jitterLng = (rand() - 0.5) * 0.08;
    const daysAgo = Math.floor(rand() * 82);
    const createdAt = new Date(Date.now() - daysAgo * 86400000 - Math.floor(rand() * 43200000)).toISOString();
    reports.push({
      id: i + 1,
      device_id: `demo-device-${(i % 18) + 1}`,
      medicine_id: med.id,
      medicine_name: med.name,
      batch_no: batch.batch_no,
      manufacturer: med.manufacturer,
      area: loc.area,
      city: loc.city,
      district: loc.district,
      pincode: loc.pincode,
      lat: Number((loc.lat + jitterLat).toFixed(5)),
      lng: Number((loc.lng + jitterLng).toFixed(5)),
      thumbnail: null,
      note: sampleNotes[i % sampleNotes.length],
      created_at: createdAt,
    });
  }

  // Sync batch report_count & auto-flag status (>= 3 reports)
  const countMap = new Map();
  for (const r of reports) {
    countMap.set(r.batch_no, (countMap.get(r.batch_no) || 0) + 1);
  }
  for (const b of batches) {
    const cnt = countMap.get(b.batch_no) || 0;
    b.report_count = cnt;
    if (cnt >= 3 || recalls.some((rc) => rc.batch_no === b.batch_no)) {
      b.status = 'flagged';
    }
  }

  // Pre-seed a few demo scans so Inspector Dashboard charts are populated on first open
  const scans = [];
  const verdicts = ['GREEN', 'GREEN', 'GREEN', 'YELLOW', 'YELLOW', 'RED'];
  for (let i = 0; i < 36; i++) {
    const batch = batches[i % batches.length];
    const med = medicines.find((m) => m.id === batch.medicine_id);
    const v = i < 4 ? ['GREEN', 'YELLOW', 'YELLOW', 'RED'][i] : verdicts[i % verdicts.length];
    const score = v === 'GREEN' ? 84 + (i % 15) : v === 'YELLOW' ? 54 + (i % 22) : 18 + (i % 28);
    const createdAt = new Date(Date.now() - (i * 2) * 86400000).toISOString();
    scans.push({
      id: i + 1,
      device_id: `demo-device-${(i % 12) + 1}`,
      medicine_name: med.name,
      batch_no: batch.batch_no,
      trust_score: score,
      verdict: v,
      ocr_confidence: 72 + (i % 24),
      reasons_json: JSON.stringify(
        v === 'GREEN'
          ? ['All label fields match the demo reference registry.']
          : v === 'YELLOW'
            ? ['Minor OCR discrepancy or packaging variance detected.']
            : ['Critical alert: expired, recalled, or heavily reported batch.']
      ),
      breakdown_json: JSON.stringify({}),
      created_at: createdAt,
    });
  }

  return { medicines, batches, recalls, reports, scans };
}

/** Nearby Jan Aushadhi Kendra & licensed pharmacy demo entries for Result screen. */
export const DEMO_PHARMACIES = [
  { name: 'PMBJK Jan Aushadhi Kendra — Central (DEMO)', type: 'Jan Aushadhi', city: 'Chennai', lat: 13.0604, lng: 80.2496, hours: '8:00 AM – 9:00 PM', phone: '+91-44-0000-0101' },
  { name: 'PMBJK Jan Aushadhi Kendra — Park Town (DEMO)', type: 'Jan Aushadhi', city: 'Chennai', lat: 13.0818, lng: 80.2755, hours: '8:30 AM – 8:30 PM', phone: '+91-44-0000-0102' },
  { name: 'Arogya Licensed Pharmacy (DEMO)', type: 'Licensed Pharmacy', city: 'Chennai', lat: 13.0418, lng: 80.2341, hours: '24 Hours', phone: '+91-44-0000-0103' },
  { name: 'PMBJK Jan Aushadhi Kendra — Indiranagar (DEMO)', type: 'Jan Aushadhi', city: 'Bengaluru', lat: 12.9784, lng: 77.6408, hours: '8:00 AM – 9:00 PM', phone: '+91-80-0000-0201' },
  { name: 'PMBJK Jan Aushadhi Kendra — Banjara (DEMO)', type: 'Jan Aushadhi', city: 'Hyderabad', lat: 17.4126, lng: 78.4482, hours: '8:00 AM – 9:00 PM', phone: '+91-40-0000-0301' },
  { name: 'PMBJK Jan Aushadhi Kendra — Andheri (DEMO)', type: 'Jan Aushadhi', city: 'Mumbai', lat: 19.1197, lng: 72.8464, hours: '8:00 AM – 9:30 PM', phone: '+91-22-0000-0401' },
  { name: 'PMBJK Jan Aushadhi Kendra — Connaught (DEMO)', type: 'Jan Aushadhi', city: 'Delhi', lat: 28.6315, lng: 77.2167, hours: '8:00 AM – 9:00 PM', phone: '+91-11-0000-0501' },
  { name: 'PMBJK Jan Aushadhi Kendra — Hazratganj (DEMO)', type: 'Jan Aushadhi', city: 'Lucknow', lat: 26.8501, lng: 80.9499, hours: '8:30 AM – 8:30 PM', phone: '+91-522-0000-0601' },
  { name: 'PMBJK Jan Aushadhi Kendra — Park Street (DEMO)', type: 'Jan Aushadhi', city: 'Kolkata', lat: 22.5535, lng: 88.3521, hours: '8:30 AM – 8:30 PM', phone: '+91-33-0000-0701' },
];
