import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { PublicTokenInfo } from '../types';

interface PublicPageProps {
  mode: 'unsubscribe' | 'confirm';
  token: string;
}

export function PublicPage({ mode, token }: PublicPageProps) {
  const [info, setInfo] = useState<PublicTokenInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .getPublicToken(token)
      .then((data) => setInfo(data))
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : 'Lien invalide ou expiré.'
        )
      )
      .finally(() => setLoading(false));
  }, [token]);

  async function handleUnsubscribe() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.unsubscribe(token);
      setDoneMessage(res.message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de traiter la demande.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirm(
    decision: 'accepted' | 'refused' | 'acknowledged'
  ) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.confirm(token, decision);
      setDoneMessage(res.message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de traiter la réponse.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="centered-page">
      <div className="centered-card">
        <div className="auth-header">
          <div className="brand" style={{ marginBottom: 8 }}>
            <span className="brand-mark">RP</span>
            <span className="brand-name">RelancePro</span>
          </div>
          <div className="page-kicker" style={{ margin: 0 }}>
            {mode === 'unsubscribe'
              ? 'Gestion de désinscription'
              : 'Confirmation de suivi'}
          </div>
        </div>

        {loading && <p className="cell-secondary">Chargement...</p>}

        {!loading && error && <div className="alert alert-error">{error}</div>}

        {!loading && doneMessage && (
          <div className="alert alert-success">{doneMessage}</div>
        )}

        {!loading && !error && !doneMessage && info && (
          <div className="form-stack">
            <p style={{ margin: 0 }}>
              Bonjour <strong>{info.first_name}</strong>,
            </p>

            {mode === 'unsubscribe' ? (
              <>
                <p className="cell-secondary" style={{ margin: 0 }}>
                  Vous êtes sur le point de vous désinscrire des e-mails de
                  suivi envoyés par <strong>{info.business_name}</strong>. Vous
                  ne recevrez plus aucune relance automatique.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={handleUnsubscribe}
                >
                  {submitting
                    ? 'Traitement...'
                    : 'Confirmer ma désinscription'}
                </button>
              </>
            ) : (
              <>
                <p className="cell-secondary" style={{ margin: 0 }}>
                  Suivi envoyé par <strong>{info.business_name}</strong>
                  {info.amount_cents !== null
                    ? ` — montant : ${new Intl.NumberFormat('fr-FR', {
                        style: 'currency',
                        currency: 'EUR',
                      }).format(info.amount_cents / 100)}`
                    : ''}
                  .
                </p>
                {info.type === 'quote' ? (
                  <div className="form-stack" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={submitting}
                      onClick={() => handleConfirm('accepted')}
                    >
                      J’accepte ce devis
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={submitting}
                      onClick={() => handleConfirm('refused')}
                    >
                      Je ne donne pas suite
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={submitting}
                    onClick={() => handleConfirm('acknowledged')}
                  >
                    Confirmer la réception
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
