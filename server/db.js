import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const defaultDbPath = path.resolve(process.cwd(), process.env.DB_PATH || 'data/medicheck.db');
const dir = path.dirname(defaultDbPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

function createSqliteAdapter(filePath) {
  try {
    const BetterSqlite3 = require('better-sqlite3');
    const instance = new BetterSqlite3(filePath);
    instance.pragma('journal_mode = WAL');
    instance.pragma('foreign_keys = ON');
    return { db: instance, driver: 'better-sqlite3' };
  } catch {
    // Seamless fallback to built-in node:sqlite (Node 22.5+/24+) when native addon isn't built
    const { DatabaseSync } = require('node:sqlite');
    const raw = new DatabaseSync(filePath);
    raw.exec('PRAGMA journal_mode = WAL;');
    raw.exec('PRAGMA foreign_keys = ON;');

    const adapter = {
      exec: (sql) => raw.exec(sql),
      pragma: (str) => raw.exec(`PRAGMA ${str};`),
      prepare: (sql) => {
        const stmt = raw.prepare(sql);
        return {
          run: (...args) => stmt.run(...args),
          get: (...args) => {
            const row = stmt.get(...args);
            return row ? { ...row } : undefined;
          },
          all: (...args) => stmt.all(...args).map((r) => ({ ...r })),
        };
      },
      transaction: (fn) => {
        return (...args) => {
          raw.exec('BEGIN IMMEDIATE');
          try {
            const result = fn(...args);
            raw.exec('COMMIT');
            return result;
          } catch (err) {
            raw.exec('ROLLBACK');
            throw err;
          }
        };
      },
      close: () => raw.close(),
    };
    return { db: adapter, driver: 'node:sqlite' };
  }
}

const opened = createSqliteAdapter(defaultDbPath);
export const db = opened.db;
export const dbDriver = opened.driver;

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      device_id TEXT PRIMARY KEY,
      preferred_lang TEXT DEFAULT 'en',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      composition TEXT NOT NULL,
      strength TEXT NOT NULL,
      manufacturer TEXT NOT NULL,
      licence_no TEXT NOT NULL,
      batch_regex TEXT NOT NULL,
      gtin TEXT,
      mrp_min REAL NOT NULL,
      mrp_max REAL NOT NULL,
      shelf_life_months INTEGER NOT NULL DEFAULT 24,
      ref_color_hist TEXT,
      ref_phash TEXT,
      is_demo_sample INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medicine_id INTEGER NOT NULL,
      batch_no TEXT NOT NULL UNIQUE,
      mfg_date TEXT NOT NULL,
      exp_date TEXT NOT NULL,
      mrp REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'flagged', 'verified', 'escalated')),
      report_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS recalls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medicine_id INTEGER,
      medicine_name TEXT NOT NULL,
      batch_no TEXT NOT NULL UNIQUE,
      reason TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'HIGH',
      issued_date TEXT NOT NULL,
      authority TEXT NOT NULL,
      FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      medicine_id INTEGER,
      medicine_name TEXT NOT NULL,
      batch_no TEXT NOT NULL,
      manufacturer TEXT,
      area TEXT,
      city TEXT,
      district TEXT,
      pincode TEXT,
      lat REAL,
      lng REAL,
      thumbnail TEXT,
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS scans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      medicine_name TEXT,
      batch_no TEXT,
      trust_score INTEGER NOT NULL,
      verdict TEXT NOT NULL CHECK (verdict IN ('GREEN', 'YELLOW', 'RED')),
      ocr_confidence INTEGER,
      reasons_json TEXT,
      breakdown_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_reports_batch ON reports(batch_no);
    CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(created_at);
    CREATE INDEX IF NOT EXISTS idx_scans_created ON scans(created_at);
    CREATE INDEX IF NOT EXISTS idx_batches_status ON batches(status);
  `);
}

initSchema();
