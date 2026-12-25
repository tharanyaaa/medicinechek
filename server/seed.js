import 'dotenv/config';
import { db, initSchema } from './db.js';
import { buildSeedData } from '../shared/seedData.js';

export function seedDatabase({ force = false } = {}) {
  initSchema();
  const medCount = db.prepare('SELECT COUNT(*) AS c FROM medicines').get().c;
  if (medCount > 0 && !force) {
    console.log(`[seed] Database already seeded with ${medCount} demo medicines. Pass --force to re-seed.`);
    return { skipped: true, medCount };
  }

  const data = buildSeedData();

  const run = db.transaction(() => {
    db.exec('DELETE FROM reports; DELETE FROM recalls; DELETE FROM batches; DELETE FROM medicines; DELETE FROM scans;');

    const insMed = db.prepare(`
      INSERT INTO medicines (id, name, composition, strength, manufacturer, licence_no, batch_regex, gtin, mrp_min, mrp_max, shelf_life_months, ref_color_hist, ref_phash, is_demo_sample)
      VALUES (@id, @name, @composition, @strength, @manufacturer, @licence_no, @batch_regex, @gtin, @mrp_min, @mrp_max, @shelf_life_months, @ref_color_hist, @ref_phash, @is_demo_sample)
    `);
    for (const m of data.medicines) insMed.run(m);

    const insBatch = db.prepare(`
      INSERT INTO batches (id, medicine_id, batch_no, mfg_date, exp_date, mrp, status, report_count)
      VALUES (@id, @medicine_id, @batch_no, @mfg_date, @exp_date, @mrp, @status, @report_count)
    `);
    for (const b of data.batches) insBatch.run(b);

    const insRecall = db.prepare(`
      INSERT INTO recalls (id, medicine_id, medicine_name, batch_no, reason, severity, issued_date, authority)
      VALUES (@id, @medicine_id, @medicine_name, @batch_no, @reason, @severity, @issued_date, @authority)
    `);
    for (const rc of data.recalls) insRecall.run(rc);

    const insReport = db.prepare(`
      INSERT INTO reports (id, device_id, medicine_id, medicine_name, batch_no, manufacturer, area, city, district, pincode, lat, lng, thumbnail, note, created_at)
      VALUES (@id, @device_id, @medicine_id, @medicine_name, @batch_no, @manufacturer, @area, @city, @district, @pincode, @lat, @lng, @thumbnail, @note, @created_at)
    `);
    for (const r of data.reports) insReport.run(r);

    const insScan = db.prepare(`
      INSERT INTO scans (id, device_id, medicine_name, batch_no, trust_score, verdict, ocr_confidence, reasons_json, breakdown_json, created_at)
      VALUES (@id, @device_id, @medicine_name, @batch_no, @trust_score, @verdict, @ocr_confidence, @reasons_json, @breakdown_json, @created_at)
    `);
    for (const s of data.scans) insScan.run(s);
  });

  run();
  console.log(
    `[seed] Seeded ${data.medicines.length} fake demo medicines, ${data.batches.length} batches, ${data.recalls.length} recalls, ${data.reports.length} reports, ${data.scans.length} scans.`
  );
  return {
    medicines: data.medicines.length,
    batches: data.batches.length,
    recalls: data.recalls.length,
    reports: data.reports.length,
    scans: data.scans.length,
  };
}

// Run when executed directly via `npm run seed`
const isDirect = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirect) {
  const force = process.argv.includes('--force');
  seedDatabase({ force });
}
