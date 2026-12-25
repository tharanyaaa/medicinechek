/**
 * GS1 GTIN / EAN-13 / EAN-8 / UPC-A / DataMatrix parser & check-digit validator.
 * Shared between client scan pipeline and Express backend verification engine.
 */

export function computeGs1CheckDigit(digitsWithoutCheck) {
  if (!/^\d+$/.test(digitsWithoutCheck)) return -1;
  let sum = 0;
  const len = digitsWithoutCheck.length;
  for (let i = 0; i < len; i++) {
    const digit = Number(digitsWithoutCheck[len - 1 - i]);
    // Weight alternates 3, 1, 3, 1... from rightmost digit before check digit
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  const mod = sum % 10;
  return mod === 0 ? 0 : 10 - mod;
}

export function isValidGs1CheckDigit(code) {
  if (!code) return false;
  const digits = String(code).replace(/\D/g, '');
  if (![8, 12, 13, 14].includes(digits.length)) return false;
  const body = digits.slice(0, -1);
  const check = Number(digits.slice(-1));
  return computeGs1CheckDigit(body) === check;
}

export function makeValidGtin13(prefix12) {
  const clean = String(prefix12).replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  return clean + String(computeGs1CheckDigit(clean));
}

export function normalizeGtin14(code) {
  const digits = String(code || '').replace(/\D/g, '');
  if (![8, 12, 13, 14].includes(digits.length)) return '';
  return digits.padStart(14, '0');
}

/**
 * Parse GS1 element string from QR/DataMatrix payload.
 * Supports bracketed "(01)0890...(10)BATCH(17)YYMMDD" and FNC1/ASCII 29 separated forms.
 */
export function parseGs1Payload(raw) {
  if (!raw || typeof raw !== 'string') {
    return { raw: '', format: 'none', gtin: '', batchNo: '', expDate: '', serial: '', validCheckDigit: false };
  }
  const text = raw.trim();

  // Check if URL containing GTIN or batch params (e.g. demo QR codes)
  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const gtin = (url.searchParams.get('gtin') || url.searchParams.get('01') || '').replace(/\D/g, '');
      const batchNo = url.searchParams.get('batch') || url.searchParams.get('10') || '';
      const exp = url.searchParams.get('exp') || url.searchParams.get('17') || '';
      return {
        raw: text,
        format: 'URL_QR',
        gtin,
        batchNo,
        expDate: normalizeGs1Date(exp),
        serial: url.searchParams.get('sn') || url.searchParams.get('21') || '',
        validCheckDigit: gtin ? isValidGs1CheckDigit(gtin) : false,
      };
    } catch {
      // fall through
    }
  }

  // Pure numeric barcode (EAN-8, UPC-A, EAN-13, GTIN-14)
  if (/^\d{8,14}$/.test(text) && [8, 12, 13, 14].includes(text.length)) {
    return {
      raw: text,
      format: `GTIN-${text.length}`,
      gtin: text,
      batchNo: '',
      expDate: '',
      serial: '',
      validCheckDigit: isValidGs1CheckDigit(text),
    };
  }

  // Bracketed GS1 format: (01)08901234567890(17)270831(10)AX2401(21)SN001
  const bracketed = { gtin: '', batchNo: '', expDate: '', serial: '' };
  if (text.includes('(01)') || text.includes('(10)') || text.includes('(17)')) {
    const gtinM = text.match(/\(01\)(\d{14})/);
    const expM = text.match(/\(17\)(\d{6})/);
    const batchM = text.match(/\(10\)([A-Za-z0-9\-/]{1,20})/);
    const serialM = text.match(/\(21\)([A-Za-z0-9\-/]{1,20})/);
    if (gtinM) bracketed.gtin = gtinM[1];
    if (expM) bracketed.expDate = normalizeGs1Date(expM[1]);
    if (batchM) bracketed.batchNo = batchM[1];
    if (serialM) bracketed.serial = serialM[1];
    return {
      raw: text,
      format: 'GS1_DATAMATRIX',
      ...bracketed,
      validCheckDigit: bracketed.gtin ? isValidGs1CheckDigit(bracketed.gtin) : false,
    };
  }

  // Unbracketed GS1 (starts with optional ]d2 or ]Q3 and AI 01)
  const stripped = text.replace(/^\][A-Za-z]\d/, '');
  const gs = '\u001d';
  if (/^01\d{14}/.test(stripped)) {
    const gtin = stripped.slice(2, 16);
    let rest = stripped.slice(16);
    let expDate = '';
    let batchNo = '';
    let serial = '';
    let guard = 0;
    while (rest.length > 0 && guard < 10) {
      guard++;
      rest = rest.replace(/^\u001d+/, '');
      if (rest.startsWith('17') && rest.length >= 8) {
        expDate = normalizeGs1Date(rest.slice(2, 8));
        rest = rest.slice(8);
      } else if (rest.startsWith('10')) {
        const end = rest.indexOf(gs, 2);
        batchNo = end === -1 ? rest.slice(2, 22) : rest.slice(2, end);
        rest = end === -1 ? '' : rest.slice(end + 1);
      } else if (rest.startsWith('21')) {
        const end = rest.indexOf(gs, 2);
        serial = end === -1 ? rest.slice(2, 22) : rest.slice(2, end);
        rest = end === -1 ? '' : rest.slice(end + 1);
      } else if (rest.startsWith('11') && rest.length >= 8) {
        rest = rest.slice(8);
      } else {
        break;
      }
    }
    return {
      raw: text,
      format: 'GS1_DATAMATRIX',
      gtin,
      batchNo,
      expDate,
      serial,
      validCheckDigit: isValidGs1CheckDigit(gtin),
    };
  }

  // Unknown barcode payload
  const anyDigits = text.match(/\b\d{8,14}\b/);
  const fallbackGtin = anyDigits && [8, 12, 13, 14].includes(anyDigits[0].length) ? anyDigits[0] : '';
  return {
    raw: text,
    format: 'OTHER',
    gtin: fallbackGtin,
    batchNo: '',
    expDate: '',
    serial: '',
    validCheckDigit: fallbackGtin ? isValidGs1CheckDigit(fallbackGtin) : false,
  };
}

function normalizeGs1Date(yymmdd) {
  if (!yymmdd) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(yymmdd)) return yymmdd;
  if (/^\d{6}$/.test(yymmdd)) {
    const yy = Number(yymmdd.slice(0, 2));
    const mm = yymmdd.slice(2, 4);
    const dd = yymmdd.slice(4, 6);
    const year = yy >= 70 ? 1900 + yy : 2000 + yy;
    const day = dd === '00' ? '28' : dd;
    return `${year}-${mm}-${day}`;
  }
  return '';
}
