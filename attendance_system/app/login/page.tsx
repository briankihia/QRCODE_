'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, endpoints } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import Link from 'next/link';

export default function LoginPage() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const { login } = useAuth();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const payload = { username, password };
            console.log('[Login] Submitting payload:', payload);

            const data = await apiRequest<{ access: string; refresh: string }>(endpoints.login, {
                method: 'POST',
                body: JSON.stringify(payload),
            });

            console.log('[Login] Success, received data:', data);

            console.log('[Login] Success, received tokens. Fetching profile...');

            // Fetch user profile using the new token
            const user = await apiRequest<any>(endpoints.profile, {
                token: data.access, // explicit token since it might not be in localStorage yet/context update is async-ish for this flow
            });

            // Normalize role to lowercase to match frontend expectations ('student' | 'lecturer')
            if (user.role) {
                user.role = user.role.toLowerCase();
            }

            console.log('[Login] Fetched user profile:', user);
            login(data.access, data.refresh, user);

        } catch (error: any) {
            console.error('[Login] Error:', error);
            toast.error(error.message || 'Invalid username or password');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
            <Card className="w-full max-w-md">
                <CardHeader className="space-y-1">
                    <CardTitle className="text-2xl font-bold text-center">Sign in</CardTitle>
                    <p className="text-center text-gray-500 text-sm">
                        Enter your username and password to access your account
                    </p>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleLogin} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="username">Username</Label>
                            <Input
                                id="username"
                                type="text"
                                placeholder="Enter your username"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">Password</Label>
                            <Input
                                id="password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </div>
                        <Button type="submit" className="w-full" disabled={loading}>
                            {loading ? 'Signing in...' : 'Sign In'}
                        </Button>
                    </form>
                </CardContent>
                <CardFooter className="flex flex-col gap-2 pt-2 border-t">
                    <p className="text-xs text-muted-foreground font-medium">Quick Demo Accounts:</p>
                    <div className="flex gap-2 w-full">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="flex-1 text-xs"
                            onClick={() => { setUsername('prof_x'); setPassword('password123'); }}
                        >
                            Lecturer (prof_x)
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="flex-1 text-xs"
                            onClick={() => { setUsername('logan'); setPassword('password123'); }}
                        >
                            Student (logan)
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="flex-1 text-xs"
                            onClick={() => { setUsername('admin'); setPassword('admin123'); }}
                        >
                            Admin
                        </Button>
                    </div>
                </CardFooter>
            </Card>
        </div>
    );
}
