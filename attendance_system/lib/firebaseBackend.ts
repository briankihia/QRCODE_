import { Capacitor } from '@capacitor/core';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { firebaseConfig, isFirebaseConfigured } from './firebaseConfig';

const RAILWAY_URL = 'https://qrcodeattendance-production-bd24.up.railway.app';
const envApiUrl = process.env.NEXT_PUBLIC_API_URL;
const DEFAULT_FALLBACK_URL = (envApiUrl && !envApiUrl.includes('localhost:8000') && !envApiUrl.includes('127.0.0.1:8000'))
  ? envApiUrl
  : RAILWAY_URL;

let cachedBaseUrl: string | null = null;
let resolvePromise: Promise<string> | null = null;
let firebaseAppInstance: FirebaseApp | null = null;

/**
 * Returns true if the application is running inside a native mobile APK container (Capacitor).
 */
export function isApkPlatform(): boolean {
  if (typeof window === 'undefined') return false;
  return Capacitor.isNativePlatform() || Capacitor.getPlatform() === 'android';
}

/**
 * Initializes or retrieves the Firebase app singleton.
 */
function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) {
    console.warn('[Firebase Backend] Firebase credentials are not fully configured yet.');
    return null;
  }

  if (firebaseAppInstance) return firebaseAppInstance;

  const existingApps = getApps();
  if (existingApps.length > 0) {
    firebaseAppInstance = getApp();
  } else {
    firebaseAppInstance = initializeApp(firebaseConfig);
  }
  return firebaseAppInstance;
}

/**
 * Cleans and standardizes the backend URL.
 */
function sanitizeUrl(rawUrl: string): string {
  let url = rawUrl.trim().replace(/\/+$/, '');
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  return url;
}

/**
 * Query Firebase Remote Config for 'backend_url', 'api_url', or 'api_base_url'.
 */
async function fetchFromRemoteConfig(app: FirebaseApp): Promise<string | null> {
  try {
    const { isSupported, getRemoteConfig, fetchAndActivate, getString } = await import('firebase/remote-config');
    const supported = await isSupported();
    if (!supported) {
      console.log('[Firebase Backend] Remote Config not supported in this environment');
      return null;
    }

    const rc = getRemoteConfig(app);
    // Setting minimumFetchInterval to 0 allows immediate propagation of changes made in Firebase Console
    rc.settings.minimumFetchIntervalMillis = 0;
    rc.settings.fetchTimeoutMillis = 6000;

    await fetchAndActivate(rc);

    const backendUrl =
      getString(rc, 'backend_url') ||
      getString(rc, 'api_url') ||
      getString(rc, 'api_base_url');

    if (backendUrl && backendUrl.trim().length > 0) {
      console.log('[Firebase Backend] Retrieved backend URL from Remote Config:', backendUrl);
      return sanitizeUrl(backendUrl);
    }
  } catch (err) {
    console.warn('[Firebase Backend] Remote Config fetch attempt failed:', err);
  }
  return null;
}

/**
 * Fallback: Query Firebase Cloud Firestore at doc `config/backend`.
 * Expected document shape: { url: "..." } or { backend_url: "..." }
 */
async function fetchFromFirestore(app: FirebaseApp): Promise<string | null> {
  try {
    const { getFirestore, doc, getDoc } = await import('firebase/firestore');
    const db = getFirestore(app);
    const docRef = doc(db, 'config', 'backend');
    const snapshot = await getDoc(docRef);

    if (snapshot.exists()) {
      const data = snapshot.data();
      const backendUrl = data.backend_url || data.url || data.api_url;
      if (backendUrl && typeof backendUrl === 'string') {
        console.log('[Firebase Backend] Retrieved backend URL from Firestore:', backendUrl);
        return sanitizeUrl(backendUrl);
      }
    }
  } catch (err) {
    console.warn('[Firebase Backend] Firestore fetch attempt failed:', err);
  }
  return null;
}

/**
 * Fallback: Query Firebase Realtime Database at `/backend_url` or `/config/backend_url`.
 */
async function fetchFromRealtimeDatabase(app: FirebaseApp): Promise<string | null> {
  // Fast REST probe
  try {
    const rtdbUrl = firebaseConfig.databaseURL || `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`;
    const res = await fetch(`${rtdbUrl}/backend_url.json`);
    if (res.ok) {
      const val = await res.json();
      if (typeof val === 'string' && val.trim().length > 0) {
        console.log('[Firebase Backend] Retrieved backend URL from RTDB REST:', val);
        return sanitizeUrl(val);
      }
    }
  } catch (_e) {
    // Continue to SDK
  }

  try {
    const { getDatabase, ref, get } = await import('firebase/database');
    const db = getDatabase(app);
    
    // Check /backend_url first
    let snapshot = await get(ref(db, 'backend_url'));
    if (!snapshot.exists()) {
      // Check /config/backend_url
      snapshot = await get(ref(db, 'config/backend_url'));
    }

    if (snapshot.exists()) {
      const val = snapshot.val();
      if (typeof val === 'string' && val.trim().length > 0) {
        console.log('[Firebase Backend] Retrieved backend URL from Realtime Database:', val);
        return sanitizeUrl(val);
      }
    }
  } catch (err) {
    console.warn('[Firebase Backend] Realtime Database fetch attempt failed:', err);
  }
  return null;
}

/**
 * Main resolution function: queries Firebase services in order of priority.
 */
async function resolveBackendFromFirebase(): Promise<string | null> {
  const app = getFirebaseApp();
  if (!app) return null;

  // 1. Try Firebase Remote Config (Primary Firebase Console feature)
  const rcUrl = await fetchFromRemoteConfig(app);
  if (rcUrl) return rcUrl;

  // 2. Try Firestore fallback
  const fsUrl = await fetchFromFirestore(app);
  if (fsUrl) return fsUrl;

  // 3. Try Realtime Database fallback
  const rtdbUrl = await fetchFromRealtimeDatabase(app);
  if (rtdbUrl) return rtdbUrl;

  return null;
}

/**
 * Synchronous getter for the currently resolved API base URL.
 * Checks memory cache -> localStorage ('api_base_url') -> DEFAULT_FALLBACK_URL.
 */
export function getResolvedApiBaseUrl(): string {
  if (cachedBaseUrl && !cachedBaseUrl.includes('localhost:8000') && !cachedBaseUrl.includes('127.0.0.1:8000')) {
    return cachedBaseUrl;
  }

  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('api_base_url');
    // Clear out stale localhost:8000 so the app connects to the hosted Railway production backend
    if (stored && (stored.includes('localhost:8000') || stored.includes('127.0.0.1:8000'))) {
      localStorage.removeItem('api_base_url');
      localStorage.removeItem('firebase_backend_resolved');
    } else if (stored && stored.trim().length > 0) {
      cachedBaseUrl = stored.replace(/\/+$/, '');
      return cachedBaseUrl;
    }
  }

  cachedBaseUrl = DEFAULT_FALLBACK_URL.replace(/\/+$/, '');
  return cachedBaseUrl;
}

/**
 * Ensures the backend URL is fetched from Firebase (used by APK before API calls).
 * Thread-safe with singleton promise so concurrent calls don't duplicate network requests.
 */
export async function ensureFirebaseBackend(): Promise<string> {
  // If not running as APK and not forced, return standard URL
  if (!isApkPlatform() && !process.env.NEXT_PUBLIC_FORCE_FIREBASE) {
    return getResolvedApiBaseUrl();
  }

  // If already resolving, wait for existing promise
  if (resolvePromise) {
    return resolvePromise;
  }

  resolvePromise = (async () => {
    try {
      console.log('[Firebase Backend] Resolving backend URL for APK...');
      const resolved = await resolveBackendFromFirebase();

      if (resolved) {
        console.log(`[Firebase Backend] APK targeted backend updated to: ${resolved}`);
        cachedBaseUrl = resolved;
        if (typeof window !== 'undefined') {
          localStorage.setItem('api_base_url', resolved);
          localStorage.setItem('firebase_backend_resolved', resolved);
          localStorage.setItem('firebase_backend_timestamp', Date.now().toString());
        }
        return resolved;
      }
    } catch (err) {
      console.error('[Firebase Backend] Error while resolving backend URL:', err);
    } finally {
      resolvePromise = null;
    }

    // If resolution returned null or failed, use current cached or default
    return getResolvedApiBaseUrl();
  })();

  return resolvePromise;
}

/**
 * Explicitly forces a fresh fetch from Firebase Console (used by manual refresh HUD).
 */
export async function refreshFirebaseBackend(): Promise<string> {
  resolvePromise = null;
  const app = getFirebaseApp();
  if (!app) {
    throw new Error('Firebase configuration missing. Please check .env or firebaseConfig.ts');
  }

  const resolved = await resolveBackendFromFirebase();
  if (resolved) {
    cachedBaseUrl = resolved;
    if (typeof window !== 'undefined') {
      localStorage.setItem('api_base_url', resolved);
      localStorage.setItem('firebase_backend_resolved', resolved);
      localStorage.setItem('firebase_backend_timestamp', Date.now().toString());
    }
    return resolved;
  }

  throw new Error('No backend URL found in Firebase Remote Config, Firestore, or Realtime Database');
}
