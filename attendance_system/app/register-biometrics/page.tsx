"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, endpoints } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { create } from '@github/webauthn-json';

export default function RegisterBiometrics() {
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
    const router = useRouter();

    const handleRegister = async () => {
        setLoading(true);
        setStatus('idle');
        try {
            // 1. Get Challenge
            console.log("Starting Biometric Registration...");
            const options = await apiRequest<any>(endpoints.registerBiometricChallenge, {
                method: 'POST',
                credentials: 'include',
            });
            console.log("1. Received Registration Options:", options);

            // 2. Create Credentials using WebAuthn
            // @github/webauthn-json handles the base64 conversions automatically if we use `create(parseCreationOptionsFromJSON(options))`
            // The backend returns the options as a dict (JSON), so we need to bridge it.

            console.log("2. Calling WebAuthn create() with options...");
            const credential = await create(options);
            console.log("3. WebAuthn Credential Created:", credential);

            // 3. Verify
            console.log("4. Sending credential for verification...");
            const verification = await apiRequest(endpoints.registerBiometricVerify, {
                method: 'POST',
                body: JSON.stringify(credential),
                credentials: 'include',
            });
            console.log("5. Verification Response:", verification);

            toast.success('Device registered successfully!');
            setStatus('success');

            // Redirect after short delay
            setTimeout(() => {
                router.push('/');
            }, 2000);

        } catch (error: any) {
            console.error('Registration failed', error);
            setStatus('error');
            toast.error(error.message || 'Failed to register device');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen items-center justify-center p-4 bg-gray-50 dark:bg-gray-900">
            <Card className="w-full max-w-md">
                <CardHeader>
                    <CardTitle>Register Device</CardTitle>
                    <CardDescription>
                        Register this device for biometric attendance verification.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg text-sm text-blue-700 dark:text-blue-300">
                        <p>
                            Please ensure you are on the device you intend to use for class attendance.
                            We will use your device's fingerprint or face scanner.
                        </p>
                    </div>

                    <Button
                        onClick={handleRegister}
                        className="w-full"
                        disabled={loading || status === 'success'}
                    >
                        {loading ? 'Registering...' : status === 'success' ? 'Registered!' : 'Register Biometrics'}
                    </Button>

                    <Button
                        variant="ghost"
                        className="w-full mt-2"
                        onClick={() => router.back()}
                    >
                        Cancel
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}
