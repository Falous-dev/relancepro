import { useState } from 'react';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';

interface LandingPageProps {
  isAuthenticated: boolean;
  onNavigateApp: (mode?: 'login' | 'register') => void;
}

const STEPS = [
  {
    num: '01',
    title: 'Saisie en 10 secondes',
    body: 'À l’envoi d’un devis ou après une intervention, saisissez simplement le prénom, l’e-mail du client et la date. Aucun CRM lourd à maintenir.',
    meta: 'Type : Devis ou Avis · Montant optionnel',
  },
  {
    num: '02',
    title: 'Séquences calibrées',
    body: 'Demande d’avis Google à J+1 ou J+2 puis relance unique à J+7 si aucun clic. Relance de devis sobre à J+3 puis J+5.',
    meta: 'E-mail uniquement · Modèles FR modifiables',
  },
  {
    num: '03',
    title: 'Arrêt automatique',
    body: 'Dès qu’un devis est marqué accepté ou refusé, qu’un client clique sur votre fiche Google ou se désinscrit, toute relance s’arrête immédiatement.',
    meta: 'Zéro relance abusive · Opt-out 1 clic',
  },
];

const COMPARISON_ROWS = [
  {
    criteria: 'Coût variable par envoi',
    relancepro: '0 € de surcoût SMS (SMTP ou Resend)',
    smsTools: 'Facturation par crédit / SMS (0,05 € à 0,12 €)',
  },
  {
    criteria: 'Perception client local',
    relancepro: 'E-mail sobre avec votre signature commerciale',
    smsTools: 'SMS automatisé souvent perçu comme intrusif',
  },
  {
    criteria: 'Conformité & désinscription',
    relancepro: 'Lien opt-out + List-Unsubscribe sur chaque mail',
    smsTools: 'STOP SMS géré par opérateur tiers',
  },
  {
    criteria: 'Propriété des données',
    relancepro: 'Export CSV immédiat · Auto-hébergeable Docker',
    smsTools: 'Base verrouillée sur plateforme propriétaire',
  },
];

const PRICING_TIERS = [
  {
    name: 'Découverte',
    price: '0 €',
    period: '/ mois',
    subtitle: 'Pour tester ou auto-héberger sur votre serveur.',
    featured: false,
    cta: 'Lancer en local / démo',
    mode: 'register' as const,
    features: [
      'Code source ouvert & image Docker',
      'Base SQLite locale sans dépendance cloud',
      'Mode console / mock inclus pour tester',
      'Export CSV illimité',
    ],
  },
  {
    name: 'Pro local',
    price: '19 €',
    period: '/ mois HT',
    subtitle: 'Pour un artisan, garage, salon ou restaurant.',
    featured: true,
    cta: 'Tester la démo',
    mode: 'register' as const,
    features: [
      '1 enseigne · suivis devis & avis illimités',
      'Envoi via votre SMTP ou Resend',
      '4 modèles FR personnalisables + signature',
      'Pages publiques confirmation & opt-out',
    ],
  },
  {
    name: 'Multi-établissements',
    price: '49 €',
    period: '/ mois HT',
    subtitle: 'Pour les réseaux locaux et équipes multi-sites.',
    featured: false,
    cta: 'Demander un accès',
    mode: 'register' as const,
    features: [
      'Jusqu’à 5 fiches Google & signatures',
      'Modèles d’e-mails harmonisés',
      'Accompagnement SPF / DKIM / DMARC',
      'Support prioritaire par e-mail',
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: 'Comment assurer une bonne délivrabilité des e-mails ?',
    a: 'RelancePro s’appuie sur votre propre serveur SMTP ou sur Resend. Pour éviter le dossier spam, configurez les enregistrements DNS SPF, DKIM et DMARC sur le domaine utilisé comme expéditeur. Les messages sont volontairement sobres, sans images lourdes ni vocabulaire promotionnel.',
  },
  {
    q: 'Comment fonctionne la désinscription (opt-out) ?',
    a: 'Chaque e-mail envoyé contient automatiquement un lien de désinscription unique (/p/unsubscribe/:token) ainsi que l’entête standard List-Unsubscribe. En un clic, l’adresse est ajoutée à la liste d’opposition du commerce et toutes ses relances actives sont coupées.',
  },
  {
    q: 'Quand les relances s’arrêtent-elles automatiquement ?',
    a: 'Pour un devis, la séquence (J+3 puis J+5) s’arrête dès que vous cliquez sur Accepté, Refusé ou Stop — ou dès que le client répond via le lien de confirmation. Pour un avis Google, le clic sur votre lien redirigé annule automatiquement l’unique relance de J+7.',
  },
  {
    q: 'Puis-je héberger RelancePro moi-même et exporter mes données ?',
    a: 'Oui. Le projet fournit un Dockerfile et un docker-compose.yml prêts à l’emploi avec persistance SQLite. À tout moment, vous pouvez télécharger l’ensemble de vos suivis au format CSV (encodé UTF-8 avec BOM pour Excel).',
  },
];

const DEMO_PREVIEW_ROWS = [
  {
    client: 'Camille Martin',
    email: 'camille.m@exemple.fr',
    type: 'Devis',
    amount: '1 240,00 €',
    statusLabel: 'Envoyé',
    statusClass: 'tag tag-accent',
    next: 'J+5 · 02/01',
  },
  {
    client: 'Nicolas Bernard',
    email: 'n.bernard@exemple.fr',
    type: 'Avis Google',
    amount: '—',
    statusLabel: 'Terminé',
    statusClass: 'tag tag-success',
    next: 'Cliqué',
  },
  {
    client: 'Sophie Laurent',
    email: 's.laurent@exemple.fr',
    type: 'Devis',
    amount: '680,00 €',
    statusLabel: 'Accepté',
    statusClass: 'tag tag-success',
    next: 'Arrêté',
  },
  {
    client: 'Julien Morel',
    email: 'j.morel@exemple.fr',
    type: 'Avis Google',
    amount: '—',
    statusLabel: 'Planifié',
    statusClass: 'tag',
    next: 'J+1 · 29/12',
  },
];

export function LandingPage({
  isAuthenticated,
  onNavigateApp,
}: LandingPageProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <div className="landing-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <a href="#top" className="brand landing-brand-link">
            <span className="brand-mark">RP</span>
            <span className="brand-name">RelancePro</span>
          </a>

          <nav className="landing-nav" aria-label="Navigation vitrine">
            <a href="#fonctionnement">Fonctionnement</a>
            <a href="#comparatif">Pourquoi l’e-mail</a>
            <a href="#tarifs">Tarifs</a>
            <a href="#faq">FAQ</a>
          </nav>

          <div className="topbar-actions">
            {isAuthenticated ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigateApp('login')}
              >
                Ouvrir l’application
                <ArrowRight size={14} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onNavigateApp('login')}
                >
                  Connexion
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onNavigateApp('register')}
                >
                  Tester la démo
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="landing-section landing-hero">
          <div className="landing-container">
            <div className="hero-grid">
              <div className="hero-copy">
                <div className="page-kicker">
                  Micro-SaaS B2B local · E-mail uniquement
                </div>
                <h1 className="hero-title">
                  Relancez vos devis et récoltez des avis Google, sans SMS ni
                  usine à gaz.
                </h1>
                <p className="hero-subtitle">
                  Pensé pour les artisans, garages, salons, plombiers et
                  restaurateurs. Saisissez un client en 10 secondes : RelancePro
                  envoie des e-mails sobres aux bonnes échéances et s’arrête dès
                  qu’il répond.
                </p>

                <div className="hero-ctas">
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={() =>
                      onNavigateApp(isAuthenticated ? 'login' : 'register')
                    }
                  >
                    {isAuthenticated
                      ? 'Accéder au tableau de bord'
                      : 'Tester la démo'}
                    <ArrowRight size={15} />
                  </button>
                  <a href="#fonctionnement" className="btn btn-lg">
                    Voir le fonctionnement
                  </a>
                </div>

                <div className="hero-meta mono">
                  <span>J+3 / J+5 devis</span>
                  <span>J+1 / J+7 avis Google</span>
                  <span>Opt-out RGPD inclus</span>
                </div>
              </div>

              {/* Faithful Swiss UI Dashboard Preview */}
              <div
                className="panel hero-preview"
                aria-label="Aperçu du tableau de bord RelancePro"
              >
                <div className="panel-header">
                  <div>
                    <div className="page-kicker" style={{ marginBottom: 2 }}>
                      Aperçu interface · Atelier Dupont
                    </div>
                    <div className="panel-title">Suivis en cours</div>
                  </div>
                  <span className="tag tag-accent">Worker actif</span>
                </div>

                <div className="preview-kpi-strip">
                  <div className="preview-kpi">
                    <div className="kpi-label">Envoyés</div>
                    <div className="preview-kpi-val">48</div>
                  </div>
                  <div className="preview-kpi">
                    <div className="kpi-label">Cliqués / Ouverts</div>
                    <div className="preview-kpi-val">31</div>
                  </div>
                  <div className="preview-kpi">
                    <div className="kpi-label">À relancer</div>
                    <div className="preview-kpi-val">6</div>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="data-table preview-table">
                    <thead>
                      <tr>
                        <th>Client</th>
                        <th>Type</th>
                        <th>Montant</th>
                        <th>Statut</th>
                        <th>Échéance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {DEMO_PREVIEW_ROWS.map((row) => (
                        <tr key={row.email}>
                          <td>
                            <div className="cell-primary">{row.client}</div>
                            <div className="cell-secondary">{row.email}</div>
                          </td>
                          <td>
                            <span className="tag">{row.type}</span>
                          </td>
                          <td className="mono">{row.amount}</td>
                          <td>
                            <span className={row.statusClass}>
                              {row.statusLabel}
                            </span>
                          </td>
                          <td className="mono cell-secondary">{row.next}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Comment ça marche */}
        <section id="fonctionnement" className="landing-section">
          <div className="landing-container">
            <div className="section-head">
              <div className="page-kicker">Fonctionnement</div>
              <h2 className="section-title">
                Trois étapes, aucune relance oubliée.
              </h2>
            </div>

            <div className="steps-grid">
              {STEPS.map((step) => (
                <article key={step.num} className="panel step-card">
                  <div className="step-num mono">{step.num}</div>
                  <h3 className="step-title">{step.title}</h3>
                  <p className="step-body">{step.body}</p>
                  <div className="step-meta mono">{step.meta}</div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Comparatif / Transparence */}
        <section id="comparatif" className="landing-section">
          <div className="landing-container">
            <div className="section-head">
              <div className="page-kicker">Transparence</div>
              <h2 className="section-title">
                Pourquoi uniquement l’e-mail, sans SMS.
              </h2>
              <p className="section-lead">
                Pas de pack de crédits caché, pas de message intrusif sur le
                téléphone personnel de vos clients, et un respect strict du
                droit de désinscription.
              </p>
            </div>

            <div className="panel">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Critère</th>
                      <th>RelancePro (e-mail uniquement)</th>
                      <th>Outils avec relance SMS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.criteria}>
                        <td className="cell-primary">{row.criteria}</td>
                        <td>
                          <span className="compare-good">{row.relancepro}</span>
                        </td>
                        <td className="cell-secondary">{row.smsTools}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* Tarifs */}
        <section id="tarifs" className="landing-section">
          <div className="landing-container">
            <div className="section-head">
              <div className="page-kicker">Tarifs</div>
              <h2 className="section-title">
                Simples, lisibles, sans engagement.
              </h2>
              <p className="section-lead">
                Démarrez gratuitement en auto-hébergement Docker ou utilisez un
                forfait fixe sans coût variable par relance.
              </p>
            </div>

            <div className="pricing-grid">
              {PRICING_TIERS.map((tier) => (
                <article
                  key={tier.name}
                  className={`panel pricing-card ${
                    tier.featured ? 'pricing-featured' : ''
                  }`}
                >
                  <div className="pricing-top">
                    <div className="pricing-head-row">
                      <h3 className="pricing-name">{tier.name}</h3>
                      {tier.featured && (
                        <span className="tag tag-accent">Recommandé</span>
                      )}
                    </div>
                    <div className="pricing-price-row">
                      <span className="pricing-price mono">{tier.price}</span>
                      <span className="cell-secondary mono">{tier.period}</span>
                    </div>
                    <p className="cell-secondary" style={{ margin: '8px 0 0' }}>
                      {tier.subtitle}
                    </p>
                  </div>

                  <ul className="pricing-list">
                    {tier.features.map((feat) => (
                      <li key={feat}>
                        <Check size={14} className="pricing-check" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    className={`btn ${tier.featured ? 'btn-primary' : ''}`}
                    style={{ width: '100%' }}
                    onClick={() =>
                      onNavigateApp(isAuthenticated ? 'login' : tier.mode)
                    }
                  >
                    {tier.cta}
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="landing-section">
          <div className="landing-container">
            <div className="section-head">
              <div className="page-kicker">Questions fréquentes</div>
              <h2 className="section-title">
                Délivrabilité, conformité et données.
              </h2>
            </div>

            <div className="panel faq-list">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.q} className="faq-item">
                    <button
                      type="button"
                      className="faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        size={16}
                        className={`faq-chevron ${isOpen ? 'open' : ''}`}
                      />
                    </button>
                    {isOpen && <div className="faq-answer">{item.a}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container footer-inner">
          <div>
            <div className="brand" style={{ marginBottom: 6 }}>
              <span className="brand-mark">RP</span>
              <span className="brand-name">RelancePro</span>
            </div>
            <div className="cell-secondary">
              Relance de devis &amp; avis Google par e-mail · Auto-hébergeable
              Docker &amp; SQLite
            </div>
          </div>

          <div className="footer-links mono">
            <a
              href="https://github.com/Falous-dev/relancepro"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
            </a>
            <a href="mailto:contact@relancepro.example">
              contact@relancepro.example
            </a>
            <button
              type="button"
              className="link-button mono"
              onClick={() => onNavigateApp('login')}
            >
              Accès /app
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
