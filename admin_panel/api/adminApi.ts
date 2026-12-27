// ============================================================
// Smart Return Ride — Admin Panel
// api/adminApi.ts  — Centralized API service (fetch-based)
// ============================================================

import type {
  AdminNotification,
  AdminUser,
  AnalyticsData,
  AppSettings,
  DashboardStats,
  Driver,
  DriverFilters,
  Passenger,
  PassengerFilters,
  PaginatedResponse,
  Ride,
  RideFilters,
} from '../types';

// ─── Configuration ────────────────────────────────────────
const API_BASE = (typeof process !== 'undefined' && process.env?.REACT_APP_API_URL)
  ? process.env.REACT_APP_API_URL
  : 'http://localhost:4000/api/v1';

// ─── Helpers ──────────────────────────────────────────────
function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('srr_admin_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function buildQuery(params: Record<string, unknown>): string {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return qs ? `?${qs}` : '';
}

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: { ...getAuthHeaders(), ...options.headers },
  });

  if (!res.ok) {
    let body: unknown;
    try { body = await res.json(); } catch { /* ignore */ }
    const message =
      (body as { message?: string })?.message ??
      `Request failed: ${res.status} ${res.statusText}`;
    throw new ApiError(res.status, message, body);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ─── Auth ─────────────────────────────────────────────────
export const authApi = {
  login: (email: string, password: string): Promise<{ token: string; user: AdminUser }> =>
    request('/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: (): Promise<void> =>
    request('/admin/auth/logout', { method: 'POST' }),

  me: (): Promise<AdminUser> =>
    request('/admin/auth/me'),

  refreshToken: (): Promise<{ token: string }> =>
    request('/admin/auth/refresh', { method: 'POST' }),

  changePassword: (currentPassword: string, newPassword: string): Promise<void> =>
    request('/admin/auth/change-password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
};

// ─── Dashboard ────────────────────────────────────────────
export const dashboardApi = {
  getStats: (period: '7d' | '30d' | '90d' = '7d'): Promise<DashboardStats> =>
    request(`/admin/dashboard/stats${buildQuery({ period })}`),

  getNotifications: (): Promise<AdminNotification[]> =>
    request('/admin/notifications'),

  markNotificationRead: (id: string): Promise<void> =>
    request(`/admin/notifications/${id}/read`, { method: 'PATCH' }),

  markAllNotificationsRead: (): Promise<void> =>
    request('/admin/notifications/read-all', { method: 'PATCH' }),
};

// ─── Rides ───────────────────────────────────────────────
export const ridesApi = {
  list: (
    page: number,
    limit: number,
    filters: RideFilters = {},
  ): Promise<PaginatedResponse<Ride>> =>
    request(`/admin/rides${buildQuery({ page, limit, ...filters })}`),

  getById: (id: string): Promise<Ride> =>
    request(`/admin/rides/${id}`),

  updateStatus: (
    id: string,
    status: Ride['status'],
    reason?: string,
  ): Promise<Ride> =>
    request(`/admin/rides/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    }),

  resolveDispute: (
    id: string,
    resolution: 'refund_passenger' | 'pay_driver' | 'split' | 'dismiss',
    note: string,
  ): Promise<Ride> =>
    request(`/admin/rides/${id}/dispute/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolution, note }),
    }),

  export: (filters: RideFilters, format: 'csv' | 'xlsx'): Promise<Blob> =>
    fetch(
      `${API_BASE}/admin/rides/export${buildQuery({ ...filters, format })}`,
      { headers: getAuthHeaders() },
    ).then((r) => {
      if (!r.ok) throw new ApiError(r.status, 'Export failed');
      return r.blob();
    }),
};

// ─── Drivers ─────────────────────────────────────────────
export const driversApi = {
  list: (
    page: number,
    limit: number,
    filters: DriverFilters = {},
  ): Promise<PaginatedResponse<Driver>> =>
    request(`/admin/drivers${buildQuery({ page, limit, ...filters })}`),

  getById: (id: string): Promise<Driver> =>
    request(`/admin/drivers/${id}`),

  updateStatus: (id: string, status: Driver['status'], reason?: string): Promise<Driver> =>
    request(`/admin/drivers/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    }),

  approveDocuments: (id: string): Promise<Driver> =>
    request(`/admin/drivers/${id}/approve-documents`, { method: 'PATCH' }),

  getRides: (
    id: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResponse<Ride>> =>
    request(`/admin/drivers/${id}/rides${buildQuery({ page, limit })}`),

  export: (filters: DriverFilters, format: 'csv' | 'xlsx'): Promise<Blob> =>
    fetch(
      `${API_BASE}/admin/drivers/export${buildQuery({ ...filters, format })}`,
      { headers: getAuthHeaders() },
    ).then((r) => {
      if (!r.ok) throw new ApiError(r.status, 'Export failed');
      return r.blob();
    }),
};

// ─── Passengers ──────────────────────────────────────────
export const passengersApi = {
  list: (
    page: number,
    limit: number,
    filters: PassengerFilters = {},
  ): Promise<PaginatedResponse<Passenger>> =>
    request(`/admin/passengers${buildQuery({ page, limit, ...filters })}`),

  getById: (id: string): Promise<Passenger> =>
    request(`/admin/passengers/${id}`),

  updateStatus: (
    id: string,
    status: Passenger['status'],
    reason?: string,
  ): Promise<Passenger> =>
    request(`/admin/passengers/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    }),

  getRides: (
    id: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResponse<Ride>> =>
    request(`/admin/passengers/${id}/rides${buildQuery({ page, limit })}`),

  export: (filters: PassengerFilters, format: 'csv' | 'xlsx'): Promise<Blob> =>
    fetch(
      `${API_BASE}/admin/passengers/export${buildQuery({ ...filters, format })}`,
      { headers: getAuthHeaders() },
    ).then((r) => {
      if (!r.ok) throw new ApiError(r.status, 'Export failed');
      return r.blob();
    }),
};

// ─── Analytics ───────────────────────────────────────────
export const analyticsApi = {
  getData: (
    dateFrom: string,
    dateTo: string,
    granularity: 'day' | 'week' | 'month' = 'day',
  ): Promise<AnalyticsData> =>
    request(`/admin/analytics${buildQuery({ dateFrom, dateTo, granularity })}`),
};

// ─── Settings ────────────────────────────────────────────
export const settingsApi = {
  get: (): Promise<AppSettings> =>
    request('/admin/settings'),

  update: (settings: Partial<AppSettings>): Promise<AppSettings> =>
    request('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
};

export { ApiError };
