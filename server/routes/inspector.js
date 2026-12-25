import { Router } from 'express';
import { db } from '../db.js';
import {
  createInspectorToken,
  requireInspector,
  revokeInspectorToken,
  verifyInspectorPassword,
} from '../middleware/auth.js';

const router = Router();

router.post('/login', (req, res) => {
  const { password } = req.body || {};
  if (!verifyInspectorPassword(password)) {
    return res.status(401).json({ error: 'Invalid inspector password.' });
  }
  const token = createInspectorToken();
  res.json({ token, expiresInHours: 8 });
});

router.post('/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    revokeInspectorToken(authHeader.slice(7).trim());
  }
  res.json({ ok: true });
});

router.get('/overview', requireInspector, (_req, res, next) => {
  try {
    const totalScans = db.prepare('SELECT COUNT(*) AS c FROM scans').get().c;
    const totalReports = db.prepare('SELECT COUNT(*) AS c FROM reports').get().c;
    const totalRecalls = db.prepare('SELECT COUNT(*) AS c FROM recalls').get().c;

    const verdictRows = db
      .prepare('SELECT verdict, COUNT(*) AS count FROM scans GROUP BY verdict')
      .all();
    const verdictSplit = { GREEN: 0, YELLOW: 0, RED: 0 };
    for (const row of verdictRows) verdictSplit[row.verdict] = row.count;

    const topManufacturers = db
      .prepare(`
        SELECT COALESCE(NULLIF(manufacturer, ''), 'Unknown') AS manufacturer, COUNT(*) AS report_count
        FROM reports
        GROUP BY manufacturer
        ORDER BY report_count DESC
        LIMIT 8
      `)
      .all();

    const topBatches = db
      .prepare(`
        SELECT batch_no, medicine_name, manufacturer, COUNT(*) AS report_count, MAX(created_at) AS latest_at
        FROM reports
        GROUP BY batch_no
        ORDER BY report_count DESC
        LIMIT 10
      `)
      .all();

    const reportsByDistrict = db
      .prepare(`
        SELECT COALESCE(NULLIF(district, ''), 'Unspecified') AS district, COUNT(*) AS count
        FROM reports
        GROUP BY district
        ORDER BY count DESC
        LIMIT 10
      `)
      .all();

    const reportsOverTime = db
      .prepare(`
        SELECT substr(created_at, 1, 7) AS month, COUNT(*) AS count
        FROM reports
        GROUP BY month
        ORDER BY month ASC
      `)
      .all();

    const flaggedBatches = db
      .prepare(`
        SELECT b.id, b.batch_no, b.mfg_date, b.exp_date, b.mrp, b.status, b.report_count, b.updated_at,
               m.name AS medicine_name, m.manufacturer,
               CASE WHEN rc.id IS NOT NULL THEN 1 ELSE 0 END AS is_recalled
        FROM batches b
        JOIN medicines m ON m.id = b.medicine_id
        LEFT JOIN recalls rc ON UPPER(rc.batch_no) = UPPER(b.batch_no)
        WHERE b.status IN ('flagged', 'escalated', 'verified') OR b.report_count >= 2 OR rc.id IS NOT NULL
        ORDER BY is_recalled DESC, b.report_count DESC, b.batch_no ASC
        LIMIT 50
      `)
      .all();

    res.json({
      totals: {
        scans: totalScans,
        reports: totalReports,
        recalls: totalRecalls,
        flagged: flaggedBatches.filter((b) => b.status === 'flagged' || b.status === 'escalated').length,
      },
      verdictSplit,
      topManufacturers,
      topBatches,
      reportsByDistrict,
      reportsOverTime,
      flaggedBatches,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/batches/:batchNo', requireInspector, (req, res, next) => {
  try {
    const batchNo = String(req.params.batchNo || '').toUpperCase().trim();
    const { status } = req.body || {};
    if (!['active', 'flagged', 'verified', 'escalated'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Use active, flagged, verified, or escalated.' });
    }
    const result = db
      .prepare("UPDATE batches SET status = ?, updated_at = datetime('now') WHERE UPPER(batch_no) = ?")
      .run(status, batchNo);
    if (result.changes === 0) {
      return res.status(404).json({ error: `Batch ${batchNo} not found.` });
    }
    res.json({ batchNo, status });
  } catch (err) {
    next(err);
  }
});

function csvEscape(val) {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

router.get('/export', requireInspector, (_req, res, next) => {
  try {
    const rows = db
      .prepare(`
        SELECT b.batch_no, m.name AS medicine_name, m.manufacturer, b.mfg_date, b.exp_date, b.mrp, b.status, b.report_count, b.updated_at
        FROM batches b
        JOIN medicines m ON m.id = b.medicine_id
        WHERE b.status IN ('flagged', 'escalated', 'verified') OR b.report_count >= 1
        ORDER BY b.report_count DESC, b.status ASC
      `)
      .all();

    const headers = ['batch_no', 'medicine_name', 'manufacturer', 'mfg_date', 'exp_date', 'mrp', 'status', 'report_count', 'updated_at'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => csvEscape(r[h])).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="medicheck-flagged-batches.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
});

export default router;
