import type { FollowupRow } from './scheduler.js';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  if (/[",;\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildFollowupsCsv(rows: FollowupRow[]): string {
  const headers = [
    'ID',
    'Type',
    'Prénom',
    'E-mail',
    'Montant (EUR)',
    'Date de référence',
    'Statut',
    'Relances envoyées',
    'Prochain envoi',
    'Dernier envoi',
    'Ouvert le',
    'Cliqué le',
    'Créé le',
  ];

  const lines = [headers.map(escapeCsvCell).join(';')];

  for (const row of rows) {
    const amountEur =
      row.amount_cents !== null ? (row.amount_cents / 100).toFixed(2) : '';
    lines.push(
      [
        row.id,
        row.type === 'review' ? 'Avis Google' : 'Devis',
        row.first_name,
        row.email,
        amountEur,
        row.reference_date,
        row.status,
        row.step,
        row.next_send_at ?? '',
        row.last_sent_at ?? '',
        row.opened_at ?? '',
        row.clicked_at ?? '',
        row.created_at,
      ]
        .map(escapeCsvCell)
        .join(';')
    );
  }

  // UTF-8 BOM for clean French accent rendering in Excel
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
