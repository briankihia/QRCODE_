'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { getApiBaseUrl } from '@/lib/api';
import { ensureFirebaseBackend, isApkPlatform } from '@/lib/firebaseBackend';

interface User {
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    role: 'student' | 'lecturer' | 'admin';
    primary_device_id?: string;
    is_first_login?: boolean;
    course?: number;
    course_name?: string;
    year?: number;
    assigned_units?: { id: number; code: string; name: string; year: number }[];
}

interface AuthContextType {
    user: User | null;
    token: string | null;
    login: (accessToken: string, refreshToken: string, user: User) => void;
    register: (data: any) => Promise<void>;
    logout: () => void;
    isLoading: boolean;
    fetchProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [refreshToken, setRefreshToken] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        // Check for stored token on mount
        const storedToken = localStorage.getItem('auth_token');
        const storedRefresh = localStorage.getItem('auth_refresh');
        const storedUser = localStorage.getItem('auth_user');

        console.log('[AuthContext] Initializing...', { hasToken: !!storedToken, hasUser: !!storedUser });

        if (storedToken && storedUser) {
            try {
                const parsedUser = JSON.parse(storedUser);
                // Normalize role on restore
                if (parsedUser.role) {
                    parsedUser.role = parsedUser.role.toLowerCase();
                }
                setToken(storedToken);
                if (storedRefresh) setRefreshToken(storedRefresh);
                setUser(parsedUser);
                console.log('[AuthContext] Restored session for:', parsedUser.email);
            } catch (e) {
                console.error('[AuthContext] Failed to parse stored user', e);
                localStorage.removeItem('auth_token');
                localStorage.removeItem('auth_refresh');
                localStorage.removeItem('auth_user');
            }
        } else {
            console.log('[AuthContext] No valid session found');
        }

        if (isApkPlatform() || process.env.NEXT_PUBLIC_FORCE_FIREBASE) {
            ensureFirebaseBackend().catch((err) =>
                console.warn('[AuthContext] Initial Firebase backend resolution error:', err)
            );
        }

        setIsLoading(false);
    }, []);

    const login = (accessToken: string, refreshToken: string, newUser: User) => {
        console.log('[AuthContext] Login called for:', newUser.email);
        setToken(accessToken);
        setRefreshToken(refreshToken);
        setUser(newUser);
        localStorage.setItem('auth_token', accessToken);
        localStorage.setItem('auth_refresh', refreshToken);
        localStorage.setItem('auth_user', JSON.stringify(newUser));
        toast.success(`Welcome back, ${newUser.first_name}!`);
        router.push('/'); // Redirect to dashboard
    };

    const register = async (data: any) => {
        // Just a helper wrapper, primarily useful if we want to auto-login here
        // But for now, just proxy apiRequest
        // Note to future self: Move API call here if consistent register logic is needed
        // For now, allow direct API call or use apiRequest directly in component
        // Actually, let's implement the full flow for consistency
        throw new Error("Use apiRequest directly for now or implement full register logic here");
    };

    // We'll keep register flexible for now as implemented in page

    const fetchProfile = async () => {
        try {
            // Need the current token
            const currentToken = token || localStorage.getItem('auth_token');
            if (!currentToken) return;

            // Import dynamically to avoid circular dep issues if any, though likely fine here
            // But better: use the apiRequest helper which handles auth header automatically if token is in localStorage
            // We need to import endpoints, let's assume it's available or we move this logic
            // Actually, we can't easily import apiRequest here due to circular dependency if apiRequest uses useAuth
            // But apiRequest uses localStorage fallback, so it's fine.
            // We need to import apiRequest and endpoints. 
            // Let's rely on the component calling this to handle the import and pass data? 
            // No, context should handle it.
            // Let's skip importing apiRequest here to avoid circular dep risk and just use fetch directly or move apiRequest out.
            // Or, just implement a simple fetch here.

            const res = await fetch(`${getApiBaseUrl()}/api/auth/profile/`, {
                headers: {
                    'Authorization': `Bearer ${currentToken}`
                }
            });

            if (res.ok) {
                const updatedUser = await res.json();
                if (updatedUser.role) updatedUser.role = updatedUser.role.toLowerCase();
                setUser(updatedUser);
                localStorage.setItem('auth_user', JSON.stringify(updatedUser));
                console.log('[AuthContext] Profile updated');
            }
        } catch (e) {
            console.error('[AuthContext] Failed to fetch profile', e);
        }
    };

    const logout = () => {
        console.log('[AuthContext] Logout called');
        setToken(null);
        setRefreshToken(null);
        setUser(null);
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_refresh');
        localStorage.removeItem('auth_user');
        toast.info('Logged out successfully');
        router.push('/login');
    };

    return (
        <AuthContext.Provider value={{ user, token, login, register: async () => { }, logout, isLoading, fetchProfile }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}

