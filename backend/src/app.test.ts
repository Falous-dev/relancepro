import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig, type AppConfig } from './config.js';
import { openDatabase, type DB } from './db/database.js';
import { ConsoleEmailProvider } from './email/provider.js';
import { buildFollowupsCsv } from './services/csvExport.js';
import { processDueFollowups, type FollowupRow } from './services/scheduler.js';
import { renderTemplateString } from './services/templateRenderer.js';

describe('RelancePro MVP — API, Worker & Sécurité', () => {
  let db: DB;
  let emailProvider: ConsoleEmailProvider;
  let config: AppConfig;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = openDatabase(':memory:');
    emailProvider = new ConsoleEmailProvider();
    config = loadConfig({
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret-key-with-more-than-24-chars',
      APP_URL: 'https://app.relancepro.test',
      API_PUBLIC_URL: 'https://api.relancepro.test',
      EMAIL_PROVIDER: 'console',
      EMAIL_FROM_ADDRESS: 'no-reply@relancepro.test',
    });
    app = createApp({ db, emailProvider, config });
  });

  afterEach(() => {
    db.close();
  });

  async function registerDemoAccount() {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'atelier@exemple.fr',
        password: 'Password123!',
        business_name: 'Atelier Lumière',
        google_review_url: 'https://g.page/r/atelier-lumiere/review',
        email_signature: 'Claire — Atelier Lumière',
        timezone: 'Europe/Paris',
        review_delay_days: 1,
      });
    expect(res.status).toBe(201);
    return res.body as { token: string; account: { id: string } };
  }

  it('rend correctement les variables de modèle', () => {
    const rendered = renderTemplateString(
      'Bonjour {{prenom}}, merci pour {{enseigne}} : {{lien_avis}}',
      {
        prenom: 'Lucas',
        enseigne: 'Atelier Lumière',
        lien_avis: 'https://g.page/r/demo',
      }
    );
    expect(rendered).toBe(
      'Bonjour Lucas, merci pour Atelier Lumière : https://g.page/r/demo'
    );
  });

  it('protège l’export CSV contre l’injection de formules', () => {
    const fakeRow: FollowupRow = {
      id: 'id-1',
      account_id: 'acc-1',
      type: 'quote',
      first_name: '=CMD()',
      email: 'client@exemple.fr',
      amount_cents: 12500,
      reference_date: '2026-01-10',
      status: 'pending',
      step: 0,
      next_send_at: '2026-01-13T09:00:00.000Z',
      last_sent_at: null,
      opened_at: null,
      clicked_at: null,
      tracking_token: 'abc',
      unsubscribe_token: 'def',
      created_at: '2026-01-10T08:00:00.000Z',
      updated_at: '2026-01-10T08:00:00.000Z',
    };

    const csv = buildFollowupsCsv([fakeRow]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=CMD()");
    expect(csv).toContain('125.00');
  });

  it('envoie un avis Google à J+1 puis une relance unique à J+7 si pas de clic, et inclut le lien opt-out', async () => {
    const { token } = await registerDemoAccount();

    const createRes = await request(app)
      .post('/api/followups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'review',
        first_name: 'Camille',
        email: 'camille@client.fr',
        reference_date: '2026-05-01',
      });
    expect(createRes.status).toBe(201);
    const followup = createRes.body.followup as FollowupRow;
    expect(followup.next_send_at).toBe('2026-05-02T09:00:00.000Z');

    // J+1 : premier envoi
    const run1 = await processDueFollowups(db, emailProvider, config, {
      now: new Date('2026-05-02T10:00:00.000Z'),
    });
    expect(run1.sent).toBe(1);
    expect(emailProvider.sentMessages).toHaveLength(1);
    expect(emailProvider.sentMessages[0].text).toContain('/p/unsubscribe/');
    expect(emailProvider.sentMessages[0].html).toContain('/p/unsubscribe/');

    // J+4 : rien à envoyer
    const runMid = await processDueFollowups(db, emailProvider, config, {
      now: new Date('2026-05-05T10:00:00.000Z'),
    });
    expect(runMid.sent).toBe(0);

    // J+7 : relance unique
    const run2 = await processDueFollowups(db, emailProvider, config, {
      now: new Date('2026-05-08T10:00:00.000Z'),
    });
    expect(run2.sent).toBe(1);
    expect(emailProvider.sentMessages).toHaveLength(2);

    // J+14 : plus aucun envoi
    const run3 = await processDueFollowups(db, emailProvider, config, {
      now: new Date('2026-05-15T10:00:00.000Z'),
    });
    expect(run3.sent).toBe(0);
  });

  it('annule la relance avis J+7 dès qu’un clic sur le lien Google est enregistré', async () => {
    const { token } = await registerDemoAccount();

    const createRes = await request(app)
      .post('/api/followups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'review',
        first_name: 'Nadia',
        email: 'nadia@client.fr',
        reference_date: '2026-05-01',
      });
    const followup = createRes.body.followup as FollowupRow;

    await processDueFollowups(db, emailProvider, config, {
      now: new Date('2026-05-02T10:00:00.000Z'),
    });
    expect(emailProvider.sentMessages).toHaveLength(1);

    // Client clique sur le lien suivi
    const clickRes = await request(app).get(`/t/c/${followup.tracking_token}`);
    expect(clickRes.status).toBe(302);
    expect(clickRes.headers.location).toBe(
      'https://g.page/r/atelier-lumiere/review'
    );

    // À J+7, aucune relance ne part
    const runJ7 = await processDueFollowups(db, emailProvider, config, {
      now: new Date('2026-05-08T10:00:00.000Z'),
    });
    expect(runJ7.sent).toBe(0);
    expect(emailProvider.sentMessages).toHaveLength(1);
  });

  it('relance un devis à J+3 puis J+5 et s’arrête immédiatement si marqué accepté', async () => {
    const { token } = await registerDemoAccount();

    const createRes = await request(app)
      .post('/api/followups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'quote',
        first_name: 'Thomas',
        email: 'thomas@client.fr',
        amount: 890,
        reference_date: '2026-06-01',
      });
    const followup = createRes.body.followup as FollowupRow;
    expect(followup.next_send_at).toBe('2026-06-04T09:00:00.000Z');

    // J+3 : relance 1
    const run1 = await processDueFollowups(db, emailProvider, config, {
      now: new Date('2026-06-04T10:00:00.000Z'),
    });
    expect(run1.sent).toBe(1);

    // Marquer accepté avant J+5
    const patchRes = await request(app)
      .patch(`/api/followups/${followup.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'accepted' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.followup.status).toBe('accepted');
    expect(patchRes.body.followup.next_send_at).toBeNull();

    // J+5 : rien ne doit partir
    const run2 = await processDueFollowups(db, emailProvider, config, {
      now: new Date('2026-06-06T10:00:00.000Z'),
    });
    expect(run2.sent).toBe(0);
    expect(emailProvider.sentMessages).toHaveLength(1);
  });

  it('gère la désinscription publique (opt-out) et empêche tout nouvel envoi', async () => {
    const { token } = await registerDemoAccount();

    const createRes = await request(app)
      .post('/api/followups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'quote',
        first_name: 'Marc',
        email: 'marc@client.fr',
        reference_date: '2026-06-01',
      });
    const followup = createRes.body.followup as FollowupRow;

    const unsubRes = await request(app).post(
      `/api/public/unsubscribe/${followup.unsubscribe_token}`
    );
    expect(unsubRes.status).toBe(200);
    expect(unsubRes.body.unsubscribed).toBe(true);

    // Le worker ne doit rien envoyer
    const run = await processDueFollowups(db, emailProvider, config, {
      now: new Date('2026-06-05T10:00:00.000Z'),
    });
    expect(run.sent).toBe(0);

    // Impossible de recréer un suivi pour cet e-mail désinscrit
    const blockedRes = await request(app)
      .post('/api/followups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'review',
        first_name: 'Marc',
        email: 'marc@client.fr',
      });
    expect(blockedRes.status).toBe(409);
  });
});
