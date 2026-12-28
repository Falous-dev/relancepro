import type {
  Account,
  DashboardStats,
  EmailLog,
  EmailTemplate,
  Followup,
  FollowupType,
  PublicTokenInfo,
  TemplateKey,
} from '../types';

const TOKEN_STORAGE_KEY = 'relancepro_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, { ...options, headers });
  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      (data as { error?: string }).error || `Erreur HTTP ${response.status}`
    );
  }
  return data as T;
}

export const api = {
  register(payload: {
    email: string;
    password: string;
    business_name: string;
    google_review_url: string;
    email_signature: string;
    timezone: string;
    review_delay_days: 1 | 2;
  }) {
    return apiRequest<{ token: string; account: Account }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return apiRequest<{ token: string; account: Account }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me() {
    return apiRequest<{ account: Account }>('/api/auth/me');
  },

  updateAccount(payload: {
    business_name: string;
    google_review_url: string;
    email_signature: string;
    timezone: string;
    review_delay_days: 1 | 2;
  }) {
    return apiRequest<{ account: Account }>('/api/auth/account', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  listFollowups(filters?: { type?: string; status?: string; q?: string }) {
    const params = new URLSearchParams();
    if (filters?.type && filters.type !== 'all') params.set('type', filters.type);
    if (filters?.status && filters.status !== 'all')
      params.set('status', filters.status);
    if (filters?.q) params.set('q', filters.q);
    const qs = params.toString();
    return apiRequest<{ followups: Followup[]; stats: DashboardStats }>(
      `/api/followups${qs ? `?${qs}` : ''}`
    );
  },

  createFollowup(payload: {
    type: FollowupType;
    first_name: string;
    email: string;
    amount?: number | null;
    reference_date?: string;
  }) {
    return apiRequest<{ followup: Followup }>('/api/followups', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateFollowupStatus(
    id: string,
    status: 'accepted' | 'refused' | 'stopped'
  ) {
    return apiRequest<{ followup: Followup }>(`/api/followups/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  deleteFollowup(id: string) {
    return apiRequest<void>(`/api/followups/${id}`, { method: 'DELETE' });
  },

  runWorker() {
    return apiRequest<{
      summary: {
        processed: number;
        sent: number;
        skippedUnsubscribed: number;
        skippedClicked: number;
        failed: number;
      };
    }>('/api/followups/run-worker', { method: 'POST' });
  },

  listLogs() {
    return apiRequest<{ logs: EmailLog[] }>('/api/followups/logs');
  },

  async downloadCsv(): Promise<void> {
    const token = getStoredToken();
    const res = await fetch('/api/followups/export.csv', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error('Impossible d’exporter le fichier CSV.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relancepro-suivis-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  listTemplates() {
    return apiRequest<{ templates: EmailTemplate[] }>('/api/templates');
  },

  updateTemplate(key: TemplateKey, payload: { subject: string; body: string }) {
    return apiRequest<{ template: EmailTemplate }>(`/api/templates/${key}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  resetTemplate(key: TemplateKey) {
    return apiRequest<{ template: EmailTemplate }>(
      `/api/templates/${key}/reset`,
      { method: 'POST' }
    );
  },

  getPublicToken(token: string) {
    return apiRequest<PublicTokenInfo>(`/api/public/token/${token}`);
  },

  unsubscribe(token: string) {
    return apiRequest<{ unsubscribed: boolean; message: string }>(
      `/api/public/unsubscribe/${token}`,
      { method: 'POST' }
    );
  },

  confirm(token: string, decision: 'accepted' | 'refused' | 'acknowledged') {
    return apiRequest<{ confirmed: boolean; status: string; message: string }>(
      `/api/public/confirm/${token}`,
      {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }
    );
  },
};
