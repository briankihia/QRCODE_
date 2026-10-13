import { getResolvedApiBaseUrl, ensureFirebaseBackend, isApkPlatform } from './firebaseBackend';

const DEFAULT_API_URL = 'https://qrcodeattendance-production-bd24.up.railway.app';

export function getApiBaseUrl(): string {
  return getResolvedApiBaseUrl();
}

interface RequestOptions extends RequestInit {
  token?: string;
}

export function getSocketUrl(endpoint: string): string {
  const baseUrl = getApiBaseUrl();
  const protocol = baseUrl.startsWith('https') ? 'wss' : 'ws';
  const host = baseUrl.replace(/^https?:\/\//, '');
  return `${protocol}://${host}${endpoint}`;
}

export async function apiRequest<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { token, headers, ...customConfig } = options;

  // On APK platform, ensure the backend URL has been resolved from Firebase
  if (isApkPlatform() || process.env.NEXT_PUBLIC_FORCE_FIREBASE) {
    await ensureFirebaseBackend();
  }

  const config: RequestInit = {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
      ...(token
        ? { Authorization: `Bearer ${token}` }
        : (typeof window !== 'undefined' && localStorage.getItem('auth_token'))
          ? { Authorization: `Bearer ${localStorage.getItem('auth_token')}` }
          : {}
      ),
      ...headers,
    },
    ...customConfig,
  };

  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${endpoint}`;
  console.log(`[API] Requesting: ${url}`, config);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    let response = await fetch(url, {
      ...config,
      signal: customConfig.signal || controller.signal,
    });
    clearTimeout(timeoutId);
    console.log(`[API] Response Status: ${response.status}`);

    if (response.status === 401 && typeof window !== 'undefined') {
      const storedRefresh = localStorage.getItem('auth_refresh');
      // Attempt silent JWT token refresh if a refresh token exists and we are not currently trying to refresh or log in
      if (storedRefresh && endpoint !== endpoints.refresh && endpoint !== endpoints.login) {
        console.log('[API] 401 Unauthorized. Attempting automatic JWT token refresh...');
        try {
          const refreshRes = await fetch(`${baseUrl}${endpoints.refresh}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ refresh: storedRefresh }),
          });

          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            const newAccessToken = refreshData.access;
            console.log('[API] Automatic JWT token refresh succeeded!');
            localStorage.setItem('auth_token', newAccessToken);

            // Re-build config and retry original request with the new access token
            const retriedConfig = {
              ...config,
              headers: {
                ...config.headers,
                Authorization: `Bearer ${newAccessToken}`,
              },
            };
            response = await fetch(url, retriedConfig);
            console.log(`[API] Retried Response Status: ${response.status}`);
          }
        } catch (refreshErr) {
          console.error('[API] Automatic JWT token refresh failed:', refreshErr);
        }
      }

      // If response is still 401, clear credentials and redirect to login
      if (response.status === 401) {
        console.warn('[API] Token expired or invalid. Clearing session and redirecting.');
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_refresh');
        localStorage.removeItem('auth_user');
        window.location.href = '/login';
        throw new Error('Session expired. Please log in again.');
      }
    }

    let data;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
      console.log('[API] Response Data:', data);
    } else {
      // If not JSON, probably an HTML error page (404/500)
      const text = await response.text();
      console.error('[API] Response Text (Non-JSON):', text);
      try {
        data = JSON.parse(text); // Try parsing anyway just in case
      } catch (e) {
        throw new Error(`API Error (${response.status}): ${text.slice(0, 100)}...`);
      }
    }

    if (!response.ok) {
      console.error('[API] Request Failed:', data);
      throw new Error(data.detail || data.message || JSON.stringify(data) || 'API Request Failed');
    }

    return data;
  } catch (error: any) {
    clearTimeout(timeoutId);
    console.error('[API] Network or Parsing Error:', error);
    if (error?.name === 'AbortError') {
      throw new Error('Connection timed out. Please check your internet connection.');
    }
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new Error('Unable to connect to server. Please check your network connection.');
    }
    throw error;
  }
}

export const endpoints = {
  // Auth
  register: '/api/auth/register/',
  login: '/api/auth/login/',
  refresh: '/api/auth/refresh/',
  profile: '/api/auth/profile/',

  // Onboarding & Admin
  onboardingStudent: '/api/onboarding/student/',
  onboardingLecturer: '/api/onboarding/lecturer/',
  coursesList: '/api/courses/list/',
  unitsList: '/api/units/list/',
  adminCourses: '/api/admin/courses/',
  adminUnits: '/api/admin/units/',
  adminStudents: '/api/admin/students/',
  adminLecturers: '/api/admin/lecturers/',
  adminSessions: '/api/admin/sessions/',
  adminAnalytics: '/api/admin/analytics/',
  adminRisk: '/api/admin/risk/',
  adminSecurity: '/api/admin/security/',
  adminResetDevice: '/api/admin/reset-device/',
  adminROI: (wage?: number, mins?: number) => `/api/admin/roi/?hourly_wage=${wage || 35}&roll_call_minutes=${mins || 10}`,
  adminAsk: '/api/admin/ask/',
  studentAnalytics: '/api/student/analytics/',

  // Lecture
  startSession: '/api/sessions/start/',
  endSession: '/api/sessions/end/',
  scanStudent: '/api/attendance/scan/',
  verifyQR: '/api/qr/verify/',
  getStats: (sessionId: number) => `/api/sessions/${sessionId}/stats/`,
  exportPDF: (sessionId: number) => `/api/sessions/${sessionId}/export-pdf/`,

  // Student & Signature
  generateQR: '/api/qr/generate/',
  biometricChallenge: '/api/biometric/challenge/',
  biometricVerify: '/api/biometric/verify/',
  faceRegister: '/api/biometric/face-register/',
  faceVerify: '/api/biometric/face-verify/',
  biometricStatus: '/api/student/biometric-status/',
  submitSignature: '/api/attendance/signature/',
  offlineBatchSync: '/api/attendance/offline-batch-sync/',

  // Registration
  registerBiometricChallenge: '/api/biometric/register/challenge/',
  registerBiometricVerify: '/api/biometric/register/verify/',

  // History
  lecturerSessions: '/api/lecturer/sessions/',
  lecturerSessionDetails: (sessionId: number) => `/api/lecturer/sessions/${sessionId}/details/`,
};

// WebAuthn Types
export interface PublicKeyCredentialCreationOptionsJSON {
  challenge: string;
  rp: { name: string; id: string };
  user: {
    id: string;
    name: string;
    displayName: string;
  };
  pubKeyCredParams: { type: string; alg: number }[];
  timeout?: number;
  attestation?: string;
  authenticatorSelection?: {
    authenticatorAttachment?: string;
    requireResidentKey?: boolean;
    userVerification?: string;
  };
}

