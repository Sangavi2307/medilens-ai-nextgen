import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dataDir = process.env.VERCEL
  ? path.join('/tmp', 'medilens-data')
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'medilens.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    recovery_code_hash TEXT NOT NULL,
    is_guest INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL DEFAULT '',
    age INTEGER,
    gender TEXT NOT NULL DEFAULT '',
    height_cm REAL,
    weight_kg REAL,
    medical_history TEXT NOT NULL DEFAULT '',
    conditions TEXT NOT NULL DEFAULT '',
    medications TEXT NOT NULL DEFAULT '',
    allergies TEXT NOT NULL DEFAULT '',
    preferred_language TEXT NOT NULL DEFAULT 'en',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    lab_name TEXT NOT NULL DEFAULT '',
    report_date TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    raw_text TEXT NOT NULL DEFAULT '',
    ocr_quality TEXT NOT NULL DEFAULT 'high',
    is_readable INTEGER NOT NULL DEFAULT 1,
    readability_message TEXT NOT NULL DEFAULT '',
    summary_en TEXT NOT NULL DEFAULT '',
    summary_ta TEXT NOT NULL DEFAULT '',
    glossary_json TEXT NOT NULL DEFAULT '[]',
    doctor_questions_en_json TEXT NOT NULL DEFAULT '[]',
    doctor_questions_ta_json TEXT NOT NULL DEFAULT '[]',
    alerts_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS test_results (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    test_name TEXT NOT NULL,
    canonical_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General Panel',
    observed_value REAL,
    observed_value_text TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    ref_low REAL,
    ref_high REAL,
    ref_range_text TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    severity TEXT NOT NULL,
    explanation_en TEXT NOT NULL DEFAULT '',
    explanation_ta TEXT NOT NULL DEFAULT '',
    possible_reasons_en TEXT NOT NULL DEFAULT '',
    possible_reasons_ta TEXT NOT NULL DEFAULT '',
    significance_en TEXT NOT NULL DEFAULT '',
    significance_ta TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS recommendations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    report_id TEXT,
    test_name TEXT NOT NULL,
    priority TEXT NOT NULL,
    rationale_en TEXT NOT NULL,
    rationale_ta TEXT NOT NULL,
    discussion_points_en TEXT NOT NULL,
    discussion_points_ta TEXT NOT NULL,
    symptoms_context TEXT NOT NULL DEFAULT '',
    saved INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_reports_user_date ON reports(user_id, report_date DESC);
  CREATE INDEX IF NOT EXISTS idx_tests_user_canonical ON test_results(user_id, canonical_name);
  CREATE INDEX IF NOT EXISTS idx_tests_report ON test_results(report_id);
  CREATE INDEX IF NOT EXISTS idx_recs_user ON recommendations(user_id, created_at DESC);
`);
