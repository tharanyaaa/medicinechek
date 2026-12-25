import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

router.get('/', (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    let rows = db.prepare('SELECT * FROM recalls ORDER BY issued_date DESC').all();
    if (q) {
      rows = rows.filter(
        (r) =>
          String(r.medicine_name).toLowerCase().includes(q) ||
          String(r.batch_no).toLowerCase().includes(q) ||
          String(r.reason).toLowerCase().includes(q)
      );
    }
    res.json({ count: rows.length, items: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
