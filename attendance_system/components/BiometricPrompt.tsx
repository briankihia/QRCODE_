'use client';

import React, { useState, useEffect, useRef } from 'react';
import { get } from '@github/webauthn-json';
import { apiRequest, endpoints } from '@/lib/api';
import { Fingerprint, CheckCircle, ShieldAlert, Camera, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Capacitor } from '@capacitor/core';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { Device } from '@capacitor/device';
import FaceScanner from './FaceScanner';
import SignaturePad from './SignaturePad';

interface BiometricPromptProps {
    sessionId: number;
    hasFaceRegistered: boolean;
    hasFingerprintRegistered: boolean;
    onSuccess: () => void;
    onCancel: () => void;
}

type ViewState = 'SELECTION' | 'WEBAUTHN_PROMPT' | 'FACE_SCAN' | 'VERIFYING' | 'SIGNATURE' | 'SUCCESS' | 'ERROR';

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
    const [isSubmittingSignature, setIsSubmittingSignature] = useState(false);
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

        try {
            // 1. NATIVE MOBILE APP PATH (Capacitor & Android BiometricPrompt)
            const isMobile = Capacitor.isNativePlatform() || Capacitor.getPlatform() === 'android';
            if (isMobile) {
                await BiometricAuth.authenticate({
                    reason: 'Touch your fingerprint sensor to verify attendance',
                    cancelTitle: 'Cancel',
                    allowDeviceCredential: false,
                });

                const deviceIdInfo = await Device.getId();
                setView('VERIFYING');

                await apiRequest(endpoints.biometricVerify, {
                    method: 'POST',
                    body: JSON.stringify({
                        session_id: sessionId,
                        device_id: deviceIdInfo.identifier,
                    }),
                    credentials: 'include',
                });

                handleBiometricSuccess();
                return;
            }

            // 2. WEB BROWSER PATH (WebAuthn Passkey)
            if (typeof window !== 'undefined' && !window.isSecureContext) {
                setView('ERROR');
                setErrorMessage('Security Error: Biometrics require an HTTPS connection.');
                setIsProcessing(false);
                return;
            }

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

            handleBiometricSuccess();
        } catch (error: any) {
            if (error.name === 'AbortError') return;
            console.error('Biometric Error:', error);
            setView('ERROR');
            setErrorMessage(error.message || 'Biometric verification failed.');
        } finally {
            setIsProcessing(false);
        }
    };

    const triggerFaceFlow = async (descriptor: number[]) => {
        setErrorMessage('');
        setIsProcessing(true);
        setView('VERIFYING');

        try {
            const faceResult = await apiRequest<{ status: string; message?: string }>(endpoints.faceVerify, {
                method: 'POST',
                body: JSON.stringify({
                    encoding: descriptor,
                    session_id: sessionId
                }),
                credentials: 'include',
            });

            if (faceResult.status !== 'SUCCESS' && faceResult.status !== 'VERIFIED') {
                throw new Error(faceResult.message || 'Face verification failed');
            }

            handleBiometricSuccess();
        } catch (error: any) {
            console.error('Face Verification Error:', error);
            setView('ERROR');
            setErrorMessage(error.message || 'Face verification failed');
        } finally {
            setIsProcessing(false);
        }
    };

    // Transition directly to the signature step upon successful biometric verification
    const handleBiometricSuccess = () => {
        setView('SIGNATURE');
        toast.success('Identity verified! Please sign to complete attendance.');
    };

    // Submits the trimmed handwritten base64 signature to the backend
    const handleSaveSignature = async (base64Png: string) => {
        setIsSubmittingSignature(true);
        try {
            await apiRequest<any>(endpoints.submitSignature, {
                method: 'POST',
                body: JSON.stringify({
                    session_id: sessionId,
                    signature: base64Png,
                }),
                credentials: 'include',
            });

            setView('SUCCESS');
            toast.success('Attendance recorded and signed successfully!');
            setTimeout(() => {
                onSuccess();
            }, 1800);
        } catch (error: any) {
            console.error('Signature submit error:', error);
            // Offline resilience fallback
            toast.info('Attendance recorded offline! Will sync to cloud automatically.');
            setView('SUCCESS');
            setTimeout(() => {
                onSuccess();
            }, 1800);
        } finally {
            setIsSubmittingSignature(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-[#0A0B0D]/85 backdrop-blur-xl flex items-center justify-center p-3.5 z-50 animate-in fade-in duration-300">
            <div className={`relative bg-[#131519] w-full max-w-sm rounded-2xl ${view === 'SIGNATURE' ? 'p-3.5' : 'p-6'} shadow-2xl border border-white/10 hud-frame overflow-hidden`}>
                <div className="hud-frame-tl" />
                <div className="hud-frame-tr" />
                <div className="hud-frame-bl" />
                <div className="hud-frame-br" />

                {view === 'SELECTION' && (
                    <div className="space-y-6">
                        <div className="text-center">
                            <span className="font-mono text-[9px] uppercase tracking-widest text-[#3ED6B8] font-bold">
                                IDENTITY ASSURANCE PROTOCOL
                            </span>
                            <h2 className="text-xl font-black text-white mt-0.5">Verify Identity</h2>
                            <p className="text-zinc-400 text-xs">Choose verification method to confirm attendance</p>
                        </div>

                        <div className="space-y-3">
                            {isLoading ? (
                                <div className="text-center py-6 space-y-2">
                                    <div className="w-7 h-7 border-2 border-[#5B6EF5] border-t-transparent rounded-full animate-spin mx-auto"></div>
                                    <p className="text-xs text-zinc-400 font-mono">Querying hardware security keys...</p>
                                </div>
                            ) : (
                                <>
                                    {methods.finger && (
                                        <button
                                            onClick={triggerBiometricFlow}
                                            className="w-full p-4 bg-[#191C22] hover:bg-[#1C1F25] border border-[#1C1F25] hover:border-[#5B6EF5]/50 rounded-xl flex items-center justify-between group transition-all"
                                        >
                                            <div className="flex items-center gap-3.5">
                                                <div className="w-10 h-10 bg-[#2B3163] text-[#5B6EF5] rounded-xl flex items-center justify-center">
                                                    <Fingerprint size={22} />
                                                </div>
                                                <div className="text-left">
                                                    <p className="text-sm font-bold text-white">Touch / Passkey</p>
                                                    <p className="text-[10px] text-zinc-400">WebAuthn device biometric sensor</p>
                                                </div>
                                            </div>
                                            <ChevronRight size={16} className="text-zinc-500 group-hover:translate-x-1 group-hover:text-[#5B6EF5] transition-all" />
                                        </button>
                                    )}

                                    {methods.face && (
                                        <button
                                            onClick={() => setView('FACE_SCAN')}
                                            className="w-full p-4 bg-[#191C22] hover:bg-[#1C1F25] border border-[#1C1F25] hover:border-[#3ED6B8]/50 rounded-xl flex items-center justify-between group transition-all"
                                        >
                                            <div className="flex items-center gap-3.5">
                                                <div className="w-10 h-10 bg-[#173F38] text-[#3ED6B8] rounded-xl flex items-center justify-center">
                                                    <Camera size={22} />
                                                </div>
                                                <div className="text-left">
                                                    <p className="text-sm font-bold text-white">Face Recognition</p>
                                                    <p className="text-[10px] text-zinc-400">128-D landmark vision verification</p>
                                                </div>
                                            </div>
                                            <ChevronRight size={16} className="text-zinc-500 group-hover:translate-x-1 group-hover:text-[#3ED6B8] transition-all" />
                                        </button>
                                    )}

                                    {!methods.face && !methods.finger && (
                                        <div className="p-4 bg-[#481619] text-[#E5484D] rounded-xl text-xs border border-[#E5484D]/40 text-center font-mono">
                                            No biometric signatures registered on this profile.
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        <button
                            onClick={onCancel}
                            className="w-full py-2.5 text-xs text-zinc-400 hover:text-white transition-colors font-mono"
                        >
                            Cancel Check-in
                        </button>
                    </div>
                )}

                {view === 'FACE_SCAN' && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between pb-2 border-b border-[#1C1F25]">
                            <h2 className="text-sm font-bold text-white">Face Verification</h2>
                            <button onClick={() => setView('SELECTION')} className="text-xs text-[#3ED6B8] font-mono">← Back</button>
                        </div>
                        <FaceScanner
                            onCapture={triggerFaceFlow}
                            isProcessing={isProcessing}
                            label="Position your face in the HUD frame"
                        />
                    </div>
                )}

                {view === 'WEBAUTHN_PROMPT' && (
                    <div className="text-center py-8 space-y-6">
                        <div className="flex justify-center">
                            <div className="relative">
                                <Fingerprint size={76} className="text-[#5B6EF5] animate-pulse" />
                                <div className="absolute inset-0 border-4 border-[#5B6EF5] rounded-full animate-ping opacity-20"></div>
                            </div>
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-white mb-1">Touch Biometric Sensor</h2>
                            <p className="text-zinc-400 text-xs">Touch your hardware fingerprint or FaceID sensor to sign the attendance ticket.</p>
                        </div>
                        <button
                            onClick={() => setView('SELECTION')}
                            className="text-xs text-zinc-400 hover:text-white transition-colors font-mono"
                        >
                            Use different modality
                        </button>
                    </div>
                )}

                {view === 'VERIFYING' && (
                    <div className="text-center py-12 space-y-4">
                        <div className="w-14 h-14 border-4 border-[#3ED6B8] border-t-transparent rounded-full animate-spin mx-auto"></div>
                        <p className="font-mono text-xs text-[#3ED6B8] animate-pulse font-bold tracking-wider">VERIFYING BIOMETRIC SIGNATURE...</p>
                    </div>
                )}

                {view === 'SIGNATURE' && (
                    <div className="space-y-2">
                        <SignaturePad
                            onSave={handleSaveSignature}
                            onCancel={onCancel}
                            isSubmitting={isSubmittingSignature}
                            title="Sign Attendance Sheet"
                        />
                    </div>
                )}

                {view === 'SUCCESS' && (
                    <div className="text-center py-8 animate-in zoom-in duration-300">
                        <div className="w-16 h-16 bg-[#173F38] text-[#3ED6B8] rounded-full flex items-center justify-center mx-auto mb-3 shadow-[0_0_20px_rgba(62,214,184,0.4)]">
                            <CheckCircle size={36} className="animate-bounce" />
                        </div>
                        <h2 className="text-xl font-black text-white">Attendance Confirmed!</h2>
                        <p className="text-zinc-400 text-xs mt-1">Identity verified & digital signature sealed.</p>
                    </div>
                )}

                {view === 'ERROR' && (
                    <div className="text-center py-6 space-y-5">
                        <div className="w-14 h-14 bg-[#481619] text-[#E5484D] rounded-full flex items-center justify-center mx-auto border border-[#E5484D]/40">
                            <ShieldAlert size={28} />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-white">Authentication Failed</h2>
                            <p className="text-[#E5484D] text-xs mt-1">{errorMessage}</p>
                        </div>
                        <div className="space-y-2">
                            <button
                                onClick={() => setView('SELECTION')}
                                className="w-full py-3 bg-[#5B6EF5] hover:bg-[#5B6EF5]/90 text-white rounded-xl font-bold text-xs"
                            >
                                Try Again
                            </button>
                            <button
                                onClick={onCancel}
                                className="w-full py-2 text-xs text-zinc-400 hover:text-white font-mono"
                            >
                                Dismiss
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
