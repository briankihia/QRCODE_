'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, endpoints } from '@/lib/api';
import { ensureFirebaseBackend } from '@/lib/firebaseBackend';
import { toast } from 'sonner';
import { RefreshCw, Eye, EyeOff } from 'lucide-react';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { login } = useAuth();

  useEffect(() => {
    // Proactively reset any stale legacy localhost/ngrok URLs to production Railway
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('api_base_url');
      if (!stored || stored.includes('localhost') || stored.includes('127.0.0.1') || stored.includes('ngrok')) {
        localStorage.setItem('api_base_url', 'https://qrcodeattendance-production-bd24.up.railway.app');
        localStorage.removeItem('firebase_backend_resolved');
      }
    }

    ensureFirebaseBackend().catch(console.error);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!username.trim() || !password) {
      const msg = 'Please enter your username and password';
      setErrorMessage(msg);
      toast.error(msg);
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
      const msg = error.message || 'Invalid username or password';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0A0B0D] text-[#F2F3EF] flex items-center justify-center px-4 py-8 selection:bg-[#5B6EF5]/20 selection:text-[#5B6EF5]">
      {/* Centered Login Card Container */}
      <div className="w-full max-w-md p-7 rounded-[18px] bg-[#131519] border border-[#1C1F25] shadow-2xl space-y-6">
        
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2">
          {/* Brand Icon Container */}
          <div className="w-12 h-12 rounded-xl bg-[#2B3163] border border-[#34397A] shadow-md mb-1 flex items-center justify-center">
            <svg
              className="w-6 h-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#8C97FF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6.5 6.5l11 11L12 22V2l5.5 5.5-11 11" />
            </svg>
          </div>

          {/* App Name */}
          <h1 className="text-2xl font-bold tracking-tight text-[#F2F3EF]">
            Attenda
          </h1>

          {/* Subtitle / Sub-Header */}
          <p className="font-mono text-[10px] tracking-wider uppercase text-[#4B505A]">
            PROXIMITY &amp; BIOMETRIC CHECK-IN
          </p>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono text-[9px] font-bold">
            v2.0 • NATIVE BIOMETRIC SUITE
          </div>
        </div>

        {/* Online Sign-In Form */}
        <form onSubmit={handleLogin} className="space-y-4 pt-1">
          {/* 1. Username Field */}
          <div className="space-y-1.5">
            <label
              htmlFor="username"
              className="block font-mono text-xs text-[#8A8F99]"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="e.g. testuser"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="w-full h-11 bg-[#191C22] border border-[#24272E] focus:border-[#5B6EF5] focus:outline-none focus:ring-1 focus:ring-[#5B6EF5] rounded-xl px-3 py-2 text-sm text-[#F2F3EF] placeholder-[#4B505A] transition-colors"
            />
          </div>

          {/* 2. Password Field */}
          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block font-mono text-xs text-[#8A8F99]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full h-11 bg-[#191C22] border border-[#24272E] focus:border-[#5B6EF5] focus:outline-none focus:ring-1 focus:ring-[#5B6EF5] rounded-xl px-3 py-2 pr-10 text-sm text-[#F2F3EF] placeholder-[#4B505A] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8F99] hover:text-[#F2F3EF] p-1 transition-colors cursor-pointer"
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Error Message Alert */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-800/60 text-red-200 text-xs font-mono text-center">
              {errorMessage}
            </div>
          )}

          {/* 3. Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 mt-2 bg-[#5B6EF5] hover:bg-[#5B6EF5]/90 active:scale-95 disabled:opacity-50 disabled:pointer-events-none text-white font-semibold rounded-xl text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin text-white" />
                <span>Authenticating...</span>
              </>
            ) : (
              <span>Sign In</span>
            )}
          </button>
        </form>

      </div>
    </div>
  );
}
