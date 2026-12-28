import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { DEFAULT_TEMPLATES } from './defaultTemplates.js';

export type DB = Database.Database;

export function openDatabase(databasePath: string): DB {
  if (databasePath !== ':memory:') {
    const dir = path.dirname(databasePath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  initSchema(db);
  return db;
}

export function initSchema(db: DB): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      business_name TEXT NOT NULL,
      google_review_url TEXT NOT NULL DEFAULT '',
      email_signature TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'Europe/Paris',
      review_delay_days INTEGER NOT NULL DEFAULT 1 CHECK (review_delay_days IN (1, 2)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      template_key TEXT NOT NULL CHECK (template_key IN ('review_initial', 'review_reminder', 'quote_reminder_1', 'quote_reminder_2')),
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (account_id, template_key),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS followups (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('review', 'quote')),
      first_name TEXT NOT NULL,
      email TEXT NOT NULL,
      amount_cents INTEGER,
      reference_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'accepted', 'refused', 'stopped', 'unsubscribed', 'completed')),
      step INTEGER NOT NULL DEFAULT 0,
      next_send_at TEXT,
      last_sent_at TEXT,
      opened_at TEXT,
      clicked_at TEXT,
      tracking_token TEXT NOT NULL UNIQUE,
      unsubscribe_token TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_followups_account ON followups(account_id);
    CREATE INDEX IF NOT EXISTS idx_followups_due ON followups(status, next_send_at);

    CREATE TABLE IF NOT EXISTS email_logs (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      followup_id TEXT NOT NULL,
      template_key TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      provider TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
      error_message TEXT,
      sent_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
      FOREIGN KEY (followup_id) REFERENCES followups(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_email_logs_account ON email_logs(account_id, sent_at DESC);

    CREATE TABLE IF NOT EXISTS unsubscribed_emails (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      email TEXT NOT NULL,
      unsubscribed_at TEXT NOT NULL,
      UNIQUE (account_id, email),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );
  `);
}

export function seedDefaultTemplates(db: DB, accountId: string, nowIso: string): void {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO templates (id, account_id, template_key, subject, body, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const tpl of DEFAULT_TEMPLATES) {
    stmt.run(
      `${accountId}:${tpl.key}`,
      accountId,
      tpl.key,
      tpl.subject,
      tpl.body,
      nowIso
    );
  }
}
