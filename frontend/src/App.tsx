import { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  LayoutDashboard,
  LogOut,
  Play,
  Settings,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api/client';
import { AccountSettings } from './components/AccountSettings';
import { AuthView } from './components/AuthView';
import { FollowupForm } from './components/FollowupForm';
import { FollowupTable } from './components/FollowupTable';
import { LandingPage } from './components/LandingPage';
import { PublicPage } from './components/PublicPage';
import { TemplateEditor } from './components/TemplateEditor';
import type { Account, DashboardStats, Followup } from './types';

type Tab = 'dashboard' | 'templates' | 'settings';

function parsePublicRoute(pathname: string): {
  mode: 'unsubscribe' | 'confirm';
  token: string;
} | null {
  const unsub = pathname.match(/^\/p\/unsubscribe\/([^/]+)$/);
  if (unsub) return { mode: 'unsubscribe', token: unsub[1] };

  const confirm = pathname.match(/^\/p\/confirm\/([^/]+)$/);
  if (confirm) return { mode: 'confirm', token: confirm[1] };

  return null;
}

function getInitialAuthMode(search: string): 'login' | 'register' {
  const params = new URLSearchParams(search);
  return params.get('mode') === 'register' ? 'register' : 'login';
}

export function App() {
  const [pathname, setPathname] = useState(window.location.pathname);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>(
    () => getInitialAuthMode(window.location.search)
  );

  const publicRoute = parsePublicRoute(pathname);
  const isAppRoute = pathname === '/app' || pathname.startsWith('/app/');

  const [account, setAccount] = useState<Account | null>(null);
  const [authLoading, setAuthLoading] = useState(!publicRoute);
  const [tab, setTab] = useState<Tab>('dashboard');

  const [followups, setFollowups] = useState<Followup[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    sent: 0,
    engaged: 0,
    to_follow_up: 0,
    total: 0,
  });

  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [workerNotice, setWorkerNotice] = useState<string | null>(null);
  const [runningWorker, setRunningWorker] = useState(false);

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to);
    const url = new URL(to, window.location.origin);
    setPathname(url.pathname);
    setAuthInitialMode(getInitialAuthMode(url.search));
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
      setAuthInitialMode(getInitialAuthMode(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.listFollowups({
        type: typeFilter,
        status: statusFilter,
        q: search,
      });
      setFollowups(res.followups);
      setStats(res.stats);
    } catch {
      // Handled silently on transient filter errors
    }
  }, [typeFilter, statusFilter, search]);

  useEffect(() => {
    if (publicRoute) return;
    if (!getStoredToken()) {
      setAuthLoading(false);
      return;
    }

    api
      .me()
      .then((res) => setAccount(res.account))
      .catch(() => setStoredToken(null))
      .finally(() => setAuthLoading(false));
  }, [publicRoute]);

  useEffect(() => {
    if (account && isAppRoute && tab === 'dashboard') {
      loadDashboard();
    }
  }, [account, isAppRoute, tab, loadDashboard]);

  if (publicRoute) {
    return <PublicPage mode={publicRoute.mode} token={publicRoute.token} />;
  }

  if (!isAppRoute) {
    return (
      <LandingPage
        isAuthenticated={Boolean(account)}
        onNavigateApp={(mode = 'login') =>
          navigate(mode === 'register' ? '/app?mode=register' : '/app')
        }
      />
    );
  }

  if (authLoading) {
    return (
      <div className="centered-page">
        <div className="cell-secondary mono">Initialisation...</div>
      </div>
    );
  }

  if (!account) {
    return (
      <AuthView
        key={authInitialMode}
        initialMode={authInitialMode}
        onAuthenticated={setAccount}
        onBackHome={() => navigate('/')}
      />
    );
  }

  async function handleAction(
    id: string,
    status: 'accepted' | 'refused' | 'stopped'
  ) {
    setBusyId(id);
    try {
      await api.updateFollowupStatus(id, status);
      await loadDashboard();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRunWorker() {
    setRunningWorker(true);
    setWorkerNotice(null);
    try {
      const res = await api.runWorker();
      const { processed, sent, failed } = res.summary;
      setWorkerNotice(
        `Worker exécuté : ${processed} échéance(s) traitée(s), ${sent} e-mail(s) envoyé(s)${
          failed > 0 ? `, ${failed} échec(s)` : ''
        }.`
      );
      await loadDashboard();
    } catch (err) {
      setWorkerNotice(
        err instanceof Error ? err.message : 'Erreur lors du traitement.'
      );
    } finally {
      setRunningWorker(false);
    }
  }

  function handleLogout() {
    setStoredToken(null);
    setAccount(null);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand"
            onClick={() => navigate('/')}
            style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
            title="Voir la page vitrine"
          >
            <span className="brand-mark">RP</span>
            <span className="brand-name">RelancePro</span>
            <span className="brand-sub">{account.business_name}</span>
          </button>

          <nav className="nav-tabs" aria-label="Navigation principale">
            <button
              type="button"
              className={`nav-tab ${tab === 'dashboard' ? 'active' : ''}`}
              onClick={() => setTab('dashboard')}
            >
              <LayoutDashboard size={15} />
              Tableau de bord
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'templates' ? 'active' : ''}`}
              onClick={() => setTab('templates')}
            >
              <FileText size={15} />
              Modèles e-mail
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'settings' ? 'active' : ''}`}
              onClick={() => setTab('settings')}
            >
              <Settings size={15} />
              Compte
            </button>
          </nav>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleLogout}
              title="Déconnexion"
            >
              <LogOut size={14} />
              Quitter
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {tab === 'dashboard' && (
          <>
            <div className="page-header">
              <div>
                <div className="page-kicker">Tableau de bord</div>
                <h1 className="page-title">Relances devis &amp; avis Google</h1>
              </div>
              <div className="page-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={runningWorker}
                  onClick={handleRunWorker}
                >
                  <Play size={14} />
                  {runningWorker
                    ? 'Exécution...'
                    : 'Traiter les relances dues'}
                </button>
              </div>
            </div>

            {workerNotice && (
              <div className="alert alert-info">{workerNotice}</div>
            )}

            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">E-mails envoyés</div>
                <div className="kpi-value">{stats.sent}</div>
                <div className="kpi-note">Total des relances expédiées</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Cliqués / Ouverts</div>
                <div className="kpi-value">{stats.engaged}</div>
                <div className="kpi-note">Suivis avec ouverture ou clic</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">À relancer</div>
                <div className="kpi-value">{stats.to_follow_up}</div>
                <div className="kpi-note">Échéances actives planifiées</div>
              </div>
            </div>

            <div className="dashboard-grid">
              <FollowupForm
                reviewDelayDays={account.review_delay_days}
                onCreated={loadDashboard}
              />

              <FollowupTable
                followups={followups}
                typeFilter={typeFilter}
                statusFilter={statusFilter}
                search={search}
                onTypeFilterChange={setTypeFilter}
                onStatusFilterChange={setStatusFilter}
                onSearchChange={setSearch}
                onAction={handleAction}
                onExportCsv={() => api.downloadCsv()}
                busyId={busyId}
              />
            </div>
          </>
        )}

        {tab === 'templates' && (
          <>
            <div className="page-header">
              <div>
                <div className="page-kicker">Configuration</div>
                <h1 className="page-title">Modèles d’e-mails sobres (FR)</h1>
              </div>
            </div>
            <TemplateEditor account={account} />
          </>
        )}

        {tab === 'settings' && (
          <>
            <div className="page-header">
              <div>
                <div className="page-kicker">Compte commerce</div>
                <h1 className="page-title">Identité &amp; journal d’envoi</h1>
              </div>
            </div>
            <AccountSettings account={account} onUpdated={setAccount} />
          </>
        )}
      </main>
    </div>
  );
}
