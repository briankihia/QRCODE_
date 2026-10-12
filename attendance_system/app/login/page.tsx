'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, endpoints, getApiBaseUrl } from '@/lib/api';
import { isApkPlatform, refreshFirebaseBackend, ensureFirebaseBackend } from '@/lib/firebaseBackend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Shield, Lock, User, Radio, RefreshCw, KeyRound, Sparkles } from 'lucide-react';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [backendUrl, setBackendUrl] = useState('');
  const [isRefreshingBackend, setIsRefreshingBackend] = useState(false);
  const [isApk, setIsApk] = useState(false);
  const { login } = useAuth();

  useEffect(() => {
    setIsApk(isApkPlatform());
    setBackendUrl(getApiBaseUrl());

    if (isApkPlatform() || process.env.NEXT_PUBLIC_FORCE_FIREBASE) {
      ensureFirebaseBackend().then((resolved) => {
        setBackendUrl(resolved);
      }).catch(console.error);
    }
  }, []);

  const handleRefreshBackend = async () => {
    setIsRefreshingBackend(true);
    try {
      const updated = await refreshFirebaseBackend();
      setBackendUrl(updated);
      toast.success(`Updated backend from Firebase: ${updated}`);
    } catch (e: any) {
      toast.error(e.message || 'Failed to refresh backend from Firebase');
    } finally {
      setIsRefreshingBackend(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const payload = { username, password };
      console.log('[Login] Submitting payload:', payload);

      const data = await apiRequest<{ access: string; refresh: string }>(
        endpoints.login,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      console.log('[Login] Success, received tokens. Fetching profile...');

      // Fetch user profile using the new token
      const user = await apiRequest<any>(endpoints.profile, {
        token: data.access,
      });

      // Normalize role to lowercase ('student' | 'lecturer' | 'admin')
      if (user.role) {
        user.role = user.role.toLowerCase();
      }

      console.log('[Login] Fetched user profile:', user);
      login(data.access, data.refresh, user);
      toast.success(`Welcome back, ${user.first_name || user.username}!`);
    } catch (error: any) {
      console.error('[Login] Error:', error);
      toast.error(error.message || 'Invalid username or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0A0B0D] text-[#F1F5FA] px-4 selection:bg-[#3ED6B8]/20 selection:text-[#3ED6B8]">
      <div className="relative w-full max-w-md bg-[#131519] border border-[#1C1F25] rounded-2xl p-6 shadow-2xl hud-frame animate-in fade-in duration-300">
        {/* Tactical Corner Brackets */}
        <div className="hud-frame-tl" />
        <div className="hud-frame-tr" />
        <div className="hud-frame-bl" />
        <div className="hud-frame-br" />

        {/* Background Grid Pattern */}
        <div
          className="absolute inset-0 opacity-[0.03] pointer-events-none rounded-2xl"
          style={{
            backgroundImage:
              'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
            backgroundSize: '16px 16px',
          }}
        />

        {/* Header Section */}
        <div className="text-center space-y-2 mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#173F38]/60 border border-[#3ED6B8]/40 text-[#3ED6B8] font-mono text-[9px] uppercase tracking-widest">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3ED6B8] animate-ping" />
            ATTENDA SECURE NODE
          </div>

          <h1 className="text-2xl font-black text-white tracking-tight">
            Sign In to Account
          </h1>
          <p className="text-xs text-zinc-400">
            Enter institutional credentials to initialize biometric session
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <Label
              htmlFor="username"
              className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 flex items-center gap-1.5"
            >
              <User size={12} className="text-[#3ED6B8]" />
              Username / Registration No
            </Label>
            <Input
              id="username"
              type="text"
              placeholder="e.g. logan or prof_x"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="h-12 bg-[#0A0B0D] border-[#1C1F25] focus:border-[#3ED6B8] rounded-xl px-3.5 text-xs text-white placeholder:text-zinc-600 focus:ring-1 focus:ring-[#3ED6B8]/30 transition-all font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="password"
              className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 flex items-center gap-1.5"
            >
              <Lock size={12} className="text-[#3ED6B8]" />
              Password
            </Label>
            <Input
              id="password"
              type="password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="h-12 bg-[#0A0B0D] border-[#1C1F25] focus:border-[#3ED6B8] rounded-xl px-3.5 text-xs text-white placeholder:text-zinc-600 focus:ring-1 focus:ring-[#3ED6B8]/30 transition-all"
            />
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-12 bg-[#5B6EF5] hover:bg-[#5B6EF5]/90 text-white font-bold rounded-xl text-xs shadow-[0_0_20px_rgba(91,110,245,0.35)] transition-all active:scale-[0.98] mt-2"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <RefreshCw size={15} className="animate-spin" />
                Authenticating Node...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Shield size={15} />
                Sign In
              </span>
            )}
          </Button>
        </form>

        {/* Quick Demo Credentials Footer */}
        <div className="mt-6 pt-5 border-t border-[#1C1F25] space-y-2.5">
          <div className="flex items-center justify-between font-mono text-[9px] text-zinc-500 uppercase tracking-wider font-bold">
            <span>QUICK DEMO ACCOUNTS</span>
            <span className="text-[#3ED6B8]">1-CLICK PRESETS</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              className="py-2 px-2 bg-[#191C22] hover:bg-[#1C1F25] border border-[#1C1F25] hover:border-[#5B6EF5]/50 text-white rounded-lg text-[11px] font-mono transition-all text-center flex flex-col items-center gap-0.5 active:scale-95"
              onClick={() => {
                setUsername('prof_x');
                setPassword('password123');
              }}
            >
              <span className="font-bold text-[#5B6EF5]">prof_x</span>
              <span className="text-[9px] text-zinc-500">Lecturer</span>
            </button>

            <button
              type="button"
              className="py-2 px-2 bg-[#191C22] hover:bg-[#1C1F25] border border-[#1C1F25] hover:border-[#3ED6B8]/50 text-white rounded-lg text-[11px] font-mono transition-all text-center flex flex-col items-center gap-0.5 active:scale-95"
              onClick={() => {
                setUsername('logan');
                setPassword('password123');
              }}
            >
              <span className="font-bold text-[#3ED6B8]">logan</span>
              <span className="text-[9px] text-zinc-500">Student</span>
            </button>

            <button
              type="button"
              className="py-2 px-2 bg-[#191C22] hover:bg-[#1C1F25] border border-[#1C1F25] hover:border-[#F5A524]/50 text-white rounded-lg text-[11px] font-mono transition-all text-center flex flex-col items-center gap-0.5 active:scale-95"
              onClick={() => {
                setUsername('admin');
                setPassword('password123');
              }}
            >
              <span className="font-bold text-[#F5A524]">admin</span>
              <span className="text-[9px] text-zinc-500">Admin</span>
            </button>
          </div>

          {/* Backend Telemetry Target (Active in APK) */}
          <div className="pt-3 border-t border-[#1C1F25]/80 flex items-center justify-between text-[10px] font-mono">
            <div className="flex items-center gap-1.5 truncate">
              <span className={`w-1.5 h-1.5 rounded-full ${isApk ? 'bg-[#3ED6B8] animate-pulse' : 'bg-zinc-600'}`} />
              <span className="text-zinc-500 uppercase tracking-wider font-semibold">
                {isApk ? 'APK NODE:' : 'API NODE:'}
              </span>
              <span className="text-zinc-400 font-mono truncate max-w-[190px]" title={backendUrl}>
                {backendUrl || 'Resolving...'}
              </span>
            </div>
            {isApk && (
              <button
                type="button"
                onClick={handleRefreshBackend}
                disabled={isRefreshingBackend}
                className="p-1 hover:text-[#3ED6B8] text-zinc-500 hover:bg-[#191C22] rounded transition-all active:scale-90"
                title="Fetch latest backend from Firebase Console"
              >
                <RefreshCw size={12} className={isRefreshingBackend ? 'animate-spin text-[#3ED6B8]' : ''} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
