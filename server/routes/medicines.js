import { Router } from 'express';
import Fuse from 'fuse.js';
import { db } from '../db.js';

const router = Router();

router.get('/search', (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 80);
    const all = db
      .prepare('SELECT id, name, composition, strength, manufacturer, licence_no, batch_regex, gtin, mrp_min, mrp_max, shelf_life_months, ref_color_hist, ref_phash FROM medicines ORDER BY name ASC')
      .all();

    if (!q) {
      return res.json({ count: all.length, items: all });
    }

    const fuse = new Fuse(all, {
      keys: [
        { name: 'name', weight: 0.55 },
        { name: 'composition', weight: 0.3 },
        { name: 'manufacturer', weight: 0.15 },
      ],
      threshold: 0.42,
      includeScore: true,
    });

    const matches = fuse.search(q).slice(0, 20).map((m) => ({
      ...m.item,
      matchScore: Math.round((1 - (m.score ?? 1)) * 100),
    }));

    res.json({ count: matches.length, items: matches });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid medicine ID.' });
    }
    const med = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id);
    if (!med) return res.status(404).json({ error: 'Medicine not found.' });
    const batches = db.prepare('SELECT batch_no, mfg_date, exp_date, mrp, status, report_count FROM batches WHERE medicine_id = ?').all(id);
    res.json({ ...med, batches });
  } catch (err) {
    next(err);
  }
});

export default router;
