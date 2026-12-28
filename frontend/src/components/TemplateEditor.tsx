import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Account, EmailTemplate, TemplateKey } from '../types';

interface TemplateEditorProps {
  account: Account;
}

const VARIABLES = ['{{prenom}}', '{{enseigne}}', '{{lien_avis}}'] as const;

export function TemplateEditor({ account }: TemplateEditorProps) {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [selectedKey, setSelectedKey] = useState<TemplateKey>('review_initial');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    api
      .listTemplates()
      .then((res) => {
        setTemplates(res.templates);
        const first = res.templates[0];
        if (first) {
          setSelectedKey(first.key);
          setSubject(first.subject);
          setBody(first.body);
        }
      })
      .catch((err) => {
        setFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Chargement impossible.',
        });
      })
      .finally(() => setLoading(false));
  }, []);

  const current = templates.find((t) => t.key === selectedKey);

  function selectTemplate(tpl: EmailTemplate) {
    setSelectedKey(tpl.key);
    setSubject(tpl.subject);
    setBody(tpl.body);
    setFeedback(null);
  }

  function insertVariable(variable: string) {
    setBody((prev) => `${prev}${prev.endsWith(' ') || prev === '' ? '' : ' '}${variable}`);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const res = await api.updateTemplate(selectedKey, { subject, body });
      setTemplates((prev) =>
        prev.map((t) => (t.key === selectedKey ? res.template : t))
      );
      setFeedback({ type: 'success', text: 'Modèle enregistré.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Échec de l’enregistrement.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.resetTemplate(selectedKey);
      setTemplates((prev) =>
        prev.map((t) => (t.key === selectedKey ? res.template : t))
      );
      setSubject(res.template.subject);
      setBody(res.template.body);
      setFeedback({
        type: 'success',
        text: 'Modèle réinitialisé au texte par défaut.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Réinitialisation impossible.',
      });
    } finally {
      setSaving(false);
    }
  }

  function renderPreview(text: string): string {
    return text
      .replace(/\{\{\s*prenom\s*\}\}/gi, 'Camille')
      .replace(/\{\{\s*enseigne\s*\}\}/gi, account.business_name)
      .replace(
        /\{\{\s*lien_avis\s*\}\}/gi,
        account.google_review_url || 'https://g.page/r/votre-fiche-google'
      );
  }

  if (loading) {
    return <div className="panel panel-body">Chargement des modèles...</div>;
  }

  return (
    <div className="template-grid">
      <aside className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Modèles FR</h2>
        </div>
        <div className="template-list">
          {templates.map((tpl) => (
            <button
              key={tpl.key}
              type="button"
              className={`template-item ${tpl.key === selectedKey ? 'active' : ''}`}
              onClick={() => selectTemplate(tpl)}
            >
              <div className="cell-primary">{tpl.label}</div>
              <div className="cell-secondary" style={{ marginTop: 2 }}>
                {tpl.description}
              </div>
            </button>
          ))}
        </div>
      </aside>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">{current?.label}</h2>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleReset}
            disabled={saving}
          >
            Réinitialiser
          </button>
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

          <form onSubmit={handleSave} className="form-stack">
            <div className="field">
              <label htmlFor="tpl-subject">Objet de l’e-mail</label>
              <input
                id="tpl-subject"
                className="input"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="tpl-body">Corps du message</label>
              <textarea
                id="tpl-body"
                className="textarea"
                style={{ minHeight: 190 }}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <div className="var-chips">
                {VARIABLES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="var-chip"
                    onClick={() => insertVariable(v)}
                  >
                    + {v}
                  </button>
                ))}
              </div>
              <span className="field-hint">
                Votre signature commerce et le lien obligatoire de désinscription
                sont ajoutés automatiquement à chaque envoi.
              </span>
            </div>

            <div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? 'Enregistrement...' : 'Enregistrer le modèle'}
              </button>
            </div>
          </form>

          <div className="preview-box">
            <div className="page-kicker" style={{ marginBottom: 8 }}>
              Aperçu rendu (exemple client)
            </div>
            <div className="preview-subject">{renderPreview(subject)}</div>
            <div className="preview-body">
              {renderPreview(body)}
              {account.email_signature.trim()
                ? `\n\n${account.email_signature.trim()}`
                : ''}
            </div>
            <div
              className="cell-secondary"
              style={{
                marginTop: 14,
                paddingTop: 10,
                borderTop: '1px solid var(--border)',
              }}
            >
              Lien de désinscription (opt-out) inclus automatiquement en pied d’e-mail.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
