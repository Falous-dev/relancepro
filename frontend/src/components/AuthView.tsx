import { useState, type FormEvent } from 'react';
import { api, setStoredToken } from '../api/client';
import type { Account } from '../types';

interface AuthViewProps {
  initialMode?: 'login' | 'register';
  onAuthenticated: (account: Account) => void;
  onBackHome?: () => void;
}

const TIMEZONES = [
  'Europe/Paris',
  'Europe/Brussels',
  'Europe/Zurich',
  'America/Montreal',
  'UTC',
];

export function AuthView({
  initialMode = 'login',
  onAuthenticated,
  onBackHome,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [googleReviewUrl, setGoogleReviewUrl] = useState('');
  const [emailSignature, setEmailSignature] = useState('');
  const [timezone, setTimezone] = useState('Europe/Paris');
  const [reviewDelayDays, setReviewDelayDays] = useState<1 | 2>(1);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({
              email,
              password,
              business_name: businessName,
              google_review_url: googleReviewUrl,
              email_signature: emailSignature,
              timezone,
              review_delay_days: reviewDelayDays,
            });

      setStoredToken(result.token);
      onAuthenticated(result.account);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="centered-page">
      <div className="centered-card">
        <div className="auth-header">
          <div className="brand" style={{ marginBottom: 10 }}>
            <span className="brand-mark">RP</span>
            <span className="brand-name">RelancePro</span>
          </div>
          <p className="cell-secondary" style={{ margin: 0 }}>
            Suivi de devis et demande d’avis Google par e-mail uniquement.
          </p>
        </div>

        <div className="segmented" style={{ marginBottom: 18 }}>
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Connexion
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Créer un compte
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="field">
            <label htmlFor="auth-email">Adresse e-mail professionnelle</label>
            <input
              id="auth-email"
              className="input"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contact@atelier-dupont.fr"
            />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Mot de passe</label>
            <input
              id="auth-password"
              className="input"
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              autoComplete={
                mode === 'login' ? 'current-password' : 'new-password'
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === 'register' ? '8 caractères minimum' : 'Votre mot de passe'
              }
            />
          </div>

          {mode === 'register' && (
            <>
              <div className="field">
                <label htmlFor="auth-business">Nom de l’enseigne</label>
                <input
                  id="auth-business"
                  className="input"
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Atelier Dupont"
                />
              </div>

              <div className="field">
                <label htmlFor="auth-review-url">
                  Lien fiche Google Review (optionnel)
                </label>
                <input
                  id="auth-review-url"
                  className="input"
                  type="url"
                  value={googleReviewUrl}
                  onChange={(e) => setGoogleReviewUrl(e.target.value)}
                  placeholder="https://g.page/r/..."
                />
              </div>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="auth-tz">Fuseau horaire</label>
                  <select
                    id="auth-tz"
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
                  <label htmlFor="auth-delay">Envoi avis Google</label>
                  <select
                    id="auth-delay"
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
                <label htmlFor="auth-signature">Signature e-mail</label>
                <textarea
                  id="auth-signature"
                  className="textarea"
                  style={{ minHeight: 72 }}
                  value={emailSignature}
                  onChange={(e) => setEmailSignature(e.target.value)}
                  placeholder={'Jean Dupont — Atelier Dupont\n01 23 45 67 89'}
                />
              </div>
            </>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ width: '100%', padding: '9px 14px' }}
          >
            {submitting
              ? 'Traitement...'
              : mode === 'login'
              ? 'Se connecter'
              : 'Créer le compte commerce'}
          </button>
        </form>

        {onBackHome && (
          <div style={{ marginTop: 16, textAlign: 'center' }}>
            <button
              type="button"
              className="link-button"
              onClick={onBackHome}
            >
              Retour à la présentation
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
