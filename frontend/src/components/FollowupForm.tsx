import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { FollowupType } from '../types';

interface FollowupFormProps {
  reviewDelayDays: 1 | 2;
  onCreated: () => void;
}

export function FollowupForm({
  reviewDelayDays,
  onCreated,
}: FollowupFormProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [type, setType] = useState<FollowupType>('quote');
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [amount, setAmount] = useState('');
  const [referenceDate, setReferenceDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const parsedAmount =
        amount.trim() !== '' ? Number(amount.replace(',', '.')) : null;
      if (parsedAmount !== null && (Number.isNaN(parsedAmount) || parsedAmount < 0)) {
        throw new Error('Le montant doit être un nombre positif.');
      }

      await api.createFollowup({
        type,
        first_name: firstName.trim(),
        email: email.trim(),
        amount: parsedAmount,
        reference_date: referenceDate,
      });

      setFirstName('');
      setEmail('');
      setAmount('');
      setReferenceDate(today);
      setSuccess('Suivi enregistré et planifié.');
      onCreated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erreur lors de la création.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="panel-title">Nouveau suivi</h2>
        <span className="mono cell-secondary">
          {type === 'quote'
            ? 'J+3 / J+5'
            : `J+${reviewDelayDays} / J+7`}
        </span>
      </div>
      <div className="panel-body">
        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="field">
            <label>Type de suivi</label>
            <div className="segmented">
              <button
                type="button"
                className={type === 'quote' ? 'active' : ''}
                onClick={() => setType('quote')}
              >
                Relance devis
              </button>
              <button
                type="button"
                className={type === 'review' ? 'active' : ''}
                onClick={() => setType('review')}
              >
                Avis Google
              </button>
            </div>
            <span className="field-hint">
              {type === 'quote'
                ? 'Relance auto à J+3 puis J+5. Arrêt immédiat si accepté ou refusé.'
                : `Envoi à J+${reviewDelayDays}, puis relance unique à J+7 si aucun clic.`}
            </span>
          </div>

          <div className="field">
            <label htmlFor="f-firstname">Prénom du client</label>
            <input
              id="f-firstname"
              className="input"
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Camille"
            />
          </div>

          <div className="field">
            <label htmlFor="f-email">E-mail client</label>
            <input
              id="f-email"
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="camille.martin@exemple.fr"
            />
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="f-amount">Montant EUR (opt.)</label>
              <input
                id="f-amount"
                className="input mono"
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="450.00"
              />
            </div>

            <div className="field">
              <label htmlFor="f-date">Date de référence</label>
              <input
                id="f-date"
                className="input mono"
                type="date"
                required
                value={referenceDate}
                onChange={(e) => setReferenceDate(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ width: '100%' }}
          >
            {submitting ? 'Enregistrement...' : 'Planifier le suivi'}
          </button>
        </form>
      </div>
    </section>
  );
}
