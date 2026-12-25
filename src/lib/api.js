import Fuse from 'fuse.js';
import { verifyMedicine } from '../../shared/verify.js';
import { INDIAN_CITIES } from '../../shared/seedData.js';
import { getDeviceId, getOfflineDb, saveOfflineDb, getPref, setPref } from './storage.js';

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

async function request(path, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok) {
      const err = new Error(json.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHealth() {
  try {
    const data = await request('/api/health', {}, 2500);
    return { online: true, ...data };
  } catch {
    return { online: false, geminiEnabled: false };
  }
}

export async function searchMedicines(q = '') {
  try {
    const data = await request(`/api/medicines/search?q=${encodeURIComponent(q)}`);
    return { source: 'server', ...data };
  } catch {
    const db = getOfflineDb();
    if (!q.trim()) return { source: 'local', count: db.medicines.length, items: db.medicines };
    const fuse = new Fuse(db.medicines, {
      keys: [
        { name: 'name', weight: 0.55 },
        { name: 'composition', weight: 0.3 },
        { name: 'manufacturer', weight: 0.15 },
      ],
      threshold: 0.42,
      includeScore: true,
    });
    const items = fuse.search(q).slice(0, 20).map((m) => ({
      ...m.item,
      matchScore: Math.round((1 - (m.score ?? 1)) * 100),
    }));
    return { source: 'local', count: items.length, items };
  }
}

export async function verifyFields(fields, { lang = 'en', dryRun = false } = {}) {
  const deviceId = getDeviceId();
  try {
    const res = await request('/api/verify', {
      method: 'POST',
      body: JSON.stringify({ deviceId, lang, dryRun, fields }),
    });
    return { ...res, offline: false };
  } catch {
    // Seamless offline fallback using localStorage seed copy
    const db = getOfflineDb();
    const res = verifyMedicine(fields, {
      medicines: db.medicines,
      batches: db.batches,
      recalls: db.recalls,
      reports: db.reports,
      now: new Date(),
    });
    if (!dryRun) {
      db.scans.unshift({
        id: Date.now(),
        device_id: deviceId,
        medicine_name: fields.name || res.matchedMedicine?.name || 'Unknown',
        batch_no: (fields.batchNo || '').toUpperCase(),
        trust_score: res.trustScore,
        verdict: res.verdict,
        ocr_confidence: res.ocrConfidence,
        reasons_json: JSON.stringify(res.reasons.slice(0, 10)),
        created_at: new Date().toISOString(),
      });
      saveOfflineDb(db);
    }
    return { source: 'local', offline: true, ...res };
  }
}

export async function submitReport(payload) {
  const deviceId = getDeviceId();
  const body = { deviceId, ...payload };
  try {
    const created = await request('/api/reports', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return { ...created, offline: false };
  } catch {
    const db = getOfflineDb();
    const cityObj =
      INDIAN_CITIES.find((c) => c.pincode.slice(0, 3) === String(payload.pincode || '').slice(0, 3)) ||
      INDIAN_CITIES.find((c) => c.city.toLowerCase() === String(payload.city || '').toLowerCase()) ||
      INDIAN_CITIES[0];

    const record = {
      id: Date.now(),
      device_id: deviceId,
      medicine_name: payload.medicineName,
      batch_no: String(payload.batchNo || '').toUpperCase(),
      manufacturer: payload.manufacturer || 'Unknown',
      area: payload.area || cityObj.area,
      city: payload.city || cityObj.city,
      district: payload.district || cityObj.district,
      pincode: payload.pincode || cityObj.pincode,
      lat: payload.lat ?? cityObj.lat + (Math.random() - 0.5) * 0.04,
      lng: payload.lng ?? cityObj.lng + (Math.random() - 0.5) * 0.04,
      note: payload.note || '',
      thumbnail: payload.thumbnail || null,
      created_at: new Date().toISOString(),
    };
    db.reports.unshift(record);
    const count = db.reports.filter((r) => r.batch_no.toUpperCase() === record.batch_no).length;
    const batch = db.batches.find((b) => b.batch_no.toUpperCase() === record.batch_no);
    let autoFlagged = false;
    if (batch) {
      batch.report_count = count;
      if (count >= 3 && batch.status === 'active') {
        batch.status = 'flagged';
        autoFlagged = true;
      }
    }
    saveOfflineDb(db);
    return { ...record, reportCount: count, autoFlagged, offline: true };
  }
}

export async function fetchReports({ medicine = '', days = 90 } = {}) {
  try {
    const data = await request(
      `/api/reports?medicine=${encodeURIComponent(medicine)}&days=${encodeURIComponent(days)}`
    );
    return { source: 'server', ...data };
  } catch {
    const db = getOfflineDb();
    const cutoff = Date.now() - days * 86400000;
    const q = medicine.trim().toLowerCase();
    const items = db.reports.filter((r) => {
      const okTime = Date.parse(r.created_at) >= cutoff;
      const okMed =
        !q ||
        String(r.medicine_name).toLowerCase().includes(q) ||
        String(r.batch_no).toLowerCase().includes(q);
      return okTime && okMed;
    });
    return { source: 'local', count: items.length, items };
  }
}

export async function fetchReportStats() {
  try {
    return await request('/api/reports/stats');
  } catch {
    const db = getOfflineDb();
    const cutoff = Date.now() - 90 * 86400000;
    return {
      source: 'local',
      totalReports: db.reports.length,
      reports90d: db.reports.filter((r) => Date.parse(r.created_at) >= cutoff).length,
      flaggedBatches: db.batches.filter((b) => b.status === 'flagged' || b.status === 'escalated').length,
      totalScans: db.scans.length,
    };
  }
}

export async function fetchRecalls(q = '') {
  try {
    return await request(`/api/recalls?q=${encodeURIComponent(q)}`);
  } catch {
    const db = getOfflineDb();
    const ql = q.trim().toLowerCase();
    const items = ql
      ? db.recalls.filter(
          (r) =>
            r.medicine_name.toLowerCase().includes(ql) ||
            r.batch_no.toLowerCase().includes(ql) ||
            r.reason.toLowerCase().includes(ql)
        )
      : db.recalls;
    return { source: 'local', count: items.length, items };
  }
}

export async function tryGeminiExtract(imageBase64, mimeType = 'image/jpeg') {
  try {
    return await request('/api/ai/extract', {
      method: 'POST',
      body: JSON.stringify({ imageBase64, mimeType }),
    }, 12000);
  } catch {
    return { enabled: false };
  }
}

// --- Inspector API ---
export async function inspectorLogin(password) {
  try {
    const data = await request('/api/inspector/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setPref('inspectorToken', data.token);
    return { ok: true, token: data.token, offline: false };
  } catch (err) {
    if (err.status === 401) {
      throw new Error('Incorrect inspector password.');
    }
    // Offline demo fallback check
    if (password === 'medicheck-demo-2026') {
      setPref('inspectorToken', 'offline-demo-token');
      return { ok: true, token: 'offline-demo-token', offline: true };
    }
    throw err;
  }
}

export async function inspectorOverview() {
  const token = getPref('inspectorToken', '');
  try {
    return await request('/api/inspector/overview', {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (err) {
    if (err.status === 401) throw err;
    const db = getOfflineDb();
    const verdictSplit = { GREEN: 0, YELLOW: 0, RED: 0 };
    for (const s of db.scans) verdictSplit[s.verdict] = (verdictSplit[s.verdict] || 0) + 1;
    const mfgMap = new Map();
    const batchMap = new Map();
    const distMap = new Map();
    const monthMap = new Map();
    for (const r of db.reports) {
      mfgMap.set(r.manufacturer || 'Unknown', (mfgMap.get(r.manufacturer || 'Unknown') || 0) + 1);
      const bKey = r.batch_no;
      batchMap.set(bKey, {
        batch_no: r.batch_no,
        medicine_name: r.medicine_name,
        manufacturer: r.manufacturer,
        report_count: (batchMap.get(bKey)?.report_count || 0) + 1,
      });
      distMap.set(r.district || 'Unknown', (distMap.get(r.district || 'Unknown') || 0) + 1);
      const m = String(r.created_at).slice(0, 7);
      monthMap.set(m, (monthMap.get(m) || 0) + 1);
    }
    const flaggedBatches = db.batches
      .filter((b) => b.status !== 'active' || b.report_count >= 2)
      .map((b) => {
        const med = db.medicines.find((m) => m.id === b.medicine_id);
        return {
          ...b,
          medicine_name: med?.name || 'Unknown',
          manufacturer: med?.manufacturer || 'Unknown',
          is_recalled: db.recalls.some((rc) => rc.batch_no === b.batch_no) ? 1 : 0,
        };
      })
      .sort((a, b) => b.is_recalled - a.is_recalled || b.report_count - a.report_count);
    return {
      source: 'local',
      totals: {
        scans: db.scans.length,
        reports: db.reports.length,
        recalls: db.recalls.length,
        flagged: flaggedBatches.filter((b) => b.status === 'flagged' || b.status === 'escalated').length,
      },
      verdictSplit,
      topManufacturers: [...mfgMap.entries()]
        .map(([manufacturer, report_count]) => ({ manufacturer, report_count }))
        .sort((a, b) => b.report_count - a.report_count)
        .slice(0, 8),
      topBatches: [...batchMap.values()].sort((a, b) => b.report_count - a.report_count).slice(0, 10),
      reportsByDistrict: [...distMap.entries()]
        .map(([district, count]) => ({ district, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      reportsOverTime: [...monthMap.entries()]
        .map(([month, count]) => ({ month, count }))
        .sort((a, b) => a.month.localeCompare(b.month)),
      flaggedBatches,
    };
  }
}

export async function updateBatchStatus(batchNo, status) {
  const token = getPref('inspectorToken', '');
  try {
    return await request(`/api/inspector/batches/${encodeURIComponent(batchNo)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
  } catch {
    const db = getOfflineDb();
    const b = db.batches.find((x) => x.batch_no.toUpperCase() === batchNo.toUpperCase());
    if (b) {
      b.status = status;
      saveOfflineDb(db);
    }
    return { batchNo, status, offline: true };
  }
}

export async function downloadInspectorCsv(fallbackRows = []) {
  const token = getPref('inspectorToken', '');
  try {
    const res = await fetch(`${API_BASE}/api/inspector/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('export failed');
    const blob = await res.blob();
    triggerDownload(blob, 'medicheck-flagged-batches.csv');
  } catch {
    const headers = ['batch_no', 'medicine_name', 'manufacturer', 'status', 'report_count'];
    const lines = [
      headers.join(','),
      ...fallbackRows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')),
    ];
    triggerDownload(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), 'medicheck-flagged-batches.csv');
  }
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
