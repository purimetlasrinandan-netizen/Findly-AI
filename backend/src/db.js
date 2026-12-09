import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isVercel = Boolean(process.env.VERCEL);
const defaultDataDir = isVercel ? path.join(os.tmpdir(), 'findly-data') : path.resolve(__dirname, '../data');
const defaultUploadsDir = isVercel ? path.join(os.tmpdir(), 'findly-uploads') : path.resolve(__dirname, '../uploads');

const dataDir = process.env.FINDLY_DATA_DIR
  ? path.resolve(process.env.FINDLY_DATA_DIR)
  : defaultDataDir;
const uploadsDir = process.env.FINDLY_UPLOADS_DIR
  ? path.resolve(process.env.FINDLY_UPLOADS_DIR)
  : defaultUploadsDir;

try {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
} catch (err) {
  throw new Error(`Storage initialization failed for dataDir="${dataDir}" or uploadsDir="${uploadsDir}": ${err.message}`);
}

const dbPath = process.env.FINDLY_DB_PATH || path.join(dataDir, 'findly.db');
let db;
try {
  db = new DatabaseSync(dbPath);
} catch (err) {
  throw new Error(`SQLite database unavailable at "${dbPath}": ${err.message}`);
}

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('lost', 'found')),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  location_name TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  occurred_at TEXT NOT NULL,
  image_path TEXT,
  image_mime TEXT,
  vision_analysis_json TEXT,
  vision_status TEXT NOT NULL DEFAULT 'pending',
  private_characteristics_json TEXT,
  additional_observations TEXT,
  reporter_name TEXT DEFAULT 'Anonymous',
  reporter_contact TEXT DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  lost_report_id TEXT NOT NULL,
  found_report_id TEXT NOT NULL,
  overall_score REAL NOT NULL,
  confidence TEXT NOT NULL,
  factors_json TEXT NOT NULL,
  supporting_reasons_json TEXT NOT NULL,
  contradicting_evidence_json TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending',
  recovery_status TEXT NOT NULL DEFAULT 'none',
  handover_location TEXT,
  handover_time TEXT,
  handover_notes TEXT,
  owner_confirmed INTEGER NOT NULL DEFAULT 0,
  finder_confirmed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(lost_report_id, found_report_id),
  FOREIGN KEY(lost_report_id) REFERENCES reports(id) ON DELETE CASCADE,
  FOREIGN KEY(found_report_id) REFERENCES reports(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS verification_challenges (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL UNIQUE,
  questions_json TEXT NOT NULL,
  answers_key_json TEXT NOT NULL,
  submitted_answers_json TEXT,
  evaluation_json TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  target_role TEXT NOT NULL DEFAULT 'all',
  report_id TEXT,
  match_id TEXT,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL,
  dedupe_key TEXT UNIQUE,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS investigations (
  id TEXT PRIMARY KEY,
  trigger_report_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  summary TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY(trigger_report_id) REFERENCES reports(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  investigation_id TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  step_order INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  input_summary_json TEXT,
  output_summary_json TEXT,
  error_message TEXT,
  started_at TEXT,
  completed_at TEXT,
  duration_ms INTEGER,
  FOREIGN KEY(investigation_id) REFERENCES investigations(id) ON DELETE CASCADE
);
`);

export { db, uploadsDir, dbPath };
