import { Router } from 'express';
import { db } from '../db.js';
import { verifyMedicine } from '../../shared/verify.js';

const router = Router();

router.post('/', (req, res, next) => {
  try {
    const body = req.body || {};
    if (typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Request body must be a JSON object.' });
    }

    const deviceId = String(body.deviceId || 'anon-web').slice(0, 64);
    const input = body.fields || body;

    // Ensure anonymous device record exists (no personal data)
    db.prepare('INSERT OR IGNORE INTO users (device_id, preferred_lang) VALUES (?, ?)').run(
      deviceId,
      String(body.lang || 'en').slice(0, 5)
    );

    const medicines = db.prepare('SELECT * FROM medicines').all();
    const batches = db.prepare('SELECT * FROM batches').all();
    const recalls = db.prepare('SELECT * FROM recalls').all();
    const reports = db
      .prepare("SELECT batch_no, manufacturer, created_at FROM reports WHERE created_at >= datetime('now', '-90 days')")
      .all();

    const result = verifyMedicine(input, { medicines, batches, recalls, reports });

    // Record anonymous scan event unless explicitly marked as dryRun
    if (!body.dryRun) {
      db.prepare(`
        INSERT INTO scans (device_id, medicine_name, batch_no, trust_score, verdict, ocr_confidence, reasons_json, breakdown_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        deviceId,
        String(input.name || result.matchedMedicine?.name || 'Unknown').slice(0, 120),
        String(input.batchNo || input.batch_no || '').toUpperCase().slice(0, 40),
        result.trustScore,
        result.verdict,
        result.ocrConfidence,
        JSON.stringify(result.reasons.slice(0, 10)),
        JSON.stringify(result.breakdown)
      );
    }

    res.json({
      source: 'server',
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
