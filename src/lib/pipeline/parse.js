import Fuse from 'fuse.js';

/**
 * Extract structured medicine fields from raw OCR text + optional barcode payload
 * using regexes + Fuse.js fuzzy lookup. Returns per-field confidence scores (0-100).
 */
export function parseExtractedFields(ocrText, barcodeResult = null, medicines = [], baseOcrConf = 70) {
  const text = String(ocrText || '').replace(/\r/g, '\n');
  const flat = text.replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();

  const pick = (regex) => {
    const m = text.match(regex);
    return m && m[1] ? m[1].trim() : '';
  };

  // Batch number
  let batchNo = pick(/(?:batch|b\.?\s*no\.?|lot)\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9\-/]{3,16})/i).toUpperCase();
  let batchConf = batchNo ? Math.min(95, baseOcrConf + 8) : 0;
  if (!batchNo && barcodeResult?.batchNo) {
    batchNo = barcodeResult.batchNo.toUpperCase();
    batchConf = 96;
  }

  // Mfg & Exp dates
  const mfgRaw = pick(/(?:mfg\.?|mfd\.?|manufactured|manf\.?)\s*(?:dt\.?|date)?\s*[:.\-]?\s*([A-Za-z]{3,9}[\s\-/.']*\d{2,4}|\d{1,2}[/\-.]\d{2,4}|\d{4}[/\-.]\d{1,2})/i);
  let expRaw = pick(/(?:exp\.?|expiry|expires|use\s*before)\s*(?:dt\.?|date)?\s*[:.\-]?\s*([A-Za-z]{3,9}[\s\-/.']*\d{2,4}|\d{1,2}[/\-.]\d{2,4}|\d{4}[/\-.]\d{1,2})/i);
  let expConf = expRaw ? Math.min(94, baseOcrConf + 5) : 0;
  if (!expRaw && barcodeResult?.expDate) {
    expRaw = barcodeResult.expDate;
    expConf = 95;
  }

  // MRP
  const mrpStr = pick(/(?:m\.?r\.?p\.?|rs\.?|inr|₹)\s*[:.\-]?\s*(\d{1,4}(?:\.\d{1,2})?)/i);
  const mrp = mrpStr ? Number(mrpStr) : '';

  // Licence number
  const licenceNo = pick(/(?:mfg\.?\s*lic\.?|lic\.?\s*no\.?|licence|license|m\.?l\.?)\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9/\-]{4,22})/i);

  // Strength
  const strength = pick(/\b(\d{1,4}(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu))\b/i);

  // Manufacturer
  let manufacturer = pick(/(?:mfg\.?\s*by|manufactured\s*by|marketed\s*by)\s*[:.\-]?\s*([A-Za-z][A-Za-z0-9\s&.,()\-]{3,48})/i);
  if (manufacturer) manufacturer = manufacturer.split(/\n|,|lic/i)[0].trim();

  // Fuzzy match medicine name against known catalog
  let name = '';
  let composition = '';
  let nameConf = 0;
  if (medicines.length > 0 && flat.length >= 3) {
    const fuse = new Fuse(medicines, {
      keys: ['name', 'composition'],
      threshold: 0.5,
      includeScore: true,
    });

    // Try candidate lines first
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length >= 4 && !/^(batch|mfg|exp|mrp|lic|store)/i.test(l));

    let bestHit = null;
    for (const line of lines.slice(0, 8)) {
      const hits = fuse.search(line);
      if (hits.length > 0 && (!bestHit || (hits[0].score ?? 1) < (bestHit.score ?? 1))) {
        bestHit = hits[0];
      }
    }
    if (!bestHit) {
      const hits = fuse.search(flat.slice(0, 120));
      if (hits.length > 0) bestHit = hits[0];
    }

    if (bestHit && (bestHit.score ?? 1) < 0.48) {
      name = bestHit.item.name;
      composition = bestHit.item.composition;
      nameConf = Math.round((1 - (bestHit.score ?? 1)) * 100);
      if (!manufacturer && bestHit.item.manufacturer) manufacturer = bestHit.item.manufacturer;
    } else if (lines[0]) {
      name = lines[0].slice(0, 48);
      nameConf = Math.min(60, baseOcrConf);
    }
  } else {
    const firstLine = text.split('\n').map((l) => l.trim()).find((l) => l.length >= 4) || '';
    name = firstLine.slice(0, 48);
    nameConf = name ? Math.min(55, baseOcrConf) : 0;
  }

  return {
    fields: {
      name,
      composition,
      strength,
      batchNo,
      mfgDate: mfgRaw,
      expDate: expRaw,
      manufacturer,
      licenceNo,
      mrp: mrp === '' ? '' : String(mrp),
      barcode: barcodeResult?.gtin || barcodeResult?.raw || '',
    },
    confidence: {
      name: nameConf,
      composition: composition ? Math.min(92, nameConf + 4) : 0,
      strength: strength ? Math.min(92, baseOcrConf + 6) : 0,
      batchNo: batchConf,
      mfgDate: mfgRaw ? Math.min(90, baseOcrConf) : 0,
      expDate: expConf,
      manufacturer: manufacturer ? Math.min(86, baseOcrConf) : 0,
      licenceNo: licenceNo ? Math.min(84, baseOcrConf) : 0,
      mrp: mrp !== '' ? Math.min(92, baseOcrConf + 5) : 0,
      barcode: barcodeResult?.gtin ? 98 : 0,
    },
  };
}
