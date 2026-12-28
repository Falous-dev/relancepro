import { Router } from 'express';
import { z } from 'zod';
import type { DB } from '../db/database.js';
import { DEFAULT_TEMPLATES, type TemplateKey } from '../db/defaultTemplates.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

const templateKeyEnum = z.enum([
  'review_initial',
  'review_reminder',
  'quote_reminder_1',
  'quote_reminder_2',
]);

const updateTemplateSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(3, 'L’objet doit contenir au moins 3 caractères.')
    .max(160),
  body: z
    .string()
    .trim()
    .min(10, 'Le corps du message doit contenir au moins 10 caractères.')
    .max(4000),
});

interface TemplateRow {
  template_key: TemplateKey;
  subject: string;
  body: string;
  updated_at: string;
}

export function createTemplatesRouter(db: DB, jwtSecret: string): Router {
  const router = Router();
  router.use(requireAuth(jwtSecret));

  router.get('/', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT template_key, subject, body, updated_at
         FROM templates WHERE account_id = ?`
      )
      .all(req.auth!.accountId) as TemplateRow[];

    const byKey = new Map(rows.map((r) => [r.template_key, r]));

    const templates = DEFAULT_TEMPLATES.map((def) => {
      const saved = byKey.get(def.key);
      return {
        key: def.key,
        label: def.label,
        description: def.description,
        subject: saved?.subject ?? def.subject,
        body: saved?.body ?? def.body,
        updated_at: saved?.updated_at ?? null,
      };
    });

    res.json({ templates });
  });

  router.put('/:key', (req: AuthenticatedRequest, res) => {
    const keyParsed = templateKeyEnum.safeParse(req.params.key);
    if (!keyParsed.success) {
      res.status(400).json({ error: 'Clé de modèle invalide.' });
      return;
    }

    const bodyParsed = updateTemplateSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        error: bodyParsed.error.issues[0]?.message || 'Modèle invalide.',
      });
      return;
    }

    const key = keyParsed.data;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO templates (id, account_id, template_key, subject, body, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(account_id, template_key)
       DO UPDATE SET subject = excluded.subject, body = excluded.body, updated_at = excluded.updated_at`
    ).run(
      `${req.auth!.accountId}:${key}`,
      req.auth!.accountId,
      key,
      bodyParsed.data.subject,
      bodyParsed.data.body,
      nowIso
    );

    const def = DEFAULT_TEMPLATES.find((d) => d.key === key)!;
    res.json({
      template: {
        key,
        label: def.label,
        description: def.description,
        subject: bodyParsed.data.subject,
        body: bodyParsed.data.body,
        updated_at: nowIso,
      },
    });
  });

  router.post('/:key/reset', (req: AuthenticatedRequest, res) => {
    const keyParsed = templateKeyEnum.safeParse(req.params.key);
    if (!keyParsed.success) {
      res.status(400).json({ error: 'Clé de modèle invalide.' });
      return;
    }

    const def = DEFAULT_TEMPLATES.find((d) => d.key === keyParsed.data)!;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO templates (id, account_id, template_key, subject, body, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(account_id, template_key)
       DO UPDATE SET subject = excluded.subject, body = excluded.body, updated_at = excluded.updated_at`
    ).run(
      `${req.auth!.accountId}:${def.key}`,
      req.auth!.accountId,
      def.key,
      def.subject,
      def.body,
      nowIso
    );

    res.json({
      template: {
        key: def.key,
        label: def.label,
        description: def.description,
        subject: def.subject,
        body: def.body,
        updated_at: nowIso,
      },
    });
  });

  return router;
}
