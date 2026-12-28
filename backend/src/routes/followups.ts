import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { DB } from '../db/database.js';
import type { EmailProvider } from '../email/provider.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { buildFollowupsCsv } from '../services/csvExport.js';
import {
  computeInitialSendAt,
  processDueFollowups,
  type FollowupRow,
} from '../services/scheduler.js';

const createFollowupSchema = z.object({
  type: z.enum(['review', 'quote']),
  first_name: z
    .string()
    .trim()
    .min(1, 'Le prénom est requis.')
    .max(80, 'Le prénom est trop long.'),
  email: z.string().trim().email('Adresse e-mail client invalide.').max(160),
  amount: z
    .union([z.number().nonnegative().max(1_000_000), z.null(), z.undefined()])
    .optional(),
  reference_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format de date attendu : AAAA-MM-JJ.')
    .optional(),
});

const statusActionSchema = z.object({
  status: z.enum(['accepted', 'refused', 'stopped']),
});

export function createFollowupsRouter(
  db: DB,
  emailProvider: EmailProvider,
  config: AppConfig
): Router {
  const router = Router();
  router.use(requireAuth(config.jwtSecret));

  router.get('/', (req: AuthenticatedRequest, res) => {
    const accountId = req.auth!.accountId;
    const typeFilter =
      req.query.type === 'review' || req.query.type === 'quote'
        ? req.query.type
        : null;
    const statusFilter =
      typeof req.query.status === 'string' && req.query.status !== 'all'
        ? req.query.status
        : null;
    const search =
      typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const conditions = ['account_id = ?'];
    const params: unknown[] = [accountId];

    if (typeFilter) {
      conditions.push('type = ?');
      params.push(typeFilter);
    }
    if (statusFilter) {
      conditions.push('status = ?');
      params.push(statusFilter);
    }
    if (search) {
      conditions.push('(LOWER(first_name) LIKE ? OR LOWER(email) LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const followups = db
      .prepare(
        `SELECT * FROM followups
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC`
      )
      .all(...params) as FollowupRow[];

    const allRows = db
      .prepare(`SELECT * FROM followups WHERE account_id = ?`)
      .all(accountId) as FollowupRow[];

    const sentLogsCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM email_logs
           WHERE account_id = ? AND status = 'sent'`
        )
        .get(accountId) as { count: number }
    ).count;

    const engagedCount = allRows.filter(
      (r) => r.clicked_at !== null || r.opened_at !== null
    ).length;

    const toFollowUpCount = allRows.filter(
      (r) =>
        (r.status === 'pending' || r.status === 'sent') &&
        r.next_send_at !== null
    ).length;

    res.json({
      followups,
      stats: {
        sent: sentLogsCount,
        engaged: engagedCount,
        to_follow_up: toFollowUpCount,
        total: allRows.length,
      },
    });
  });

  router.post('/', (req: AuthenticatedRequest, res) => {
    const parsed = createFollowupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Données invalides.',
      });
      return;
    }

    const accountId = req.auth!.accountId;
    const account = db
      .prepare(`SELECT review_delay_days, google_review_url FROM accounts WHERE id = ?`)
      .get(accountId) as
      | { review_delay_days: 1 | 2; google_review_url: string }
      | undefined;

    if (!account) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    const data = parsed.data;
    const normalizedEmail = data.email.toLowerCase();

    const isUnsub = db
      .prepare(
        `SELECT 1 FROM unsubscribed_emails WHERE account_id = ? AND email = ?`
      )
      .get(accountId, normalizedEmail);

    if (isUnsub) {
      res.status(409).json({
        error:
          'Cette adresse e-mail s’est désinscrite de vos relances (opt-out actif).',
      });
      return;
    }

    const referenceDate =
      data.reference_date || new Date().toISOString().slice(0, 10);
    const nextSendAt = computeInitialSendAt(
      data.type,
      referenceDate,
      account.review_delay_days
    );
    const amountCents =
      typeof data.amount === 'number' ? Math.round(data.amount * 100) : null;

    const id = crypto.randomUUID();
    const trackingToken = crypto.randomBytes(16).toString('hex');
    const unsubscribeToken = crypto.randomBytes(16).toString('hex');
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO followups (
        id, account_id, type, first_name, email, amount_cents,
        reference_date, status, step, next_send_at,
        tracking_token, unsubscribe_token, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?, ?, ?)`
    ).run(
      id,
      accountId,
      data.type,
      data.first_name,
      normalizedEmail,
      amountCents,
      referenceDate,
      nextSendAt,
      trackingToken,
      unsubscribeToken,
      nowIso,
      nowIso
    );

    const created = db
      .prepare(`SELECT * FROM followups WHERE id = ?`)
      .get(id) as FollowupRow;

    res.status(201).json({ followup: created });
  });

  router.patch('/:id/status', (req: AuthenticatedRequest, res) => {
    const parsed = statusActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Statut non autorisé.' });
      return;
    }

    const accountId = req.auth!.accountId;
    const existing = db
      .prepare(`SELECT * FROM followups WHERE id = ? AND account_id = ?`)
      .get(req.params.id, accountId) as FollowupRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Suivi introuvable.' });
      return;
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE followups
       SET status = ?, next_send_at = NULL, updated_at = ?
       WHERE id = ? AND account_id = ?`
    ).run(parsed.data.status, nowIso, req.params.id, accountId);

    const updated = db
      .prepare(`SELECT * FROM followups WHERE id = ?`)
      .get(req.params.id) as FollowupRow;

    res.json({ followup: updated });
  });

  router.delete('/:id', (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare(`DELETE FROM followups WHERE id = ? AND account_id = ?`)
      .run(req.params.id, req.auth!.accountId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Suivi introuvable.' });
      return;
    }
    res.status(204).send();
  });

  router.get('/export.csv', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT * FROM followups WHERE account_id = ? ORDER BY created_at DESC`
      )
      .all(req.auth!.accountId) as FollowupRow[];

    const csv = buildFollowupsCsv(rows);
    const dateStamp = new Date().toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="relancepro-suivis-${dateStamp}.csv"`
    );
    res.send(csv);
  });

  router.get('/logs', (req: AuthenticatedRequest, res) => {
    const logs = db
      .prepare(
        `SELECT id, followup_id, template_key, recipient_email, subject, provider, status, error_message, sent_at
         FROM email_logs
         WHERE account_id = ?
         ORDER BY sent_at DESC
         LIMIT 50`
      )
      .all(req.auth!.accountId);

    res.json({ logs });
  });

  router.post('/run-worker', async (req: AuthenticatedRequest, res) => {
    const summary = await processDueFollowups(db, emailProvider, config, {
      accountId: req.auth!.accountId,
    });
    res.json({ summary });
  });

  return router;
}
