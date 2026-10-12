'use client';

import React, { useState, useEffect, useRef } from 'react';
import { get } from '@github/webauthn-json';
import { apiRequest, endpoints } from '@/lib/api';
import { Fingerprint, CheckCircle, ShieldAlert, Camera, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import FaceScanner from './FaceScanner';

interface BiometricPromptProps {
    sessionId: number;
    hasFaceRegistered: boolean;
    hasFingerprintRegistered: boolean;
    onSuccess: () => void;
    onCancel: () => void;
}

type ViewState = 'SELECTION' | 'WEBAUTHN_PROMPT' | 'FACE_SCAN' | 'VERIFYING' | 'SUCCESS' | 'ERROR';

export default function BiometricPrompt({
    sessionId,
    hasFaceRegistered: initialHasFace,
    hasFingerprintRegistered: initialHasFingerprint,
    onSuccess,
    onCancel
}: BiometricPromptProps) {
    const [view, setView] = useState<ViewState>('SELECTION');
    const [errorMessage, setErrorMessage] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const [methods, setMethods] = useState({
        face: initialHasFace,
        finger: initialHasFingerprint
    });
    const [isLoading, setIsLoading] = useState(true);
    const abortControllerRef = useRef<AbortController | null>(null);

    // Initial fetch of biometric status
    useEffect(() => {
        const checkStatus = async () => {
            try {
                const status = await apiRequest<{ has_face_registered: boolean; has_fingerprint_registered: boolean }>(endpoints.biometricStatus);
                setMethods({
                    face: status.has_face_registered,
                    finger: status.has_fingerprint_registered
                });
            } catch (err) {
                console.error("Failed to fetch biometric status", err);
                // Fallback to props if fetch fails
            } finally {
                setIsLoading(false);
            }
        };
        checkStatus();
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, []);

    const triggerBiometricFlow = async () => {
        setView('WEBAUTHN_PROMPT');
        setErrorMessage('');
        setIsProcessing(true);

        if (typeof window !== 'undefined' && !window.isSecureContext) {
            setView('ERROR');
            setErrorMessage('Security Error: Biometrics require an HTTPS connection.');
            setIsProcessing(false);
            return;
        }

        try {
            const challengeOptions = await apiRequest<any>(endpoints.biometricChallenge, {
                credentials: 'include',
            });

            abortControllerRef.current = new AbortController();
            const credential = await get({
                publicKey: challengeOptions,
                signal: abortControllerRef.current.signal
            });

            setView('VERIFYING');

            const verificationPayload = {
                session_id: sessionId,
                credential
            };

            await apiRequest(endpoints.biometricVerify, {
                method: 'POST',
                body: JSON.stringify(verificationPayload),
                credentials: 'include',
            });

            handleSuccess();
        } catch (error: any) {
            if (error.name === 'AbortError') return;
            console.error('Biometric Error:', error);
            setView('ERROR');
            setErrorMessage(error.message || 'Biometric verification failed.');
        } finally {
            setIsProcessing(false);
        }
    };

    const triggerFaceFlow = async (base64Image: string) => {
        setErrorMessage('');
        setIsProcessing(true);
        setView('VERIFYING');

        try {
            const cleanBase64 = base64Image.split(',')[1];

            const faceResult = await apiRequest<{ status: string; message?: string }>(endpoints.faceVerify, {
                method: 'POST',
                body: JSON.stringify({
                    image: cleanBase64,
                    session_id: sessionId
                }),
                credentials: 'include',
            });

            if (faceResult.status !== 'SUCCESS' && faceResult.status !== 'VERIFIED') {
                throw new Error(faceResult.message || 'Face verification failed');
            }

            handleSuccess();
        } catch (error: any) {
            console.error('Face Verification Error:', error);
            setView('ERROR');
            setErrorMessage(error.message || 'Face verification failed');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleSuccess = () => {
        setView('SUCCESS');
        toast.success('Attendance Recorded!');
        setTimeout(() => {
            onSuccess();
        }, 2000);
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-300">
            <div className="bg-card w-full max-w-sm rounded-2xl p-6 shadow-2xl border border-border relative overflow-hidden">

                {view === 'SELECTION' && (
                    <div className="space-y-6">
                        <div className="text-center">
                            <h2 className="text-2xl font-bold mb-2">Verify Identity</h2>
                            <p className="text-muted-foreground text-sm">How would you like to verify your attendance?</p>
                        </div>

                        <div className="space-y-3">
                            {isLoading ? (
                                <div className="text-center py-4 space-y-2">
                                    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
                                    <p className="text-xs text-muted-foreground">Checking security methods...</p>
                                </div>
                            ) : (
                                <>
                                    {methods.finger && (
                                        <button
                                            onClick={triggerBiometricFlow}
                                            className="w-full p-4 bg-primary/5 hover:bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-between group transition-all"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 bg-primary/10 text-primary rounded-full flex items-center justify-center">
                                                    <Fingerprint size={24} />
                                                </div>
                                                <div className="text-left">
                                                    <p className="font-bold">Fingerprint</p>
                                                    <p className="text-xs text-muted-foreground">Using device sensor</p>
                                                </div>
                                            </div>
                                            <ChevronRight size={18} className="text-muted-foreground group-hover:translate-x-1 transition-transform" />
                                        </button>
                                    )}

                                    {methods.face && (
                                        <button
                                            onClick={() => setView('FACE_SCAN')}
                                            className="w-full p-4 bg-indigo-500/5 hover:bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-center justify-between group transition-all"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 bg-indigo-500/10 text-indigo-500 rounded-full flex items-center justify-center">
                                                    <Camera size={24} />
                                                </div>
                                                <div className="text-left">
                                                    <p className="font-bold">Face Recognition</p>
                                                    <p className="text-xs text-muted-foreground">Using camera</p>
                                                </div>
                                            </div>
                                            <ChevronRight size={18} className="text-muted-foreground group-hover:translate-x-1 transition-transform" />
                                        </button>
                                    )}

                                    {!methods.face && !methods.finger && (
                                        <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100 text-center">
                                            No biometric methods registered. Please go to your profile to register.
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        <button
                            onClick={onCancel}
                            className="w-full py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                )}

                {view === 'FACE_SCAN' && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="font-bold">Face Verification</h2>
                            <button onClick={() => setView('SELECTION')} className="text-xs text-primary font-medium">Back</button>
                        </div>
                        <FaceScanner
                            onCapture={triggerFaceFlow}
                            isProcessing={isProcessing}
                            label="Position your face in the frame"
                        />
                    </div>
                )}

                {view === 'WEBAUTHN_PROMPT' && (
                    <div className="text-center py-8 space-y-6">
                        <div className="flex justify-center">
                            <div className="relative">
                                <Fingerprint size={80} className="text-primary animate-pulse" />
                                <div className="absolute inset-0 border-4 border-primary rounded-full animate-ping opacity-20"></div>
                            </div>
                        </div>
                        <div>
                            <h2 className="text-xl font-bold mb-2">Scan Fingerprint</h2>
                            <p className="text-muted-foreground text-sm">Touch your device's biometric sensor to confirm attendance.</p>
                        </div>
                        <button
                            onClick={() => setView('SELECTION')}
                            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                        >
                            Use different method
                        </button>
                    </div>
                )}

                {view === 'VERIFYING' && (
                    <div className="text-center py-12 space-y-4">
                        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
                        <p className="font-medium animate-pulse">Verifying Identity...</p>
                    </div>
                )}

                {view === 'SUCCESS' && (
                    <div className="text-center py-8 animate-in zoom-in duration-300">
                        <div className="w-20 h-20 bg-emerald-500/20 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4">
                            <CheckCircle size={48} className="animate-bounce" />
                        </div>
                        <h2 className="text-2xl font-bold text-emerald-600">Attendance Recorded!</h2>
                        <p className="text-muted-foreground text-sm mt-2">You can now close this window.</p>
                    </div>
                )}

                {view === 'ERROR' && (
                    <div className="text-center py-6 space-y-6">
                        <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                            <ShieldAlert size={32} />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-red-600">Verification Failed</h2>
                            <p className="text-red-500 text-sm mt-1">{errorMessage}</p>
                        </div>
                        <div className="space-y-2">
                            <button
                                onClick={() => setView('SELECTION')}
                                className="w-full py-3 bg-primary text-primary-foreground rounded-xl font-medium"
                            >
                                Try Again
                            </button>
                            <button
                                onClick={onCancel}
                                className="w-full py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
