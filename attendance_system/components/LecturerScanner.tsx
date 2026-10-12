import React, { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner, Html5QrcodeScanType } from 'html5-qrcode';
import { apiRequest, endpoints } from '@/lib/api';
import { toast } from 'sonner';
import { Loader2, Camera, UserCheck, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface LecturerScannerProps {
    sessionId: number;
    onScanSuccess?: (data: any) => void;
    onClose: () => void;
}

export default function LecturerScanner({ sessionId, onScanSuccess, onClose }: LecturerScannerProps) {
    const scannerRef = useRef<Html5QrcodeScanner | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);

    useEffect(() => {
        // Initialize scanner with a slight delay to ensure DOM is ready
        const timer = setTimeout(() => {
            if (!scannerRef.current) {
                const scanner = new Html5QrcodeScanner(
                    "reader",
                    {
                        fps: 10,
                        qrbox: { width: 250, height: 250 },
                        aspectRatio: 1.0,
                        showTorchButtonIfSupported: true,
                        supportedScanTypes: [Html5QrcodeScanType.SCAN_TYPE_CAMERA]
                    },
                    false
                );

                scanner.render(onScanSuccessCallback, onScanFailureCallback);
                scannerRef.current = scanner;
            }
        }, 100);

        return () => {
            clearTimeout(timer);
            if (scannerRef.current) {
                scannerRef.current.clear().catch(error => {
                    console.error("Failed to clear html5-qrcode scanner. ", error);
                });
                scannerRef.current = null;
            }
        };
    }, []);

    const onScanSuccessCallback = async (decodedText: string, decodedResult: any) => {
        // Prevent processing if already busy or if scanning the same code immediately (optional debounce)
        if (isProcessing) return;
        if (decodedText === lastScannedCode) {
            // Optional: ignore immediate duplicate scans of the same code to prevent accidental double-posts
            // But we might want to allow it if the first one failed. 
            // Let's just debounce with isProcessing for now.
        }

        setIsProcessing(true);
        setLastScannedCode(decodedText);

        try {
            console.log(`Scan result: ${decodedText}`);

            // Get location (optional but recommended)
            let lat: number | undefined;
            let long: number | undefined;

            if ('geolocation' in navigator) {
                try {
                    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
                        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
                    });
                    lat = position.coords.latitude;
                    long = position.coords.longitude;
                } catch (e) {
                    console.warn("Location check skipped/failed or timed out", e);
                }
            }

            const payload = {
                payload: decodedText, // The encrypted string
                session_id: sessionId,
                lecturer_latitude: lat,
                lecturer_longitude: long,
            };

            const response = await apiRequest<{ status: string; student_name: string; message: string }>(endpoints.scanStudent, {
                method: 'POST',
                body: JSON.stringify(payload),
            });

            // Success feedback
            if (navigator.vibrate) navigator.vibrate(200);

            // Play beep sound if possible (optional)
            // const beep = new Audio('/beep.mp3'); beep.play().catch(() => {});

            toast.success(`Verified: ${response.student_name}`);

            if (onScanSuccess) {
                onScanSuccess({ ...response, timestamp: new Date().toLocaleTimeString() });
            }

        } catch (error: any) {
            console.error("Scan verification failed", error);
            toast.error(error.message || 'Verification failed');
            // Allow retry of same code if it failed
            setLastScannedCode(null);
        } finally {
            // Delay slightly before allowing next scan to avoid accidental double-scans
            setTimeout(() => {
                setIsProcessing(false);
            }, 1500);
        }
    };

    const onScanFailureCallback = (error: any) => {
        // console.warn(`Code scan error = ${error}`);
    };

    return (
        <div className="flex flex-col items-center justify-center h-full p-4">
            {/* Header / Dismiss */}
            <div className="absolute top-4 right-4 z-50">
                <Button variant="ghost" className="text-white hover:bg-white/20 rounded-full h-12 w-12 p-0" onClick={onClose}>
                    <X size={24} />
                </Button>
            </div>

            <div className="w-full max-w-md bg-zinc-900 rounded-2xl overflow-hidden shadow-2xl border border-zinc-800 relative">

                {/* Scanner Area */}
                <div className="relative aspect-square bg-black">
                    <div id="reader" className="w-full h-full"></div>

                    {/* Overlay for "Processing" state */}
                    {isProcessing && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-20 backdrop-blur-[2px]">
                            <div className="flex flex-col items-center text-emerald-500 animate-in fade-in zoom-in duration-300">
                                <UserCheck size={64} className="mb-2" />
                                <span className="text-xl font-bold font-mono">VERIFIED</span>
                            </div>
                        </div>
                    )}
                </div>

                {/* Instructions / Footer */}
                <div className="p-6 text-center space-y-4">
                    <div>
                        <h3 className="text-lg font-semibold text-white mb-1">Scanning for Students</h3>
                        <p className="text-zinc-400 text-sm">Validating location & biometric eligibility</p>
                    </div>

                    <div className="flex items-center justify-center gap-2 text-xs text-zinc-500 font-mono">
                        <Camera size={14} />
                        <span>CAMERA ACTIVE</span>
                    </div>

                    {/* Manual Entry Fallback */}
                    <Button variant="outline" className="w-full border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800 hover:text-white mt-2">
                        Enter Student ID Manually
                    </Button>
                </div>
            </div>
        </div>
    );
}
