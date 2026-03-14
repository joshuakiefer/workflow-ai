// ============================================================
// database.test.ts — SQLite operations
// Tests the SQL logic inline (no Electron import required).
// Uses better-sqlite3 in-memory mode.
// ============================================================

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import type {
  AppCategory,
  ChatMessage,
  SessionData,
  Suggestion,
  UserSettings,
} from '../src/shared/types';
import { DEFAULT_SETTINGS } from '../src/shared/types';

// ---- Schema (copied from database.ts) ------------------------

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS sessions (
  id              TEXT PRIMARY KEY,
  start_time      TEXT NOT NULL,
  end_time        TEXT,
  app_time_map    TEXT NOT NULL DEFAULT '{}',
  suggestions_gen INTEGER NOT NULL DEFAULT 0,
  suggestions_acc INTEGER NOT NULL DEFAULT 0,
  api_call_count  INTEGER NOT NULL DEFAULT 0,
  estimated_cost  REAL    NOT NULL DEFAULT 0
);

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

CREATE TABLE IF NOT EXISTS chat_messages (
  id                TEXT PRIMARY KEY,
  role              TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content           TEXT NOT NULL,
  timestamp         TEXT NOT NULL,
  had_screen_context INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS app_usage (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  app_category  TEXT NOT NULL,
  duration_sec  INTEGER NOT NULL,
  recorded_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_suggestions_created ON suggestions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_timestamp      ON chat_messages (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_app_usage_category  ON app_usage (app_category);
`;

// ---- Helpers mirroring database.ts ----------------------------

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

function rowToSession(row: Record<string, unknown>): SessionData {
  return {
    id: row['id'] as string,
    startTime: row['start_time'] as string,
    endTime: (row['end_time'] as string | null) ?? undefined,
    appTimeMap: JSON.parse(row['app_time_map'] as string) as Record<string, number>,
    suggestionsGenerated: row['suggestions_gen'] as number,
    suggestionsAccepted: row['suggestions_acc'] as number,
    apiCallCount: row['api_call_count'] as number,
    estimatedCost: row['estimated_cost'] as number,
  };
}

class TestDb {
  private db: Database.Database;

  constructor() {
    this.db = new Database(':memory:');
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(SCHEMA_SQL);
    this.seedDefaultSettings();
  }

  private seedDefaultSettings(): void {
    const insert = this.db.prepare(
      'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
    );
    const run = this.db.transaction(() => {
      for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
        insert.run(key, JSON.stringify(value));
      }
    });
    run();
  }

  // ---- Suggestions ------------------------------------------

  saveSuggestion(suggestion: Suggestion): void {
    this.db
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

  updateSuggestionFeedback(id: string, feedback: 'helpful' | 'not-helpful'): void {
    this.db
      .prepare('UPDATE suggestions SET feedback = ? WHERE id = ?')
      .run(feedback, id);
  }

  dismissSuggestion(id: string): void {
    this.db
      .prepare('UPDATE suggestions SET dismissed = 1 WHERE id = ?')
      .run(id);
  }

  getRecentSuggestions(limit = 20): Suggestion[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM suggestions
         WHERE dismissed = 0
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(limit) as Record<string, unknown>[];
    return rows.map(rowToSuggestion);
  }

  // ---- Chat messages ----------------------------------------

  saveChatMessage(message: ChatMessage): void {
    this.db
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

  getChatHistory(limit = 50): ChatMessage[] {
    const rows = this.db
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

  // ---- Sessions ---------------------------------------------

  saveSessionData(session: SessionData): void {
    this.db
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

  getCurrentSession(): SessionData {
    const row = this.db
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

    const newSession: SessionData = {
      id: uuidv4(),
      startTime: new Date().toISOString(),
      appTimeMap: {},
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      apiCallCount: 0,
      estimatedCost: 0,
    };
    this.saveSessionData(newSession);
    return newSession;
  }

  // ---- Settings ---------------------------------------------

  getSettings(): UserSettings {
    const rows = this.db
      .prepare('SELECT key, value FROM settings')
      .all() as { key: string; value: string }[];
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

  updateSettings(partial: Partial<UserSettings>): void {
    const upsert = this.db.prepare(
      'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
    );
    const run = this.db.transaction(() => {
      for (const [key, value] of Object.entries(partial)) {
        upsert.run(key, JSON.stringify(value));
      }
    });
    run();
  }

  // ---- Purge ------------------------------------------------

  purgeOldData(retentionDays: number): void {
    if (retentionDays <= 0) return;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - retentionDays);
    const cutoffISO = cutoff.toISOString();

    const purge = this.db.transaction(() => {
      this.db.prepare('DELETE FROM suggestions WHERE created_at < ?').run(cutoffISO);
      this.db.prepare('DELETE FROM chat_messages WHERE timestamp < ?').run(cutoffISO);
      this.db.prepare('DELETE FROM app_usage WHERE recorded_at < ?').run(cutoffISO);
      this.db
        .prepare('DELETE FROM sessions WHERE end_time IS NOT NULL AND end_time < ?')
        .run(cutoffISO);
    });
    purge();
  }

  close(): void {
    this.db.close();
  }
}

// ---- Fixtures ------------------------------------------------

function makeSuggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: uuidv4(),
    type: 'tip',
    title: 'Use XLOOKUP instead of VLOOKUP',
    description: 'XLOOKUP is more flexible and handles errors natively.',
    confidence: 0.85,
    appCategory: 'excel',
    createdAt: new Date().toISOString(),
    feedback: null,
    dismissed: false,
    ...overrides,
  };
}

function makeChatMessage(
  role: 'user' | 'assistant',
  content: string,
  timestamp: string,
): ChatMessage {
  return {
    id: uuidv4(),
    role,
    content,
    timestamp,
    hadScreenContext: false,
  };
}

// ---- Tests ---------------------------------------------------

describe('Suggestions CRUD', () => {
  let db: TestDb;
  beforeEach(() => { db = new TestDb(); });
  afterEach(() => { db.close(); });

  it('saves and retrieves a suggestion', () => {
    const s = makeSuggestion();
    db.saveSuggestion(s);

    const results = db.getRecentSuggestions();
    expect(results).toHaveLength(1);
    expect(results[0]!.id).toBe(s.id);
    expect(results[0]!.title).toBe(s.title);
    expect(results[0]!.confidence).toBe(s.confidence);
  });

  it('maps copyContent to and from copy_content column', () => {
    const s = makeSuggestion({ copyContent: '=XLOOKUP(A2,B:B,C:C)' });
    db.saveSuggestion(s);

    const result = db.getRecentSuggestions()[0]!;
    expect(result.copyContent).toBe('=XLOOKUP(A2,B:B,C:C)');
  });

  it('stores null copyContent when not provided', () => {
    const s = makeSuggestion();
    delete (s as Partial<Suggestion>).copyContent;
    db.saveSuggestion(s);

    const result = db.getRecentSuggestions()[0]!;
    expect(result.copyContent).toBeUndefined();
  });

  it('updates feedback to helpful', () => {
    const s = makeSuggestion();
    db.saveSuggestion(s);
    db.updateSuggestionFeedback(s.id, 'helpful');

    // Feedback should be persisted — re-read via full-table query
    const results = db.getRecentSuggestions();
    expect(results[0]!.feedback).toBe('helpful');
  });

  it('updates feedback to not-helpful', () => {
    const s = makeSuggestion();
    db.saveSuggestion(s);
    db.updateSuggestionFeedback(s.id, 'not-helpful');

    const results = db.getRecentSuggestions();
    expect(results[0]!.feedback).toBe('not-helpful');
  });

  it('dismisses a suggestion so it no longer appears in getRecentSuggestions', () => {
    const s = makeSuggestion();
    db.saveSuggestion(s);
    db.dismissSuggestion(s.id);

    const results = db.getRecentSuggestions();
    expect(results).toHaveLength(0);
  });

  it('returns suggestions in descending created_at order', () => {
    const s1 = makeSuggestion({ createdAt: '2025-01-01T10:00:00.000Z' });
    const s2 = makeSuggestion({ createdAt: '2025-01-02T10:00:00.000Z' });
    const s3 = makeSuggestion({ createdAt: '2025-01-03T10:00:00.000Z' });
    db.saveSuggestion(s1);
    db.saveSuggestion(s2);
    db.saveSuggestion(s3);

    const results = db.getRecentSuggestions();
    expect(results[0]!.createdAt).toBe(s3.createdAt);
    expect(results[1]!.createdAt).toBe(s2.createdAt);
    expect(results[2]!.createdAt).toBe(s1.createdAt);
  });

  it('respects the limit parameter', () => {
    for (let i = 0; i < 10; i++) {
      db.saveSuggestion(makeSuggestion());
    }
    const results = db.getRecentSuggestions(3);
    expect(results).toHaveLength(3);
  });

  it('replaces an existing suggestion on INSERT OR REPLACE', () => {
    const s = makeSuggestion({ title: 'Original title' });
    db.saveSuggestion(s);
    db.saveSuggestion({ ...s, title: 'Updated title' });

    const results = db.getRecentSuggestions();
    expect(results).toHaveLength(1);
    expect(results[0]!.title).toBe('Updated title');
  });
});

describe('Chat messages', () => {
  let db: TestDb;
  beforeEach(() => { db = new TestDb(); });
  afterEach(() => { db.close(); });

  it('saves and retrieves user and assistant messages', () => {
    const userMsg = makeChatMessage('user', 'Hello!', '2025-01-01T10:00:00.000Z');
    const assistantMsg = makeChatMessage('assistant', 'Hi there!', '2025-01-01T10:00:01.000Z');
    db.saveChatMessage(userMsg);
    db.saveChatMessage(assistantMsg);

    const history = db.getChatHistory();
    expect(history).toHaveLength(2);
    expect(history[0]!.role).toBe('user');
    expect(history[1]!.role).toBe('assistant');
  });

  it('returns messages in chronological (ASC timestamp) order', () => {
    const m1 = makeChatMessage('user', 'First', '2025-01-01T09:00:00.000Z');
    const m2 = makeChatMessage('assistant', 'Second', '2025-01-01T10:00:00.000Z');
    const m3 = makeChatMessage('user', 'Third', '2025-01-01T11:00:00.000Z');
    // Insert out of order
    db.saveChatMessage(m3);
    db.saveChatMessage(m1);
    db.saveChatMessage(m2);

    const history = db.getChatHistory();
    expect(history[0]!.content).toBe('First');
    expect(history[1]!.content).toBe('Second');
    expect(history[2]!.content).toBe('Third');
  });

  it('respects the limit parameter', () => {
    for (let i = 0; i < 10; i++) {
      db.saveChatMessage(
        makeChatMessage('user', `Message ${i}`, `2025-01-01T10:0${i}:00.000Z`),
      );
    }
    const history = db.getChatHistory(5);
    expect(history).toHaveLength(5);
  });

  it('persists hadScreenContext flag correctly', () => {
    const msg: ChatMessage = {
      id: uuidv4(),
      role: 'assistant',
      content: 'Based on your screen…',
      timestamp: new Date().toISOString(),
      hadScreenContext: true,
    };
    db.saveChatMessage(msg);

    const history = db.getChatHistory();
    expect(history[0]!.hadScreenContext).toBe(true);
  });
});

describe('Sessions', () => {
  let db: TestDb;
  beforeEach(() => { db = new TestDb(); });
  afterEach(() => { db.close(); });

  it('creates a new session when none exists', () => {
    const session = db.getCurrentSession();
    expect(session.id).toBeTruthy();
    expect(session.endTime).toBeUndefined();
    expect(session.suggestionsGenerated).toBe(0);
  });

  it('returns the existing open session on subsequent calls', () => {
    const first = db.getCurrentSession();
    const second = db.getCurrentSession();
    expect(first.id).toBe(second.id);
  });

  it('persists and retrieves session stats after an update', () => {
    const session = db.getCurrentSession();
    const updated: SessionData = {
      ...session,
      suggestionsGenerated: 5,
      suggestionsAccepted: 3,
      apiCallCount: 10,
      estimatedCost: 0.05,
      appTimeMap: { excel: 300, quickbooks: 120 },
    };
    db.saveSessionData(updated);

    const retrieved = db.getCurrentSession();
    expect(retrieved.suggestionsGenerated).toBe(5);
    expect(retrieved.suggestionsAccepted).toBe(3);
    expect(retrieved.apiCallCount).toBe(10);
    expect(retrieved.estimatedCost).toBeCloseTo(0.05);
    expect(retrieved.appTimeMap['excel']).toBe(300);
    expect(retrieved.appTimeMap['quickbooks']).toBe(120);
  });

  it('getCurrentSession returns the most recent open session when multiple exist', () => {
    // Create two sessions, close the first
    const s1: SessionData = {
      id: uuidv4(),
      startTime: '2025-01-01T08:00:00.000Z',
      endTime: '2025-01-01T09:00:00.000Z',
      appTimeMap: {},
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      apiCallCount: 0,
      estimatedCost: 0,
    };
    const s2: SessionData = {
      id: uuidv4(),
      startTime: '2025-01-02T08:00:00.000Z',
      appTimeMap: {},
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      apiCallCount: 0,
      estimatedCost: 0,
    };
    db.saveSessionData(s1);
    db.saveSessionData(s2);

    const current = db.getCurrentSession();
    expect(current.id).toBe(s2.id);
  });

  it('creates a new session if all sessions have an end_time', () => {
    const closed: SessionData = {
      id: uuidv4(),
      startTime: '2025-01-01T08:00:00.000Z',
      endTime: '2025-01-01T09:00:00.000Z',
      appTimeMap: {},
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      apiCallCount: 0,
      estimatedCost: 0,
    };
    db.saveSessionData(closed);

    const current = db.getCurrentSession();
    expect(current.id).not.toBe(closed.id);
    expect(current.endTime).toBeUndefined();
  });
});

describe('Settings', () => {
  let db: TestDb;
  beforeEach(() => { db = new TestDb(); });
  afterEach(() => { db.close(); });

  it('returns default settings after initialisation', () => {
    const settings = db.getSettings();
    expect(settings.captureIntervalMs).toBe(DEFAULT_SETTINGS.captureIntervalMs);
    expect(settings.overlayPosition).toBe(DEFAULT_SETTINGS.overlayPosition);
    expect(settings.dataRetentionDays).toBe(DEFAULT_SETTINGS.dataRetentionDays);
  });

  it('updates a single setting without affecting others', () => {
    db.updateSettings({ captureIntervalMs: 30000 });
    const settings = db.getSettings();
    expect(settings.captureIntervalMs).toBe(30000);
    // Other settings should remain at defaults
    expect(settings.overlayPosition).toBe(DEFAULT_SETTINGS.overlayPosition);
    expect(settings.dataRetentionDays).toBe(DEFAULT_SETTINGS.dataRetentionDays);
  });

  it('updates multiple settings in a single call', () => {
    db.updateSettings({
      captureIntervalMs: 5000,
      overlayPosition: 'bottom-left',
      maxMonthlyBudget: 100,
    });
    const settings = db.getSettings();
    expect(settings.captureIntervalMs).toBe(5000);
    expect(settings.overlayPosition).toBe('bottom-left');
    expect(settings.maxMonthlyBudget).toBe(100);
  });

  it('merges nested workingHours correctly', () => {
    const newHours = {
      enabled: true,
      startHour: 8,
      endHour: 18,
      daysOfWeek: [1, 2, 3, 4, 5],
    };
    db.updateSettings({ workingHours: newHours });
    const settings = db.getSettings();
    expect(settings.workingHours.enabled).toBe(true);
    expect(settings.workingHours.startHour).toBe(8);
    expect(settings.workingHours.endHour).toBe(18);
  });

  it('serialises and deserialises arrays correctly', () => {
    const excludedApps = ['MyApp', 'SomeOtherApp'];
    db.updateSettings({ excludedApps });
    const settings = db.getSettings();
    expect(settings.excludedApps).toEqual(excludedApps);
  });
});

describe('Data purge', () => {
  let db: TestDb;
  beforeEach(() => { db = new TestDb(); });
  afterEach(() => { db.close(); });

  it('removes suggestions older than retentionDays', () => {
    const oldDate = new Date();
    oldDate.setDate(oldDate.getDate() - 40); // 40 days ago
    const recentDate = new Date(); // today

    const oldSuggestion = makeSuggestion({ createdAt: oldDate.toISOString() });
    const newSuggestion = makeSuggestion({ createdAt: recentDate.toISOString() });
    db.saveSuggestion(oldSuggestion);
    db.saveSuggestion(newSuggestion);

    db.purgeOldData(30);

    const results = db.getRecentSuggestions(100);
    expect(results).toHaveLength(1);
    expect(results[0]!.id).toBe(newSuggestion.id);
  });

  it('does not purge anything when retentionDays is 0', () => {
    const oldDate = new Date();
    oldDate.setFullYear(2000); // Very old

    const s = makeSuggestion({ createdAt: oldDate.toISOString() });
    db.saveSuggestion(s);

    db.purgeOldData(0); // 0 = keep forever

    const results = db.getRecentSuggestions(100);
    expect(results).toHaveLength(1);
  });

  it('keeps recent chat messages and removes old ones', () => {
    const oldDate = new Date();
    oldDate.setDate(oldDate.getDate() - 40);

    const oldMsg = makeChatMessage('user', 'Old message', oldDate.toISOString());
    const newMsg = makeChatMessage('user', 'New message', new Date().toISOString());
    db.saveChatMessage(oldMsg);
    db.saveChatMessage(newMsg);

    db.purgeOldData(30);

    const history = db.getChatHistory(100);
    expect(history).toHaveLength(1);
    expect(history[0]!.content).toBe('New message');
  });

  it('only purges closed sessions older than cutoff, not open sessions', () => {
    const oldDate = new Date();
    oldDate.setDate(oldDate.getDate() - 40);

    const closedOld: SessionData = {
      id: uuidv4(),
      startTime: oldDate.toISOString(),
      endTime: oldDate.toISOString(),
      appTimeMap: {},
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      apiCallCount: 0,
      estimatedCost: 0,
    };
    const openSession: SessionData = {
      id: uuidv4(),
      startTime: oldDate.toISOString(), // old start but no end_time
      appTimeMap: {},
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      apiCallCount: 0,
      estimatedCost: 0,
    };
    db.saveSessionData(closedOld);
    db.saveSessionData(openSession);

    db.purgeOldData(30);

    // The open session should survive; getCurrentSession should return it
    const current = db.getCurrentSession();
    expect(current.id).toBe(openSession.id);
  });
});
