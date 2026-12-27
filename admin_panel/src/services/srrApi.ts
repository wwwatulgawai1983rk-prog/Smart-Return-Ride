const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:4000/api/v1';

export const WS_BASE =
  (import.meta.env.VITE_WS_URL as string | undefined) || 'ws://localhost:4000/ws';

export function getAdminToken(): string | null {
  return localStorage.getItem('srr_admin_token');
}

export function setAdminToken(token: string | null): void {
  if (token) {
    localStorage.setItem('srr_admin_token', token);
  } else {
    localStorage.removeItem('srr_admin_token');
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAdminToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    setAdminToken(null);
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || `HTTP ${res.status}`);
  }
  return json.data as T;
}

export async function downloadFinanceCsv(): Promise<void> {
  const token = getAdminToken();
  const res = await fetch(`${API_BASE}/admin/finance/export.csv`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Failed to export CSV');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `srr-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export const srrAdminApi = {
  login: (email: string, password: string) =>
    apiFetch<{ access_token: string; admin: { id: string; full_name: string; email: string } }>(
      '/admin/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) }
    ),
  me: () => apiFetch<{ id: string; name: string; email: string }>('/admin/auth/me'),
  getKpis: () => apiFetch<Record<string, unknown>>('/admin/dashboard/kpis'),
  getCustomers: (q = '', isBlocked = '') => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (isBlocked) p.set('is_blocked', isBlocked);
    return apiFetch<Array<Record<string, unknown>>>(`/admin/customers?${p.toString()}`);
  },
  blockCustomer: (id: string, is_blocked: boolean, block_reason?: string) =>
    apiFetch(`/admin/customers/${id}/block`, {
      method: 'POST',
      body: JSON.stringify({ is_blocked, block_reason }),
    }),
  getDrivers: (kycStatus = '', q = '') => {
    const p = new URLSearchParams();
    if (kycStatus) p.set('kyc_status', kycStatus);
    if (q) p.set('q', q);
    return apiFetch<Array<Record<string, unknown>>>(`/admin/drivers?${p.toString()}`);
  },
  verifyDriverKyc: (id: string, status: 'verified' | 'rejected', rejection_reason?: string) =>
    apiFetch(`/admin/drivers/${id}/kyc`, {
      method: 'POST',
      body: JSON.stringify({ status, rejection_reason }),
    }),
  blockDriver: (id: string, is_blocked: boolean, block_reason?: string) =>
    apiFetch(`/admin/drivers/${id}/block`, {
      method: 'POST',
      body: JSON.stringify({ is_blocked, block_reason }),
    }),
  getVehicles: (vehicleType = '', approvalStatus = '') => {
    const p = new URLSearchParams();
    if (vehicleType) p.set('vehicle_type', vehicleType);
    if (approvalStatus) p.set('approval_status', approvalStatus);
    return apiFetch<Array<Record<string, unknown>>>(`/admin/vehicles?${p.toString()}`);
  },
  approveVehicle: (id: string, status: 'verified' | 'rejected', rejection_reason?: string) =>
    apiFetch(`/admin/vehicles/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ status, rejection_reason }),
    }),
  getCategories: () => apiFetch<Array<Record<string, unknown>>>('/admin/vehicle-categories'),
  createCategory: (payload: Record<string, unknown>) =>
    apiFetch('/admin/vehicle-categories', { method: 'POST', body: JSON.stringify(payload) }),
  getTrips: () =>
    apiFetch<{
      passenger_trips: Array<Record<string, unknown>>;
      goods_trips: Array<Record<string, unknown>>;
    }>('/admin/trips'),
  getBookings: (params: Record<string, string> = {}) => {
    const p = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    );
    return apiFetch<Array<Record<string, unknown>>>(`/admin/bookings?${p.toString()}`);
  },
  getLiveMap: () =>
    apiFetch<{ active_trips: Array<Record<string, unknown>> }>('/admin/live-map'),
  getFinanceSummary: () => apiFetch<Record<string, unknown>>('/admin/finance/summary'),
  getPayments: () => apiFetch<Array<Record<string, unknown>>>('/admin/finance/payments'),
  getCommissionRules: () => apiFetch<Array<Record<string, unknown>>>('/admin/commission-rules'),
  updateCommissionRule: (serviceType: 'passenger' | 'goods', payload: Record<string, unknown>) =>
    apiFetch(`/admin/commission-rules/${serviceType}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getSettings: () => apiFetch<Array<{ key: string; value: unknown; description: string }>>('/admin/settings'),
  updateSettings: (payload: Record<string, unknown>) =>
    apiFetch('/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  getComplaints: () => apiFetch<Array<Record<string, unknown>>>('/admin/complaints'),
  updateComplaint: (id: string, payload: Record<string, unknown>) =>
    apiFetch(`/admin/complaints/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getAuditLogs: () => apiFetch<Array<Record<string, unknown>>>('/admin/audit-logs'),
};
