import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, User, AlertCircle, ArrowRight, Building2, Globe, Settings2, CheckCircle2 } from 'lucide-react';
import { AdminUser, getApiBaseUrl, setApiBaseUrl } from '../lib/api';

interface LoginProps {
  onLoginSuccess: (user: AdminUser) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('password123');
  const [tenantSubdomain, setTenantSubdomain] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Server URL configuration
  const [serverUrl, setServerUrl] = useState<string>(() => {
    return getApiBaseUrl().replace(/\/api\/?$/, '');
  });
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [isHosted, setIsHosted] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isRemote = window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
      setIsHosted(isRemote);
      const current = getApiBaseUrl();
      if (isRemote && current.includes('localhost')) {
        setShowServerConfig(true);
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // Save custom server URL if configured
      if (serverUrl.trim()) {
        setApiBaseUrl(serverUrl.trim());
      }
      const base = getApiBaseUrl();

      if (isHosted && base.includes('localhost') && !serverUrl.trim()) {
        setShowServerConfig(true);
        throw new Error('This admin console is hosted online and cannot reach localhost:8000. Please enter your Railway backend URL below (e.g. https://your-backend.up.railway.app).');
      }

      const res = await fetch(`${base}/auth/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Invalid username or password');
      }

      const data = await res.json();
      localStorage.setItem('admin_token', data.access);
      localStorage.setItem('admin_refresh', data.refresh);

      // Verify user permissions
      const profileRes = await fetch(`${base}/auth/profile/`, {
        headers: { 'Authorization': `Bearer ${data.access}` }
      });

      if (!profileRes.ok) {
        throw new Error('Unable to verify administrative credentials');
      }

      const profile = await profileRes.json();
      const isAdmin = profile.role === 'ADMIN' || profile.is_staff || profile.is_superuser;

      if (!isAdmin) {
        localStorage.clear();
        throw new Error('Access denied (HTTP 403 Forbidden). The Admin Dashboard is restricted to staff & superusers. Regular students and lecturers must use the mobile application.');
      }

      const adminUser: AdminUser = {
        id: profile.id,
        username: profile.username,
        email: profile.email,
        first_name: profile.first_name || '',
        last_name: profile.last_name || '',
        role: profile.role,
        is_staff: Boolean(profile.is_staff || profile.role === 'ADMIN'),
        is_superuser: Boolean(profile.is_superuser),
        tenant_type: tenantSubdomain.includes('corp') || tenantSubdomain.includes('enter') ? 'ENTERPRISE' : 'CAMPUS',
        tenant_name: tenantSubdomain ? `${tenantSubdomain.toUpperCase()} Institution` : undefined
      };

      localStorage.setItem('admin_user', JSON.stringify(adminUser));
      if (tenantSubdomain) {
        localStorage.setItem('admin_tenant', tenantSubdomain);
      } else {
        localStorage.removeItem('admin_tenant');
      }

      onLoginSuccess(adminUser);
    } catch (err: any) {
      const isNetworkFail = err.name === 'TypeError' || err.message?.includes('Failed to fetch') || err.message?.includes('NetworkError');
      if (isNetworkFail) {
        setShowServerConfig(true);
        setError(`Cannot reach backend at "${getApiBaseUrl()}". Make sure your Railway backend URL is set below, the Railway service is deployed/running, and CORS is allowed.`);
      } else {
        setError(err.message || 'Login failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 selection:bg-indigo-500/30">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-8 backdrop-blur-xl">
        <div className="flex flex-col items-center mb-8">
          <div className="h-14 w-14 rounded-2xl bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 mb-4 shadow-inner">
            <ShieldCheck className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">Attenda Admin Console</h1>
          <p className="text-xs text-slate-400 mt-1 uppercase tracking-wider font-medium">
            Centralized Operations, Audit & Intelligence
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-3">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wide">
              Administrator Username
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                placeholder="e.g. admin or uon_admin"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-10 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wide">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••••••"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-10 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wide">
              Tenant Environment <span className="text-slate-500 font-normal lowercase">(optional)</span>
            </label>
            <div className="relative">
              <Building2 className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={tenantSubdomain}
                onChange={(e) => setTenantSubdomain(e.target.value)}
                placeholder="Leave blank for Global System Superuser"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-10 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>
          </div>

          {/* Backend API Server Configuration */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wide flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-indigo-400" />
                Backend Server
              </label>
              <button
                type="button"
                onClick={() => setShowServerConfig(!showServerConfig)}
                className="text-[11px] text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer transition-colors"
              >
                {showServerConfig ? 'Hide Config' : 'Change Server'}
              </button>
            </div>

            {showServerConfig ? (
              <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2">
                <input
                  type="text"
                  value={serverUrl}
                  onChange={(e) => {
                    setServerUrl(e.target.value);
                    setApiBaseUrl(e.target.value);
                  }}
                  placeholder="https://your-backend.up.railway.app"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
                />
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span className="truncate max-w-[240px]">
                    Active: <code className="text-indigo-300 font-mono">{getApiBaseUrl()}</code>
                  </span>
                  {serverUrl && !serverUrl.includes('localhost') && (
                    <span className="text-emerald-400 flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="h-3 w-3" /> Hosted
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div 
                onClick={() => setShowServerConfig(true)}
                className="text-xs text-slate-400 bg-slate-950/60 border border-slate-800/80 rounded-xl px-3.5 py-2 flex items-center justify-between cursor-pointer hover:border-slate-700 transition-colors"
              >
                <span className="truncate max-w-[280px] font-mono text-[11px] text-slate-300">
                  {getApiBaseUrl()}
                </span>
                <Settings2 className="h-3.5 w-3.5 text-slate-500 hover:text-slate-300 shrink-0" />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-600/20 cursor-pointer"
          >
            {loading ? 'Authenticating...' : 'Sign In to Operations Console'}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-800 text-center">
          <p className="text-xs text-slate-500">
            Protected by DRF <code className="text-indigo-400 font-mono">AdminRateThrottle</code> · 120 req/min
          </p>
        </div>
      </div>
    </div>
  );
}

