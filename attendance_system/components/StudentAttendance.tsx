import React, { useState, useEffect } from 'react';
import useWebSocket, { ReadyState } from 'react-use-websocket';
import { apiRequest, endpoints, getSocketUrl } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import BiometricPrompt from './BiometricPrompt';
import SignaturePad from './SignaturePad';

export default function StudentAttendance() {
    const { token } = useAuth();
    const socketUrl = getSocketUrl('/ws/attendance/');

    const [sessionId, setSessionId] = useState<number | null>(null);
    const [verificationStatus, setVerificationStatus] = useState<'IDLE' | 'READY_TO_VERIFY' | 'IN_PROGRESS' | 'VERIFIED' | 'FAILED'>('IDLE');
    const [signatureSubmitted, setSignatureSubmitted] = useState(false);
    const [biometricStatus, setBiometricStatus] = useState({
        has_face_registered: false,
        has_fingerprint_registered: false
    });
    const [message, setMessage] = useState('');

    const { lastMessage, readyState } = useWebSocket(socketUrl, {
        shouldReconnect: (closeEvent) => true,
        reconnectAttempts: 10,
        reconnectInterval: 3000,
        queryParams: token ? { token } : undefined,
    });

    useEffect(() => {
        if (lastMessage !== null) {
            try {
                const data = JSON.parse(lastMessage.data);
                if (data.type === 'BIOMETRIC_UNLOCK') {
                    setSessionId(data.session_id);
                    setMessage(data.message || 'Ready for biometric verification');
                    setSignatureSubmitted(false);

                    // Fetch biometric status to know which options to show in the prompt
                    apiRequest<any>(endpoints.biometricStatus)
                        .then(status => {
                            setBiometricStatus(status);
                            setVerificationStatus('READY_TO_VERIFY');
                            toast.info('Biometric verification unlocked!');
                        })
                        .catch(err => {
                            console.error('Failed to fetch biometric status', err);
                            toast.error('Could not verify biometric registration status.');
                        });
                }
            } catch (e) {
                console.error('Failed to parse WebSocket message', e);
            }
        }
    }, [lastMessage]);

    const handleSignatureSave = async (sigData: string) => {
        if (!sessionId) return;
        try {
            await apiRequest(endpoints.submitSignature, {
                method: 'POST',
                body: JSON.stringify({
                    session_id: sessionId,
                    signature: sigData
                })
            });
            setSignatureSubmitted(true);
            toast.success('Digital signature attached to your official attendance record!');
        } catch (err: any) {
            toast.error(err.message || 'Failed to submit signature');
        }
    };

    const connectionStatus = {
        [ReadyState.CONNECTING]: 'Connecting',
        [ReadyState.OPEN]: 'Open',
        [ReadyState.CLOSING]: 'Closing',
        [ReadyState.CLOSED]: 'Closed',
        [ReadyState.UNINSTANTIATED]: 'Uninstantiated',
    }[readyState];

    return (
        <Card className="w-full max-w-md mx-auto my-4 transition-all duration-500 shadow-xl">
            <CardHeader>
                <CardTitle className="text-2xl font-bold">Class Attendance</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
                <div className="flex items-center gap-2 text-sm">
                    <div className={`w-2 h-2 rounded-full ${readyState === ReadyState.OPEN ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></div>
                    <span className="text-muted-foreground">Server Connection:</span>
                    <span className="font-semibold text-foreground">{connectionStatus}</span>
                </div>

                {verificationStatus === 'IDLE' && (
                    <div className="text-center py-12 space-y-4 bg-muted/30 rounded-2xl border-2 border-dashed border-border/50">
                        <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto">
                            <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                        </div>
                        <p className="text-muted-foreground font-medium italic">Waiting for lecturer to initiate...</p>
                    </div>
                )}

                {verificationStatus === 'READY_TO_VERIFY' && (
                    <div className="space-y-6 animate-in fade-in zoom-in duration-300">
                        <div className="p-4 bg-primary/5 border border-primary/10 text-primary rounded-2xl shadow-sm">
                            <p className="font-bold text-lg mb-1">Session Identified</p>
                            <p className="text-sm opacity-90">{message}</p>
                        </div>

                        <Button
                            onClick={() => setVerificationStatus('IN_PROGRESS')}
                            className="w-full h-14 text-lg font-bold rounded-xl shadow-lg hover:shadow-primary/20 transition-all active:scale-95"
                            size="lg"
                        >
                            Select Verification Method
                        </Button>
                    </div>
                )}

                {(verificationStatus === 'IN_PROGRESS' && sessionId) && (
                    <BiometricPrompt
                        sessionId={sessionId}
                        hasFaceRegistered={biometricStatus.has_face_registered}
                        hasFingerprintRegistered={biometricStatus.has_fingerprint_registered}
                        onSuccess={() => setVerificationStatus('VERIFIED')}
                        onCancel={() => setVerificationStatus('READY_TO_VERIFY')}
                    />
                )}

                {verificationStatus === 'VERIFIED' && !signatureSubmitted && (
                    <div className="space-y-4 animate-in zoom-in-95 duration-300">
                        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 rounded-lg text-center">
                            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                                Identity Verified via Biometrics
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Please sign below to seal your official attendance audit ledger.
                            </p>
                        </div>
                        <SignaturePad
                            onSave={handleSignatureSave}
                            onCancel={() => setSignatureSubmitted(true)}
                        />
                    </div>
                )}

                {verificationStatus === 'VERIFIED' && signatureSubmitted && (
                    <div className="p-10 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 rounded-2xl text-center space-y-4 animate-in zoom-in-95 duration-500">
                        <div className="w-20 h-20 bg-emerald-500 text-white rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
                            <CheckCircle size={48} className="animate-bounce" />
                        </div>
                        <div>
                            <p className="text-2xl font-black uppercase tracking-tight">Verified & Signed!</p>
                            <p className="font-bold">Attendance Officially Recorded</p>
                        </div>
                        <p className="text-xs text-emerald-600/70 font-medium">Your presence and digital signature have been sealed into the institutional ledger.</p>
                    </div>
                )}

                {verificationStatus === 'FAILED' && (
                    <div className="p-8 bg-red-500/10 border border-red-500/20 text-red-600 rounded-2xl text-center space-y-4">
                        <p className="text-xl font-bold">Verification Failed</p>
                        <Button
                            variant="secondary"
                            onClick={() => setVerificationStatus('READY_TO_VERIFY')}
                            className="w-full h-12 rounded-xl border-red-200 hover:bg-red-50 shadow-sm"
                        >
                            Try Again
                        </Button>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

// Helper components for the Success state
function CheckCircle({ size, className }: { size: number, className?: string }) {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
        >
            <path d="M20 6 9 17l-5-5" />
        </svg>
    );
}
