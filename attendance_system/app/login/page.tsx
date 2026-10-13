'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, endpoints } from '@/lib/api';
import { isApkPlatform, ensureFirebaseBackend } from '@/lib/firebaseBackend';
import { toast } from 'sonner';
import { ShieldCheck, Lock, User, RefreshCw, Eye, EyeOff, ArrowRight } from 'lucide-react';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  useEffect(() => {
    // Proactively purge any stale legacy localhost URLs from browser storage
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('api_base_url');
      if (stored && (stored.includes('localhost:8000') || stored.includes('127.0.0.1:8000'))) {
        localStorage.removeItem('api_base_url');
        localStorage.removeItem('firebase_backend_resolved');
      }
    }

    // Silently ensure the mobile app resolves the backend endpoint in the background
    ensureFirebaseBackend().catch(console.error);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      toast.error('Please enter your username and password');
      return;
    }

    setLoading(true);

    try {
      const payload = { username: username.trim(), password };

      const data = await apiRequest<{ access: string; refresh: string }>(
        endpoints.login,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      // Fetch user profile using the new token
      const user = await apiRequest<any>(endpoints.profile, {
        token: data.access,
      });

      // Normalize role to lowercase ('student' | 'lecturer' | 'admin')
      if (user.role) {
        user.role = user.role.toLowerCase();
      }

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
    <div className="min-h-screen w-full bg-[#0A0B0E] text-[#F1F5FA] flex flex-col justify-between p-6 pt-12 pb-8 selection:bg-indigo-500/20">
      {/* Ambient background glow */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-96 h-96 bg-indigo-600/15 rounded-full blur-[100px]" />
        <div className="absolute top-1/3 -right-32 w-80 h-80 bg-emerald-500/10 rounded-full blur-[100px]" />
      </div>

      {/* Main Form Container */}
      <div className="relative z-10 w-full max-w-sm mx-auto flex-1 flex flex-col justify-center">
        {/* App Branding Header */}
        <div className="mb-8">
          <div className="h-14 w-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-500 p-0.5 shadow-lg shadow-indigo-600/30 mb-5 flex items-center justify-center">
            <div className="h-full w-full bg-[#0E1017] rounded-[14px] flex items-center justify-center text-indigo-400">
              <ShieldCheck className="h-7 w-7 text-indigo-400" />
            </div>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white mb-1.5">
            Welcome to Attenda
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Enter your registration number or faculty ID to sign in to your attendance session.
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="username"
              className="block text-[11px] font-semibold text-zinc-400 mb-2 uppercase tracking-wider"
            >
              Username / Registration No
            </label>
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                id="username"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="e.g. logan or prof_x"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full h-13 bg-[#13151D] border border-zinc-800 focus:border-indigo-500 rounded-xl pl-11 pr-4 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-[11px] font-semibold text-zinc-400 mb-2 uppercase tracking-wider"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full h-13 bg-[#13151D] border border-zinc-800 focus:border-indigo-500 rounded-xl pl-11 pr-11 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-1 transition-colors"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-13 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl text-sm shadow-lg shadow-indigo-600/25 transition-all flex items-center justify-center gap-2 mt-2 cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Signing In...</span>
              </>
            ) : (
              <>
                <span>Sign In to Mobile Session</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      </div>

      {/* Security & System Trust Footer */}
      <div className="relative z-10 w-full max-w-sm mx-auto text-center pt-6">
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Biometric Hardware Binding · Encrypted BLE QR</span>
        </div>
        <p className="text-[10px] text-zinc-600 mt-1 font-mono">
          Attenda Mobile v2.4
        </p>
      </div>
    </div>
  );
}
