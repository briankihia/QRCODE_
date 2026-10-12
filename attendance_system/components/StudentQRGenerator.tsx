'use client';

import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import useWebSocket, { ReadyState } from 'react-use-websocket';
import { apiRequest, endpoints, getSocketUrl } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import { ShieldAlert, Smartphone } from 'lucide-react';

interface StudentQRGeneratorProps {
    onBiometricTrigger?: (sessionId: number) => void;
}

export default function StudentQRGenerator({ onBiometricTrigger }: StudentQRGeneratorProps) {
    const { token, user } = useAuth();
    const [qrPayload, setQrPayload] = useState<string>('');
    const [timeLeft, setTimeLeft] = useState(30);
    const [isGuest, setIsGuest] = useState(false);
    const [verificationStatus, setVerificationStatus] = useState<'IDLE' | 'VERIFIED'>('IDLE');

    // WebSocket Setup
    const socketUrl = getSocketUrl('/ws/attendance/');
    const { lastMessage, readyState } = useWebSocket(socketUrl, {
        shouldReconnect: () => true,
        reconnectAttempts: 10,
        reconnectInterval: 3000,
        queryParams: token ? { token } : undefined,
    });

    // Handle WebSocket Messages
    useEffect(() => {
        if (lastMessage !== null) {
            try {
                const data = JSON.parse(lastMessage.data);
                if (data.type === 'BIOMETRIC_UNLOCK') {
                    console.log('Unlocking Hardware...');
                    handleBiometricTrigger(data.session_id);
                }
            } catch (e) {
                console.error('Failed to parse WebSocket message', e);
            }
        }
    }, [lastMessage]);

    const handleBiometricTrigger = (sessionId: number) => {
        setVerificationStatus('VERIFIED');
        toast.success('Biometric Verification Unlocked!');
        if (onBiometricTrigger) {
            onBiometricTrigger(sessionId);
        }
    };

    // Check for Guest Device
    useEffect(() => {
        const currentDeviceId = localStorage.getItem('device_id');
        // Assuming user.primary_device_id is available in the user object
        if (user?.primary_device_id && currentDeviceId !== user.primary_device_id) {
            setIsGuest(true);
        }
    }, [user]);

    // Fetch QR Payload
    const fetchQRPayload = async () => {
        try {
            const data = await apiRequest<{ payload: string; expires_in: number }>(endpoints.generateQR);
            setQrPayload(data.payload);
            setTimeLeft(30); // Reset timer
        } catch (error) {
            console.error('Failed to fetch QR payload', error);
            // toast.error('Failed to refresh QR code'); // Optional: avoid spamming toasts on interval
        }
    };

    // Initial Fetch and Interval
    useEffect(() => {
        fetchQRPayload();
        const intervalId = setInterval(fetchQRPayload, 30000);
        return () => clearInterval(intervalId);
    }, []);

    // Countdown Timer
    useEffect(() => {
        const timerId = setInterval(() => {
            setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timerId);
    }, []);

    const progressValue = (timeLeft / 30) * 100;

    return (
        <Card className="w-full max-w-sm mx-auto my-4 shadow-lg">
            <CardHeader className="text-center">
                <CardTitle className="flex flex-col items-center gap-2">
                    <span>Secure Attendance</span>
                    {isGuest && (
                        <div className="flex items-center gap-1 text-xs font-normal text-amber-600 bg-amber-100 px-2 py-1 rounded-full">
                            <Smartphone size={12} />
                            Guest Device Active
                        </div>
                    )}
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center space-y-6">
                {/* Connection Status Indicator */}
                <div className={`text-xs flex items-center gap-1 ${readyState === ReadyState.OPEN ? 'text-green-600' : 'text-red-500'}`}>
                    <div className={`w-2 h-2 rounded-full ${readyState === ReadyState.OPEN ? 'bg-green-600' : 'bg-red-500'}`} />
                    {readyState === ReadyState.OPEN ? 'Live Connected' : 'Connecting...'}
                </div>

                {/* QR Code Display */}
                <div className="p-4 bg-white rounded-xl shadow-inner border border-gray-200">
                    {qrPayload ? (
                        <QRCodeSVG value={qrPayload} size={200} level="H" includeMargin={true} />
                    ) : (
                        <div className="w-[200px] h-[200px] flex items-center justify-center bg-gray-100 rounded-lg animate-pulse">
                            <span className="text-gray-400 text-sm">Generating Secure QR...</span>
                        </div>
                    )}
                </div>

                {/* Verification Status */}
                {verificationStatus === 'VERIFIED' && (
                    <div className="w-full p-3 bg-green-50 text-green-700 rounded-lg text-center font-medium animate-in fade-in slide-in-from-bottom-2">
                        ✓ Please Verify Biometrics
                    </div>
                )}

                {/* Progress Bar */}
                <div className="w-full space-y-2">
                    <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Auto-refreshing</span>
                        <span>{timeLeft}s</span>
                    </div>
                    <Progress value={progressValue} className="h-1 transition-all duration-1000 ease-linear" />
                </div>

                <div className="text-xs text-center text-muted-foreground max-w-[250px]">
                    <ShieldAlert className="inline w-3 h-3 mr-1" />
                    This code is encrypted and time-sensitive. Do not screenshot.
                </div>
            </CardContent>
        </Card>
    );
}
