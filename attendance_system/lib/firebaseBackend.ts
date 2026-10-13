import { Capacitor } from '@capacitor/core';

export const RAILWAY_PRODUCTION_URL = 'https://qrcodeattendance-production-bd24.up.railway.app';

let cachedBaseUrl: string = RAILWAY_PRODUCTION_URL;

/**
 * Returns true if the application is running inside a native mobile APK container (Capacitor).
 */
export function isApkPlatform(): boolean {
  if (typeof window === 'undefined') return false;
  return Capacitor.isNativePlatform() || Capacitor.getPlatform() === 'android';
}

/**
 * Returns the production Railway backend URL.
 * Proactively clears out stale localhost / ngrok URLs from previous sessions.
 */
export function getResolvedApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('api_base_url');
    // If stored contains localhost, ngrok, or isn't a valid production URL, reset to Railway production
    if (!stored || stored.includes('localhost') || stored.includes('127.0.0.1') || stored.includes('ngrok')) {
      localStorage.setItem('api_base_url', RAILWAY_PRODUCTION_URL);
      cachedBaseUrl = RAILWAY_PRODUCTION_URL;
    } else {
      cachedBaseUrl = stored.replace(/\/+$/, '');
    }
  }
  return cachedBaseUrl || RAILWAY_PRODUCTION_URL;
}

/**
 * Ensures backend URL is ready.
 * Directly resolves to the live Railway production backend without blocking network operations.
 */
export async function ensureFirebaseBackend(): Promise<string> {
  const url = getResolvedApiBaseUrl();
  return Promise.resolve(url);
}

/**
 * Refreshes backend URL to the live Railway production endpoint.
 */
export async function refreshFirebaseBackend(): Promise<string> {
  if (typeof window !== 'undefined') {
    localStorage.setItem('api_base_url', RAILWAY_PRODUCTION_URL);
  }
  cachedBaseUrl = RAILWAY_PRODUCTION_URL;
  return Promise.resolve(RAILWAY_PRODUCTION_URL);
}
