// ============================================================
// WorkFlow AI — Local SQLite Database
// Uses better-sqlite3 for synchronous, reliable local storage
// of suggestions, chat history, sessions, and settings.
// ============================================================

import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  DEFAULT_SETTINGS,
  type AppCategory,
  type ChatMessage,
  type SessionData,
  type Suggestion,
  type UserSettings,
} from '../shared/types';

// ---- DB singleton --------------------------------------------

let db: Database.Database | null = null;

function getDb(): Database.Database {
  if (!db) {
    throw new Error('[Database] Not initialised — call initDatabase() first');
  }
  return db;
}

// ---- Schema --------------------------------------------------

const SCHEMA_SQL = `
-- ---- Sessions ------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  id              TEXT PRIMARY KEY,
  start_time      TEXT NOT NULL,
  end_time        TEXT,
  app_time_map    TEXT NOT NULL DEFAULT '{}',  -- JSON
  suggestions_gen INTEGER NOT NULL DEFAULT 0,
  suggestions_acc INTEGER NOT NULL DEFAULT 0,
  api_call_count  INTEGER NOT NULL DEFAULT 0,
  estimated_cost  REAL    NOT NULL DEFAULT 0
);

-- ---- Suggestions ---------------------------------------------
CREATE TABLE IF NOT EXISTS suggestions (
  id            TEXT PRIMARY KEY,
  type          TEXT NOT NULL,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL,
  copy_content  TEXT,
  confidence    REAL NOT NULL DEFAULT 0,
  app_category  TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  feedback      TEXT,
  dismissed     INTEGER NOT NULL DEFAULT 0
);

-- ---- Chat Messages -------------------------------------------
CREATE TABLE IF NOT EXISTS chat_messages (
  id                TEXT PRIMARY KEY,
  role              TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content           TEXT NOT NULL,
  timestamp         TEXT NOT NULL,
  had_screen_context INTEGER NOT NULL DEFAULT 0
);

-- ---- App Usage -----------------------------------------------
CREATE TABLE IF NOT EXISTS app_usage (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  app_category  TEXT NOT NULL,
  duration_sec  INTEGER NOT NULL,
  recorded_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---- Settings ------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ---- Indices for performance ---------------------------------
CREATE INDEX IF NOT EXISTS idx_suggestions_created ON suggestions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_timestamp      ON chat_messages (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_app_usage_category  ON app_usage (app_category);
`;

// ---- Initialise ----------------------------------------------

/**
 * Opens (or creates) the SQLite database and runs migrations.
 * Must be called once during app startup before any other call.
 */
export function initDatabase(): void {
  const userDataPath = app.getPath('userData');
  const dbPath = path.join(userDataPath, 'workflow-ai.db');

  console.log(`[Database] Opening DB at: ${dbPath}`);
  db = new Database(dbPath);

  // WAL mode for better concurrent read performance
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Run schema creation / migrations
  db.exec(SCHEMA_SQL);

  // Seed default settings if empty
  const count = (
    db.prepare('SELECT COUNT(*) as c FROM settings').get() as { c: number }
  ).c;
  if (count === 0) {
    seedDefaultSettings(db);
  }

  // Auto-purge based on retention setting
  try {
    const settings = getSettings();
    purgeOldData(settings.dataRetentionDays);
  } catch (err) {
    console.warn('[Database] Auto-purge failed on startup:', err);
  }

  console.log('[Database] Initialised successfully');
}

function seedDefaultSettings(database: Database.Database): void {
  const insert = database.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
  );
  const run = database.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      insert.run(key, JSON.stringify(value));
    }
  });
  run();
}

// ---- Suggestions ---------------------------------------------

export function saveSuggestion(suggestion: Suggestion): void {
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO suggestions
       (id, type, title, description, copy_content, confidence,
        app_category, created_at, feedback, dismissed)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      suggestion.id,
      suggestion.type,
      suggestion.title,
      suggestion.description,
      suggestion.copyContent ?? null,
      suggestion.confidence,
      suggestion.appCategory,
      suggestion.createdAt,
      suggestion.feedback ?? null,
      suggestion.dismissed ? 1 : 0,
    );
}

export function updateSuggestionFeedback(
  id: string,
  feedback: 'helpful' | 'not-helpful',
): void {
  getDb()
    .prepare('UPDATE suggestions SET feedback = ? WHERE id = ?')
    .run(feedback, id);
}

export function dismissSuggestion(id: string): void {
  getDb()
    .prepare('UPDATE suggestions SET dismissed = 1 WHERE id = ?')
    .run(id);
}

export function getRecentSuggestions(limit: number = 20): Suggestion[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM suggestions
       WHERE dismissed = 0
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .all(limit) as Record<string, unknown>[];

  return rows.map(rowToSuggestion);
}

function rowToSuggestion(row: Record<string, unknown>): Suggestion {
  return {
    id: row['id'] as string,
    type: row['type'] as Suggestion['type'],
    title: row['title'] as string,
    description: row['description'] as string,
    copyContent: (row['copy_content'] as string | null) ?? undefined,
    confidence: row['confidence'] as number,
    appCategory: row['app_category'] as AppCategory,
    createdAt: row['created_at'] as string,
    feedback: (row['feedback'] as 'helpful' | 'not-helpful' | null) ?? null,
    dismissed: row['dismissed'] === 1,
  };
}

// ---- Chat Messages -------------------------------------------

export function saveChatMessage(message: ChatMessage): void {
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO chat_messages
       (id, role, content, timestamp, had_screen_context)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(
      message.id,
      message.role,
      message.content,
      message.timestamp,
      message.hadScreenContext ? 1 : 0,
    );
}

export function getChatHistory(limit: number = 50): ChatMessage[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM chat_messages
       ORDER BY timestamp ASC
       LIMIT ?`,
    )
    .all(limit) as Record<string, unknown>[];

  return rows.map((row) => ({
    id: row['id'] as string,
    role: row['role'] as ChatMessage['role'],
    content: row['content'] as string,
    timestamp: row['timestamp'] as string,
    hadScreenContext: row['had_screen_context'] === 1,
  }));
}

// ---- Sessions ------------------------------------------------

/**
 * Upserts the current session row.
 */
export function saveSessionData(session: SessionData): void {
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO sessions
       (id, start_time, end_time, app_time_map, suggestions_gen,
        suggestions_acc, api_call_count, estimated_cost)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      session.id,
      session.startTime,
      session.endTime ?? null,
      JSON.stringify(session.appTimeMap),
      session.suggestionsGenerated,
      session.suggestionsAccepted,
      session.apiCallCount,
      session.estimatedCost,
    );
}

/**
 * Returns the most recent open session, or creates a new one.
 */
export function getCurrentSession(): SessionData {
  const row = getDb()
    .prepare(
      `SELECT * FROM sessions
       WHERE end_time IS NULL
       ORDER BY start_time DESC
       LIMIT 1`,
    )
    .get() as Record<string, unknown> | undefined;

  if (row) {
    return rowToSession(row);
  }

  // Create a fresh session
  const newSession: SessionData = {
    id: uuidv4(),
    startTime: new Date().toISOString(),
    appTimeMap: {},
    suggestionsGenerated: 0,
    suggestionsAccepted: 0,
    apiCallCount: 0,
    estimatedCost: 0,
  };
  saveSessionData(newSession);
  return newSession;
}

function rowToSession(row: Record<string, unknown>): SessionData {
  return {
    id: row['id'] as string,
    startTime: row['start_time'] as string,
    endTime: (row['end_time'] as string | null) ?? undefined,
    appTimeMap: JSON.parse(row['app_time_map'] as string) as Record<
      string,
      number
    >,
    suggestionsGenerated: row['suggestions_gen'] as number,
    suggestionsAccepted: row['suggestions_acc'] as number,
    apiCallCount: row['api_call_count'] as number,
    estimatedCost: row['estimated_cost'] as number,
  };
}

// ---- App Usage -----------------------------------------------

export function trackAppUsage(
  appCategory: AppCategory,
  durationSeconds: number,
): void {
  getDb()
    .prepare(
      `INSERT INTO app_usage (app_category, duration_sec)
       VALUES (?, ?)`,
    )
    .run(appCategory, Math.round(durationSeconds));
}

// ---- Settings ------------------------------------------------

export function getSettings(): UserSettings {
  const rows = getDb()
    .prepare('SELECT key, value FROM settings')
    .all() as { key: string; value: string }[];

  // Start with defaults, then overlay stored values
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    try {
      merged[key] = JSON.parse(value);
    } catch {
      merged[key] = value;
    }
  }

  return merged as unknown as UserSettings;
}

export function updateSettings(partial: Partial<UserSettings>): void {
  const upsert = getDb().prepare(
    'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
  );
  const run = getDb().transaction(() => {
    for (const [key, value] of Object.entries(partial)) {
      upsert.run(key, JSON.stringify(value));
    }
  });
  run();
}

// ---- Data Retention ------------------------------------------

/**
 * Purges data older than `retentionDays` from all tables.
 * Called automatically on startup.
 */
export function purgeOldData(retentionDays: number): void {
  if (retentionDays <= 0) return; // 0 = keep forever

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - retentionDays);
  const cutoffISO = cutoff.toISOString();

  const database = getDb();
  const purge = database.transaction(() => {
    const s = database
      .prepare('DELETE FROM suggestions WHERE created_at < ?')
      .run(cutoffISO);
    const c = database
      .prepare('DELETE FROM chat_messages WHERE timestamp < ?')
      .run(cutoffISO);
    const a = database
      .prepare('DELETE FROM app_usage WHERE recorded_at < ?')
      .run(cutoffISO);
    const sess = database
      .prepare(
        'DELETE FROM sessions WHERE end_time IS NOT NULL AND end_time < ?',
      )
      .run(cutoffISO);
    console.log(
      `[Database] Purged ${s.changes} suggestions, ${c.changes} chat messages, ` +
        `${a.changes} app_usage rows, ${sess.changes} sessions older than ${retentionDays} days`,
    );
  });
  purge();
}

// ---- Close ---------------------------------------------------

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
    console.log('[Database] Closed');
  }
}
