import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

let db: Database.Database | null = null;

/** Current unix time in seconds — the canonical timestamp unit for all cache tables. */
export function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

/** Singleton SQLite connection; creates the data dir + tables on first open. */
export function getDb(): Database.Database {
  if (db) return db;
  const path = process.env.DATABASE_PATH ?? './data/position-guardian.db';
  mkdirSync(dirname(path), { recursive: true });
  db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS positions_cache (
      wallet TEXT PRIMARY KEY,
      positions_json TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS strategy_cache (
      wallet TEXT NOT NULL,
      event_id TEXT NOT NULL,
      matrix_entry_json TEXT NOT NULL,
      generated_at INTEGER NOT NULL,
      meta_json TEXT,
      PRIMARY KEY (wallet, event_id)
    );
    CREATE TABLE IF NOT EXISTS execution_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wallet TEXT NOT NULL,
      event_id TEXT NOT NULL,
      strategy_rank INTEGER NOT NULL,
      steps_json TEXT NOT NULL,
      tx_hashes_json TEXT NOT NULL,
      status TEXT NOT NULL,
      executed_at INTEGER NOT NULL
    );
  `);
  // Migration for DBs created before meta_json existed (CREATE TABLE IF NOT
  // EXISTS won't add a column to an existing table). Idempotent: ignore the
  // "duplicate column" error on fresh tables that already have it.
  try {
    db.exec('ALTER TABLE strategy_cache ADD COLUMN meta_json TEXT');
  } catch {
    /* column already exists */
  }
  return db;
}
