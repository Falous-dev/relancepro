export type TemplateKey =
  | 'review_initial'
  | 'review_reminder'
  | 'quote_reminder_1'
  | 'quote_reminder_2';

export interface DefaultTemplate {
  key: TemplateKey;
  label: string;
  description: string;
  subject: string;
  body: string;
}

export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  {
    key: 'review_initial',
    label: 'Demande d’avis Google (J+1 / J+2)',
    description: 'Premier e-mail envoyé après la prestation.',
    subject: 'Votre avis sur {{enseigne}}',
    body: `Bonjour {{prenom}},

Merci pour votre confiance envers {{enseigne}}.

Si notre intervention vous a donné satisfaction, un court avis sur notre fiche Google nous aide beaucoup :
{{lien_avis}}

Cela prend moins d'une minute et reste très utile pour nos futurs clients.

Bien cordialement,`,
  },
  {
    key: 'review_reminder',
    label: 'Relance avis Google (J+7)',
    description: 'Relance unique envoyée à J+7 si le lien n’a pas été cliqué.',
    subject: 'Petit rappel — votre retour sur {{enseigne}}',
    body: `Bonjour {{prenom}},

Nous nous permettons un unique rappel suite à votre passage chez {{enseigne}}.

Si vous avez un instant, vous pouvez partager votre expérience ici :
{{lien_avis}}

Merci encore pour votre temps.

Bien cordialement,`,
  },
  {
    key: 'quote_reminder_1',
    label: 'Relance devis n°1 (J+3)',
    description: 'Première relance sobre 3 jours après l’envoi du devis.',
    subject: 'Suivi de votre devis — {{enseigne}}',
    body: `Bonjour {{prenom}},

Je reviens vers vous au sujet du devis transmis récemment par {{enseigne}}.

Avez-vous eu l'occasion d'en prendre connaissance ? Je reste à votre disposition pour préciser un point ou ajuster la proposition si besoin.

Bien cordialement,`,
  },
  {
    key: 'quote_reminder_2',
    label: 'Relance devis n°2 (J+5)',
    description: 'Dernière relance 5 jours après le devis, avant clôture.',
    subject: 'Dernier suivi concernant votre devis — {{enseigne}}',
    body: `Bonjour {{prenom}},

Je me permets un dernier message concernant votre devis établi par {{enseigne}}.

Souhaitez-vous que nous planifiions la suite, ou préférez-vous en rester là pour le moment ? Une simple réponse suffit.

Bien cordialement,`,
  },
];
