import { Router } from 'express';
import { db } from '../db.js';
import { INDIAN_CITIES } from '../../shared/seedData.js';

const router = Router();

const PINCODE_LOOKUP = new Map(INDIAN_CITIES.map((c) => [c.pincode.slice(0, 3), c]));

function resolveLocation({ pincode, city, district, lat, lng }) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (Number.isFinite(nLat) && Number.isFinite(nLng) && Math.abs(nLat) <= 90 && Math.abs(nLng) <= 180 && (nLat !== 0 || nLng !== 0)) {
    return {
      lat: nLat,
      lng: nLng,
      city: city || 'India',
      district: district || city || 'Unknown',
    };
  }
  const byCity = city
    ? INDIAN_CITIES.find((c) => c.city.toLowerCase() === String(city).toLowerCase())
    : null;
  if (byCity) {
    return {
      lat: byCity.lat + (Math.random() - 0.5) * 0.04,
      lng: byCity.lng + (Math.random() - 0.5) * 0.04,
      city: byCity.city,
      district: district || byCity.district,
    };
  }
  const pinPrefix = String(pincode || '').slice(0, 3);
  const byPin = PINCODE_LOOKUP.get(pinPrefix);
  if (byPin) {
    return {
      lat: byPin.lat + (Math.random() - 0.5) * 0.04,
      lng: byPin.lng + (Math.random() - 0.5) * 0.04,
      city: city || byPin.city,
      district: district || byPin.district,
    };
  }
  // Fallback centroid (central India) with tiny jitter
  return {
    lat: 21.1458 + (Math.random() - 0.5) * 4,
    lng: 79.0882 + (Math.random() - 0.5) * 4,
    city: city || 'Nagpur',
    district: district || city || 'Unspecified',
  };
}

// GET /api/reports — list reports for Community Map with optional filters
router.get('/', (req, res, next) => {
  try {
    const medicine = String(req.query.medicine || '').trim();
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 90));
    const params = [`-${days} days`];
    let sql = `
      SELECT id, medicine_id, medicine_name, batch_no, manufacturer, area, city, district, pincode, lat, lng, note, created_at
      FROM reports
      WHERE created_at >= datetime('now', ?)
    `;
    if (medicine) {
      sql += ' AND (LOWER(medicine_name) LIKE ? OR LOWER(batch_no) LIKE ?)';
      const like = `%${medicine.toLowerCase()}%`;
      params.push(like, like);
    }
    sql += ' ORDER BY created_at DESC LIMIT 500';
    const items = db.prepare(sql).all(...params);
    res.json({ count: items.length, items });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/stats — aggregated stats for home/map/inspector
router.get('/stats', (_req, res, next) => {
  try {
    const totalReports = db.prepare('SELECT COUNT(*) AS c FROM reports').get().c;
    const reports90d = db
      .prepare("SELECT COUNT(*) AS c FROM reports WHERE created_at >= datetime('now', '-90 days')")
      .get().c;
    const flaggedBatches = db
      .prepare("SELECT COUNT(*) AS c FROM batches WHERE status IN ('flagged', 'escalated')")
      .get().c;
    const totalScans = db.prepare('SELECT COUNT(*) AS c FROM scans').get().c;

    const topBatches = db
      .prepare(`
        SELECT batch_no, medicine_name, manufacturer, COUNT(*) AS report_count, MAX(created_at) AS latest_at
        FROM reports
        GROUP BY batch_no
        ORDER BY report_count DESC
        LIMIT 8
      `)
      .all();

    const byDistrict = db
      .prepare(`
        SELECT COALESCE(NULLIF(district, ''), 'Unspecified') AS district, COUNT(*) AS count
        FROM reports
        GROUP BY district
        ORDER BY count DESC
        LIMIT 12
      `)
      .all();

    res.json({
      totalReports,
      reports90d,
      flaggedBatches,
      totalScans,
      topBatches,
      byDistrict,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/reports — create report & auto-flag batch once reports >= 3
router.post('/', (req, res, next) => {
  try {
    const b = req.body || {};
    const medicineName = String(b.medicineName || b.medicine_name || '').trim().slice(0, 120);
    const batchNo = String(b.batchNo || b.batch_no || '').trim().toUpperCase().slice(0, 40);
    const area = String(b.area || '').trim().slice(0, 100);
    const pincode = String(b.pincode || '').trim().slice(0, 10);
    const note = String(b.note || '').trim().slice(0, 500);
    const deviceId = String(b.deviceId || b.device_id || 'anon-web').slice(0, 64);

    if (!medicineName || !batchNo) {
      return res.status(400).json({ error: 'medicineName and batchNo are required.' });
    }
    if (pincode && !/^\d{6}$/.test(pincode)) {
      return res.status(400).json({ error: 'Pincode must be a valid 6-digit Indian postal code.' });
    }

    // Optional photo thumbnail cap (max ~150KB data URL)
    let thumbnail = null;
    if (typeof b.thumbnail === 'string' && b.thumbnail.startsWith('data:image/') && b.thumbnail.length <= 200000) {
      thumbnail = b.thumbnail;
    }

    const loc = resolveLocation({
      pincode,
      city: b.city,
      district: b.district,
      lat: b.lat,
      lng: b.lng,
    });

    const tx = db.transaction(() => {
      db.prepare('INSERT OR IGNORE INTO users (device_id) VALUES (?)').run(deviceId);

      const med = db
        .prepare('SELECT id, manufacturer FROM medicines WHERE LOWER(name) = LOWER(?)')
        .get(medicineName);

      const manufacturer = String(b.manufacturer || med?.manufacturer || 'Unknown').slice(0, 120);
      const createdAt = new Date().toISOString();

      const info = db
        .prepare(`
          INSERT INTO reports (device_id, medicine_id, medicine_name, batch_no, manufacturer, area, city, district, pincode, lat, lng, thumbnail, note, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          deviceId,
          med?.id || null,
          medicineName,
          batchNo,
          manufacturer,
          area || loc.city,
          loc.city,
          loc.district,
          pincode,
          loc.lat,
          loc.lng,
          thumbnail,
          note,
          createdAt
        );

      const reportCount = db
        .prepare('SELECT COUNT(*) AS c FROM reports WHERE UPPER(batch_no) = UPPER(?)')
        .get(batchNo).c;

      const existingBatch = db
        .prepare('SELECT * FROM batches WHERE UPPER(batch_no) = UPPER(?)')
        .get(batchNo);

      let batchStatus = 'active';
      let autoFlagged = false;
      if (existingBatch) {
        const nextStatus =
          reportCount >= 3 && existingBatch.status === 'active'
            ? 'flagged'
            : existingBatch.status;
        autoFlagged = reportCount >= 3 && existingBatch.status === 'active';
        db.prepare("UPDATE batches SET report_count = ?, status = ?, updated_at = datetime('now') WHERE id = ?").run(
          reportCount,
          nextStatus,
          existingBatch.id
        );
        batchStatus = nextStatus;
      } else if (med?.id) {
        batchStatus = reportCount >= 3 ? 'flagged' : 'active';
        autoFlagged = reportCount >= 3;
        db.prepare(`
          INSERT INTO batches (medicine_id, batch_no, mfg_date, exp_date, mrp, status, report_count)
          VALUES (?, ?, date('now'), date('now', '+2 years'), 0, ?, ?)
        `).run(med.id, batchNo, batchStatus, reportCount);
      }

      return {
        id: Number(info.lastInsertRowid),
        medicine_name: medicineName,
        batch_no: batchNo,
        manufacturer,
        area: area || loc.city,
        city: loc.city,
        district: loc.district,
        pincode,
        lat: loc.lat,
        lng: loc.lng,
        note,
        created_at: createdAt,
        reportCount,
        batchStatus,
        autoFlagged,
      };
    });

    const created = tx();
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

export default router;
