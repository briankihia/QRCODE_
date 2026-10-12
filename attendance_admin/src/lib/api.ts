export function normalizeApiUrl(raw?: string | null): string {
  if (!raw) return '';
  let url = raw.trim().replace(/\/+$/, '');
  if (!url) return '';
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  if (!url.endsWith('/api')) {
    url = `${url}/api`;
  }
  return url;
}

export function getApiBaseUrl(): string {
  const envUrl = (import.meta as any).env?.VITE_API_BASE_URL || (import.meta as any).env?.VITE_BACKEND_URL;
  if (envUrl) {
    return normalizeApiUrl(envUrl);
  }
  // Automatically use live Railway backend when hosted on cloud domain (e.g. Vercel)
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    return 'https://qrcodeattendance-production-bd24.up.railway.app/api';
  }
  return 'http://localhost:8000/api';
}

export const API_BASE_URL = getApiBaseUrl();

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: 'ADMIN' | 'STUDENT' | 'LECTURER';
  is_staff: boolean;
  is_superuser: boolean;
  tenant_type?: 'CAMPUS' | 'ENTERPRISE';
  tenant_name?: string;
}

export function getStoredToken(): string | null {
  return localStorage.getItem('admin_token');
}

export function getStoredUser(): AdminUser | null {
  const userStr = localStorage.getItem('admin_user');
  if (!userStr) return null;
  try {
    return JSON.parse(userStr);
  } catch {
    return null;
  }
}

export function clearAdminAuth(): void {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_refresh');
  localStorage.removeItem('admin_user');
  localStorage.removeItem('admin_tenant');
}

export async function adminFetch(endpoint: string, options: RequestInit = {}) {
  const token = getStoredToken();
  const tenant = localStorage.getItem('admin_tenant');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (tenant) {
    headers['X-Tenant'] = tenant;
  }

  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    clearAdminAuth();
    window.location.reload();
    throw new Error('Session expired. Please log in again.');
  }

  if (response.status === 429) {
    throw new Error('Rate limit exceeded (DRF AdminRateThrottle: 120/min). Please slow down.');
  }

  return response;
}
