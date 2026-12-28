import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { DB } from '../db/database.js';
import type { FollowupRow } from '../services/scheduler.js';

// Transparent 1x1 GIF for email open tracking
const TRACKING_PIXEL_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

const confirmActionSchema = z.object({
  decision: z.enum(['accepted', 'refused', 'acknowledged']),
});

export function createPublicRouter(db: DB, config: AppConfig): Router {
  const router = Router();

  // Open tracking pixel
  router.get('/t/o/:token', (req, res) => {
    const token = req.params.token;
    if (/^[a-f0-9]{16,64}$/i.test(token)) {
      const nowIso = new Date().toISOString();
      db.prepare(
        `UPDATE followups
         SET opened_at = COALESCE(opened_at, ?), updated_at = ?
         WHERE tracking_token = ?`
      ).run(nowIso, nowIso, token);
    }

    res.setHeader('Content-Type', 'image/gif');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.send(TRACKING_PIXEL_GIF);
  });

  // Click tracking redirect (e.g. Google Review URL)
  router.get('/t/c/:token', (req, res) => {
    const token = req.params.token;
    const row = db
      .prepare(
        `SELECT f.id, f.type, f.step, a.google_review_url
         FROM followups f
         JOIN accounts a ON a.id = f.account_id
         WHERE f.tracking_token = ?`
      )
      .get(token) as
      | { id: string; type: string; step: number; google_review_url: string }
      | undefined;

    if (!row) {
      res.status(404).send('Lien de suivi introuvable.');
      return;
    }

    const nowIso = new Date().toISOString();
    // Clicking a review link stops the J+7 reminder immediately
    if (row.type === 'review') {
      db.prepare(
        `UPDATE followups
         SET clicked_at = COALESCE(clicked_at, ?),
             opened_at = COALESCE(opened_at, ?),
             next_send_at = NULL,
             status = CASE WHEN status IN ('pending', 'sent') THEN 'completed' ELSE status END,
             updated_at = ?
         WHERE id = ?`
      ).run(nowIso, nowIso, nowIso, row.id);
    } else {
      db.prepare(
        `UPDATE followups
         SET clicked_at = COALESCE(clicked_at, ?),
             opened_at = COALESCE(opened_at, ?),
             updated_at = ?
         WHERE id = ?`
      ).run(nowIso, nowIso, nowIso, row.id);
    }

    const target = row.google_review_url?.trim();
    if (target && /^https?:\/\//i.test(target)) {
      res.redirect(302, target);
      return;
    }

    res.redirect(302, `${config.appUrl}/p/confirm/${token}`);
  });

  // Public info for unsubscribe / confirm page
  router.get('/api/public/token/:token', (req, res) => {
    const row = db
      .prepare(
        `SELECT f.id, f.type, f.first_name, f.email, f.status, f.amount_cents,
                a.business_name, a.google_review_url
         FROM followups f
         JOIN accounts a ON a.id = f.account_id
         WHERE f.unsubscribe_token = ? OR f.tracking_token = ?`
      )
      .get(req.params.token, req.params.token) as
      | {
          id: string;
          type: 'review' | 'quote';
          first_name: string;
          email: string;
          status: string;
          amount_cents: number | null;
          business_name: string;
          google_review_url: string;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Lien invalide ou expiré.' });
      return;
    }

    res.json({
      type: row.type,
      first_name: row.first_name,
      business_name: row.business_name,
      status: row.status,
      amount_cents: row.amount_cents,
      google_review_url: row.google_review_url,
    });
  });

  // Public opt-out (unsubscribe)
  router.post('/api/public/unsubscribe/:token', (req, res) => {
    const row = db
      .prepare(`SELECT * FROM followups WHERE unsubscribe_token = ?`)
      .get(req.params.token) as FollowupRow | undefined;

    if (!row) {
      res.status(404).json({ error: 'Lien de désinscription introuvable.' });
      return;
    }

    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT OR IGNORE INTO unsubscribed_emails (id, account_id, email, unsubscribed_at)
       VALUES (?, ?, ?, ?)`
    ).run(crypto.randomUUID(), row.account_id, row.email.toLowerCase(), nowIso);

    // Stop all active followups for this email under this account
    db.prepare(
      `UPDATE followups
       SET status = 'unsubscribed', next_send_at = NULL, updated_at = ?
       WHERE account_id = ? AND LOWER(email) = ? AND status IN ('pending', 'sent')`
    ).run(nowIso, row.account_id, row.email.toLowerCase());

    res.json({
      unsubscribed: true,
      message: 'Votre désinscription a bien été prise en compte.',
    });
  });

  // Public confirmation (client accepts/refuses quote or acknowledges)
  router.post('/api/public/confirm/:token', (req, res) => {
    const parsed = confirmActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Action non valide.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT * FROM followups WHERE unsubscribe_token = ? OR tracking_token = ?`
      )
      .get(req.params.token, req.params.token) as FollowupRow | undefined;

    if (!row) {
      res.status(404).json({ error: 'Lien de confirmation introuvable.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const newStatus =
      parsed.data.decision === 'acknowledged' ? 'stopped' : parsed.data.decision;

    db.prepare(
      `UPDATE followups
       SET status = ?, next_send_at = NULL, clicked_at = COALESCE(clicked_at, ?), updated_at = ?
       WHERE id = ?`
    ).run(newStatus, nowIso, nowIso, row.id);

    res.json({
      confirmed: true,
      status: newStatus,
      message: 'Votre réponse a bien été enregistrée. Les relances sont arrêtées.',
    });
  });

  return router;
}
