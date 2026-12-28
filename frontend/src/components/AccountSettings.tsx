import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Account, EmailLog } from '../types';

interface AccountSettingsProps {
  account: Account;
  onUpdated: (account: Account) => void;
}

const TIMEZONES = [
  'Europe/Paris',
  'Europe/Brussels',
  'Europe/Zurich',
  'America/Montreal',
  'UTC',
];

export function AccountSettings({ account, onUpdated }: AccountSettingsProps) {
  const [businessName, setBusinessName] = useState(account.business_name);
  const [googleReviewUrl, setGoogleReviewUrl] = useState(
    account.google_review_url
  );
  const [emailSignature, setEmailSignature] = useState(account.email_signature);
  const [timezone, setTimezone] = useState(account.timezone);
  const [reviewDelayDays, setReviewDelayDays] = useState<1 | 2>(
    account.review_delay_days
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [logs, setLogs] = useState<EmailLog[]>([]);

  useEffect(() => {
    api
      .listLogs()
      .then((res) => setLogs(res.logs))
      .catch(() => undefined);
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const res = await api.updateAccount({
        business_name: businessName.trim(),
        google_review_url: googleReviewUrl.trim(),
        email_signature: emailSignature,
        timezone,
        review_delay_days: reviewDelayDays,
      });
      onUpdated(res.account);
      setFeedback({ type: 'success', text: 'Paramètres enregistrés.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Mise à jour impossible.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="form-stack" style={{ gap: 24 }}>
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Paramètres du commerce</h2>
          <span className="mono cell-secondary">{account.email}</span>
        </div>
        <div className="panel-body">
          {feedback && (
            <div
              className={`alert ${
                feedback.type === 'success' ? 'alert-success' : 'alert-error'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="form-stack"
            style={{ maxWidth: 620 }}
          >
            <div className="field">
              <label htmlFor="set-business">Nom de l’enseigne</label>
              <input
                id="set-business"
                className="input"
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="set-review-url">Lien fiche Google Review</label>
              <input
                id="set-review-url"
                className="input"
                type="url"
                value={googleReviewUrl}
                onChange={(e) => setGoogleReviewUrl(e.target.value)}
                placeholder="https://g.page/r/..."
              />
              <span className="field-hint">
                URL de redirection utilisée lorsque vos clients cliquent sur
                {' {{lien_avis}}'}.
              </span>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="set-tz">Fuseau horaire</label>
                <select
                  id="set-tz"
                  className="select"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="set-delay">Délai initial avis Google</label>
                <select
                  id="set-delay"
                  className="select"
                  value={reviewDelayDays}
                  onChange={(e) =>
                    setReviewDelayDays(Number(e.target.value) === 2 ? 2 : 1)
                  }
                >
                  <option value={1}>J+1 (lendemain)</option>
                  <option value={2}>J+2 (surlendemain)</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="set-sig">Signature e-mail</label>
              <textarea
                id="set-sig"
                className="textarea"
                style={{ minHeight: 90 }}
                value={emailSignature}
                onChange={(e) => setEmailSignature(e.target.value)}
                placeholder={'Atelier Dupont\n12 rue de la République — 69002 Lyon'}
              />
            </div>

            <div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? 'Enregistrement...' : 'Enregistrer les modifications'}
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Journal des derniers envois e-mail</h2>
          <span className="mono cell-secondary">{logs.length} entrées</span>
        </div>
        <div className="table-wrap">
          {logs.length === 0 ? (
            <div className="empty-state">
              Aucun e-mail n’a encore été envoyé par le worker.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Destinataire</th>
                  <th>Objet</th>
                  <th>Provider</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="mono cell-secondary">
                      {new Date(log.sent_at).toLocaleString('fr-FR')}
                    </td>
                    <td>{log.recipient_email}</td>
                    <td>{log.subject}</td>
                    <td className="mono">{log.provider}</td>
                    <td>
                      <span
                        className={
                          log.status === 'sent'
                            ? 'tag tag-success'
                            : 'tag tag-danger'
                        }
                      >
                        {log.status === 'sent' ? 'Envoyé' : 'Échec'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
