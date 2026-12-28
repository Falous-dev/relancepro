import { Download } from 'lucide-react';
import type { Followup, FollowupStatus } from '../types';

interface FollowupTableProps {
  followups: Followup[];
  typeFilter: string;
  statusFilter: string;
  search: string;
  onTypeFilterChange: (v: string) => void;
  onStatusFilterChange: (v: string) => void;
  onSearchChange: (v: string) => void;
  onAction: (id: string, status: 'accepted' | 'refused' | 'stopped') => void;
  onExportCsv: () => void;
  busyId: string | null;
}

const STATUS_LABELS: Record<
  FollowupStatus,
  { label: string; className: string }
> = {
  pending: { label: 'Planifié', className: 'tag' },
  sent: { label: 'Envoyé', className: 'tag tag-accent' },
  accepted: { label: 'Accepté', className: 'tag tag-success' },
  refused: { label: 'Refusé', className: 'tag tag-danger' },
  stopped: { label: 'Arrêté', className: 'tag' },
  unsubscribed: { label: 'Désinscrit', className: 'tag tag-warning' },
  completed: { label: 'Terminé', className: 'tag' },
};

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  });
}

function formatAmount(cents: number | null): string {
  if (cents === null || cents === undefined) return '—';
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(cents / 100);
}

export function FollowupTable({
  followups,
  typeFilter,
  statusFilter,
  search,
  onTypeFilterChange,
  onStatusFilterChange,
  onSearchChange,
  onAction,
  onExportCsv,
  busyId,
}: FollowupTableProps) {
  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="panel-title">Suivis clients</h2>
        <button type="button" className="btn btn-sm" onClick={onExportCsv}>
          <Download size={14} />
          Export CSV
        </button>
      </div>

      <div className="filter-bar">
        <div className="filter-group">
          <input
            type="search"
            className="input filter-input"
            placeholder="Rechercher prénom ou e-mail..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          <select
            className="select filter-select"
            value={typeFilter}
            onChange={(e) => onTypeFilterChange(e.target.value)}
            aria-label="Filtrer par type"
          >
            <option value="all">Tous les types</option>
            <option value="quote">Devis</option>
            <option value="review">Avis Google</option>
          </select>
          <select
            className="select filter-select"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            aria-label="Filtrer par statut"
          >
            <option value="all">Tous les statuts</option>
            <option value="pending">Planifié</option>
            <option value="sent">Envoyé</option>
            <option value="accepted">Accepté</option>
            <option value="refused">Refusé</option>
            <option value="stopped">Arrêté</option>
            <option value="unsubscribed">Désinscrit</option>
            <option value="completed">Terminé</option>
          </select>
        </div>
        <span className="mono cell-secondary">
          {followups.length} ligne{followups.length > 1 ? 's' : ''}
        </span>
      </div>

      <div className="table-wrap">
        {followups.length === 0 ? (
          <div className="empty-state">
            Aucun suivi ne correspond aux filtres sélectionnés.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Client</th>
                <th>Type</th>
                <th>Montant</th>
                <th>Statut</th>
                <th>Prochain envoi</th>
                <th>Engagement</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {followups.map((item) => {
                const statusInfo = STATUS_LABELS[item.status];
                const isActive =
                  item.status === 'pending' || item.status === 'sent';
                const isBusy = busyId === item.id;

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="cell-primary">{item.first_name}</div>
                      <div className="cell-secondary">{item.email}</div>
                    </td>
                    <td>
                      <span className="tag">
                        {item.type === 'quote' ? 'Devis' : 'Avis Google'}
                      </span>
                      <div className="cell-secondary mono" style={{ marginTop: 3 }}>
                        Etape {item.step}/2
                      </div>
                    </td>
                    <td className="mono">{formatAmount(item.amount_cents)}</td>
                    <td>
                      <span className={statusInfo.className}>
                        {statusInfo.label}
                      </span>
                    </td>
                    <td className="mono">
                      <div>{formatShortDate(item.next_send_at)}</div>
                      <div className="cell-secondary">
                        Réf. {item.reference_date}
                      </div>
                    </td>
                    <td className="cell-secondary mono">
                      {item.clicked_at
                        ? 'Cliqué'
                        : item.opened_at
                        ? 'Ouvert'
                        : '—'}
                    </td>
                    <td>
                      {isActive ? (
                        <div className="row-actions">
                          {item.type === 'quote' && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={isBusy}
                                onClick={() => onAction(item.id, 'accepted')}
                              >
                                Accepté
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={isBusy}
                                onClick={() => onAction(item.id, 'refused')}
                              >
                                Refusé
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            disabled={isBusy}
                            onClick={() => onAction(item.id, 'stopped')}
                          >
                            Stop
                          </button>
                        </div>
                      ) : (
                        <span className="cell-secondary">Clos</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
