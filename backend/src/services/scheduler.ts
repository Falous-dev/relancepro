import crypto from 'node:crypto';
import type { DB } from '../db/database.js';
import type { AppConfig } from '../config.js';
import type { EmailProvider } from '../email/provider.js';
import type { TemplateKey } from '../db/defaultTemplates.js';
import {
  buildEmailHtml,
  renderTemplateString,
} from './templateRenderer.js';

export type FollowupType = 'review' | 'quote';
export type FollowupStatus =
  | 'pending'
  | 'sent'
  | 'accepted'
  | 'refused'
  | 'stopped'
  | 'unsubscribed'
  | 'completed';

export interface FollowupRow {
  id: string;
  account_id: string;
  type: FollowupType;
  first_name: string;
  email: string;
  amount_cents: number | null;
  reference_date: string;
  status: FollowupStatus;
  step: number;
  next_send_at: string | null;
  last_sent_at: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  tracking_token: string;
  unsubscribe_token: string;
  created_at: string;
  updated_at: string;
}

interface AccountRow {
  id: string;
  email: string;
  business_name: string;
  google_review_url: string;
  email_signature: string;
  timezone: string;
  review_delay_days: 1 | 2;
}

interface TemplateRow {
  subject: string;
  body: string;
}

/**
 * Adds whole days to a YYYY-MM-DD reference date and returns an ISO UTC string
 * anchored at 09:00:00Z so scheduled sends fire cleanly in the morning.
 */
export function computeScheduledSendAt(
  referenceDate: string,
  offsetDays: number
): string {
  const [year, month, day] = referenceDate.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + offsetDays, 9, 0, 0, 0));
  return dt.toISOString();
}

export function computeInitialSendAt(
  type: FollowupType,
  referenceDate: string,
  reviewDelayDays: 1 | 2
): string {
  if (type === 'review') {
    return computeScheduledSendAt(referenceDate, reviewDelayDays);
  }
  // Quote: first reminder at J+3
  return computeScheduledSendAt(referenceDate, 3);
}

export function getTemplateKeyForStep(
  type: FollowupType,
  currentStep: number
): TemplateKey | null {
  if (type === 'review') {
    if (currentStep === 0) return 'review_initial';
    if (currentStep === 1) return 'review_reminder';
    return null;
  }
  if (currentStep === 0) return 'quote_reminder_1';
  if (currentStep === 1) return 'quote_reminder_2';
  return null;
}

export interface WorkerRunSummary {
  processed: number;
  sent: number;
  skippedUnsubscribed: number;
  skippedClicked: number;
  failed: number;
}

function formatAmountEur(amountCents: number | null): string {
  if (amountCents === null || amountCents === undefined) return '';
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(amountCents / 100);
}

export async function processDueFollowups(
  db: DB,
  emailProvider: EmailProvider,
  config: AppConfig,
  options?: { now?: Date; accountId?: string }
): Promise<WorkerRunSummary> {
  const now = options?.now ?? new Date();
  const nowIso = now.toISOString();

  const summary: WorkerRunSummary = {
    processed: 0,
    sent: 0,
    skippedUnsubscribed: 0,
    skippedClicked: 0,
    failed: 0,
  };

  const baseQuery = `
    SELECT * FROM followups
    WHERE status IN ('pending', 'sent')
      AND next_send_at IS NOT NULL
      AND next_send_at <= ?
      ${options?.accountId ? 'AND account_id = ?' : ''}
    ORDER BY next_send_at ASC
    LIMIT 100
  `;

  const dueRows = (
    options?.accountId
      ? db.prepare(baseQuery).all(nowIso, options.accountId)
      : db.prepare(baseQuery).all(nowIso)
  ) as FollowupRow[];

  const getAccount = db.prepare(`SELECT * FROM accounts WHERE id = ?`);
  const isUnsubscribed = db.prepare(
    `SELECT 1 FROM unsubscribed_emails WHERE account_id = ? AND email = ?`
  );
  const getTemplate = db.prepare(
    `SELECT subject, body FROM templates WHERE account_id = ? AND template_key = ?`
  );
  const updateFollowup = db.prepare(`
    UPDATE followups
    SET status = ?, step = ?, next_send_at = ?, last_sent_at = ?, updated_at = ?
    WHERE id = ?
  `);
  const insertLog = db.prepare(`
    INSERT INTO email_logs (
      id, account_id, followup_id, template_key, recipient_email,
      subject, body_text, provider, status, error_message, sent_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const row of dueRows) {
    summary.processed += 1;

    // 1. Check global opt-out list for this account
    const unsub = isUnsubscribed.get(row.account_id, row.email.toLowerCase());
    if (unsub) {
      updateFollowup.run(
        'unsubscribed',
        row.step,
        null,
        row.last_sent_at,
        nowIso,
        row.id
      );
      summary.skippedUnsubscribed += 1;
      continue;
    }

    // 2. For review reminder (step 1 -> J+7), skip if already clicked
    if (row.type === 'review' && row.step === 1 && row.clicked_at) {
      updateFollowup.run(
        'completed',
        row.step,
        null,
        row.last_sent_at,
        nowIso,
        row.id
      );
      summary.skippedClicked += 1;
      continue;
    }

    const templateKey = getTemplateKeyForStep(row.type, row.step);
    if (!templateKey) {
      updateFollowup.run(
        'completed',
        row.step,
        null,
        row.last_sent_at,
        nowIso,
        row.id
      );
      continue;
    }

    const account = getAccount.get(row.account_id) as AccountRow | undefined;
    const template = getTemplate.get(row.account_id, templateKey) as
      | TemplateRow
      | undefined;

    if (!account || !template) {
      summary.failed += 1;
      continue;
    }

    const trackedReviewLink = `${config.apiPublicUrl}/t/c/${row.tracking_token}`;
    const openPixelUrl = `${config.apiPublicUrl}/t/o/${row.tracking_token}`;
    const unsubscribeUrl = `${config.appUrl}/p/unsubscribe/${row.unsubscribe_token}`;
    const confirmUrl =
      row.type === 'quote'
        ? `${config.appUrl}/p/confirm/${row.unsubscribe_token}`
        : undefined;

    const vars = {
      prenom: row.first_name,
      enseigne: account.business_name,
      lien_avis:
        row.type === 'review'
          ? trackedReviewLink
          : account.google_review_url || trackedReviewLink,
      montant: formatAmountEur(row.amount_cents),
    };

    const renderedSubject = renderTemplateString(template.subject, vars);
    const renderedBody = renderTemplateString(template.body, vars);
    const signatureText = account.email_signature.trim()
      ? `\n\n${account.email_signature.trim()}`
      : '';
    const confirmText = confirmUrl
      ? `\n\nRépondre au devis en un clic : ${confirmUrl}`
      : '';
    const fullText = `${renderedBody}${confirmText}${signatureText}`;

    const html = buildEmailHtml({
      bodyText: renderedBody,
      signature: account.email_signature,
      unsubscribeUrl,
      confirmUrl,
      openPixelUrl,
    });

    try {
      const result = await emailProvider.send({
        to: row.email,
        fromName: account.business_name || config.emailFromName,
        fromAddress: config.emailFromAddress,
        replyTo: account.email,
        subject: renderedSubject,
        text: fullText,
        html,
        unsubscribeUrl,
      });

      const nextStep = row.step + 1;
      let nextSendAt: string | null = null;
      let nextStatus: FollowupStatus = 'sent';

      if (row.type === 'review') {
        if (nextStep === 1) {
          // Single reminder at J+7 if no click
          nextSendAt = computeScheduledSendAt(row.reference_date, 7);
          nextStatus = 'sent';
        } else {
          // Done after J+7 reminder
          nextSendAt = null;
          nextStatus = 'completed';
        }
      } else {
        // Quote
        if (nextStep === 1) {
          // Second reminder at J+5
          nextSendAt = computeScheduledSendAt(row.reference_date, 5);
          nextStatus = 'sent';
        } else {
          // Done after J+5 reminder
          nextSendAt = null;
          nextStatus = 'completed';
        }
      }

      updateFollowup.run(
        nextStatus,
        nextStep,
        nextSendAt,
        nowIso,
        nowIso,
        row.id
      );

      insertLog.run(
        crypto.randomUUID(),
        row.account_id,
        row.id,
        templateKey,
        row.email,
        renderedSubject,
        fullText,
        result.provider,
        'sent',
        null,
        nowIso
      );

      summary.sent += 1;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Erreur inconnue lors de l’envoi';
      insertLog.run(
        crypto.randomUUID(),
        row.account_id,
        row.id,
        templateKey,
        row.email,
        renderedSubject,
        fullText,
        emailProvider.name,
        'failed',
        message,
        nowIso
      );
      summary.failed += 1;
    }
  }

  return summary;
}
