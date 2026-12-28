import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import type { DB } from '../db/database.js';
import { seedDefaultTemplates } from '../db/database.js';
import {
  requireAuth,
  signToken,
  type AuthenticatedRequest,
} from '../middleware/auth.js';

const registerSchema = z.object({
  email: z.string().trim().email('Adresse e-mail invalide.').max(160),
  password: z
    .string()
    .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
    .max(128),
  business_name: z
    .string()
    .trim()
    .min(2, 'Le nom de l’enseigne est requis.')
    .max(120),
  google_review_url: z
    .string()
    .trim()
    .url('Le lien Google Review doit être une URL valide (https://...).')
    .or(z.literal(''))
    .default(''),
  email_signature: z.string().trim().max(500).default(''),
  timezone: z.string().trim().min(2).max(64).default('Europe/Paris'),
  review_delay_days: z.union([z.literal(1), z.literal(2)]).default(1),
});

const loginSchema = z.object({
  email: z.string().trim().email('Adresse e-mail invalide.'),
  password: z.string().min(1, 'Mot de passe requis.'),
});

const updateAccountSchema = z.object({
  business_name: z.string().trim().min(2).max(120),
  google_review_url: z
    .string()
    .trim()
    .url('Le lien Google Review doit être une URL valide.')
    .or(z.literal('')),
  email_signature: z.string().trim().max(500),
  timezone: z.string().trim().min(2).max(64),
  review_delay_days: z.union([z.literal(1), z.literal(2)]),
});

interface AccountRow {
  id: string;
  email: string;
  password_hash: string;
  business_name: string;
  google_review_url: string;
  email_signature: string;
  timezone: string;
  review_delay_days: 1 | 2;
  created_at: string;
  updated_at: string;
}

function serializeAccount(row: AccountRow) {
  return {
    id: row.id,
    email: row.email,
    business_name: row.business_name,
    google_review_url: row.google_review_url,
    email_signature: row.email_signature,
    timezone: row.timezone,
    review_delay_days: row.review_delay_days,
    created_at: row.created_at,
  };
}

export function createAuthRouter(db: DB, jwtSecret: string): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Données invalides.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const data = parsed.data;
    const normalizedEmail = data.email.toLowerCase();

    const existing = db
      .prepare('SELECT id FROM accounts WHERE email = ?')
      .get(normalizedEmail);
    if (existing) {
      res.status(409).json({
        error: 'Un compte existe déjà avec cette adresse e-mail.',
      });
      return;
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const passwordHash = await bcrypt.hash(data.password, 10);

    db.prepare(
      `INSERT INTO accounts (
        id, email, password_hash, business_name, google_review_url,
        email_signature, timezone, review_delay_days, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      normalizedEmail,
      passwordHash,
      data.business_name,
      data.google_review_url,
      data.email_signature,
      data.timezone,
      data.review_delay_days,
      nowIso,
      nowIso
    );

    seedDefaultTemplates(db, id, nowIso);

    const account = db
      .prepare('SELECT * FROM accounts WHERE id = ?')
      .get(id) as AccountRow;
    const token = signToken({ accountId: id, email: normalizedEmail }, jwtSecret);

    res.status(201).json({ token, account: serializeAccount(account) });
  });

  router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Identifiants invalides.',
      });
      return;
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    const account = db
      .prepare('SELECT * FROM accounts WHERE email = ?')
      .get(normalizedEmail) as AccountRow | undefined;

    if (!account) {
      res.status(401).json({ error: 'E-mail ou mot de passe incorrect.' });
      return;
    }

    const valid = await bcrypt.compare(parsed.data.password, account.password_hash);
    if (!valid) {
      res.status(401).json({ error: 'E-mail ou mot de passe incorrect.' });
      return;
    }

    const token = signToken(
      { accountId: account.id, email: account.email },
      jwtSecret
    );
    res.json({ token, account: serializeAccount(account) });
  });

  router.get('/me', requireAuth(jwtSecret), (req: AuthenticatedRequest, res) => {
    const account = db
      .prepare('SELECT * FROM accounts WHERE id = ?')
      .get(req.auth!.accountId) as AccountRow | undefined;

    if (!account) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    res.json({ account: serializeAccount(account) });
  });

  router.put('/account', requireAuth(jwtSecret), (req: AuthenticatedRequest, res) => {
    const parsed = updateAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Données invalides.',
      });
      return;
    }

    const data = parsed.data;
    const nowIso = new Date().toISOString();

    db.prepare(
      `UPDATE accounts
       SET business_name = ?, google_review_url = ?, email_signature = ?,
           timezone = ?, review_delay_days = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      data.business_name,
      data.google_review_url,
      data.email_signature,
      data.timezone,
      data.review_delay_days,
      nowIso,
      req.auth!.accountId
    );

    const updated = db
      .prepare('SELECT * FROM accounts WHERE id = ?')
      .get(req.auth!.accountId) as AccountRow;

    res.json({ account: serializeAccount(updated) });
  });

  return router;
}
