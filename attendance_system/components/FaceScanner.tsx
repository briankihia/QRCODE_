'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, Loader2, AlertCircle, RefreshCw, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface FaceScannerProps {
    onCapture: (base64Image: string) => void;
    isProcessing?: boolean;
    label?: string;
}

export default function FaceScanner({
    onCapture,
    isProcessing = false,
    label = "Position your face inside the reticle"
}: FaceScannerProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isCameraReady, setIsCameraReady] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [hasCaptured, setHasCaptured] = useState(false);

    // Start Front-Facing Video Stream
    const startVideo = useCallback(async () => {
        setCameraError(null);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 640 },
                    facingMode: "user"
                }
            });

            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.onloadedmetadata = () => {
                    videoRef.current?.play().catch(err => {
                        if (err.name !== 'AbortError') {
                            console.warn("Video playback interrupted:", err);
                        }
                    });
                };
                setIsCameraReady(true);
            }
        } catch (err: any) {
            console.error("Camera access error:", err);
            setCameraError(
                err?.message?.includes('Permission') 
                    ? "Camera permission denied. Please allow camera access in your device settings." 
                    : "Could not access front camera. Please verify device permissions."
            );
        }
    }, []);

    const stopVideo = useCallback(() => {
        if (videoRef.current && videoRef.current.srcObject) {
            const stream = videoRef.current.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
            videoRef.current.srcObject = null;
        }
    }, []);

    useEffect(() => {
        startVideo();
        return () => {
            stopVideo();
        };
    }, [startVideo, stopVideo]);

    const captureImage = () => {
        if (!videoRef.current || !canvasRef.current || isProcessing) return;

        const canvas = canvasRef.current;
        const video = videoRef.current;

        const width = video.videoWidth || 640;
        const height = video.videoHeight || 640;
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (ctx) {
            // Draw current video frame to canvas
            ctx.drawImage(video, 0, 0, width, height);
            const base64Image = canvas.toDataURL('image/jpeg', 0.9);
            setHasCaptured(true);
            onCapture(base64Image);
        }
    };

    if (cameraError) {
        return (
            <div className="flex flex-col items-center justify-center p-6 bg-rose-500/10 rounded-2xl border border-rose-500/20 text-rose-300 text-center space-y-3">
                <AlertCircle className="w-10 h-10 text-rose-400" />
                <p className="text-xs font-mono leading-relaxed">{cameraError}</p>
                <Button
                    size="sm"
                    variant="outline"
                    className="border-rose-500/30 text-rose-300 bg-rose-950/30 hover:bg-rose-900/40 text-xs rounded-xl"
                    onClick={() => startVideo()}
                >
                    <RefreshCw size={14} className="mr-1.5" />
                    Retry Camera
                </Button>
            </div>
        );
    }

    return (
        <div className="relative w-full max-w-sm mx-auto overflow-hidden rounded-2xl bg-[#0A0B0D] border border-[#1C1F25] shadow-2xl hud-frame">
            <div className="hud-frame-tl" />
            <div className="hud-frame-tr" />
            <div className="hud-frame-bl" />
            <div className="hud-frame-br" />

            {/* Viewfinder Aspect Box */}
            <div className="aspect-square relative overflow-hidden bg-black flex items-center justify-center">
                <video
                    ref={videoRef}
                    muted
                    playsInline
                    className="w-full h-full object-cover scale-x-[-1]"
                />

                {/* Biometric Oval Face Guide Reticle */}
                {isCameraReady && (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <div className="w-52 h-64 border-2 border-dashed border-[#3ED6B8]/50 rounded-[50%] relative animate-pulse flex items-center justify-center shadow-[0_0_20px_rgba(62,214,184,0.15)]">
                            <div className="absolute top-0 w-8 h-1 bg-[#3ED6B8] rounded-full" />
                            <div className="absolute bottom-0 w-8 h-1 bg-[#3ED6B8] rounded-full" />
                            <div className="absolute left-0 h-8 w-1 bg-[#3ED6B8] rounded-full" />
                            <div className="absolute right-0 h-8 w-1 bg-[#3ED6B8] rounded-full" />
                        </div>
                        <span className="font-mono text-[10px] text-[#3ED6B8] uppercase tracking-widest mt-2 font-bold bg-[#0A0B0D]/80 px-2 py-0.5 rounded border border-[#3ED6B8]/30">
                            BIOMETRIC FRAME
                        </span>
                    </div>
                )}

                {/* Loading Stream Overlay */}
                {!isCameraReady && (
                    <div className="absolute inset-0 bg-[#0A0B0D] flex flex-col items-center justify-center gap-2">
                        <Loader2 className="w-8 h-8 text-[#5B6EF5] animate-spin" />
                        <span className="font-mono text-xs text-zinc-400">
                            Initializing Front Camera...
                        </span>
                    </div>
                )}

                {/* Processing In-Flight Overlay */}
                {isProcessing && (
                    <div className="absolute inset-0 bg-[#0A0B0D]/85 backdrop-blur-sm flex flex-col items-center justify-center gap-2 z-20 animate-in fade-in">
                        <div className="w-14 h-14 rounded-full bg-[#173F38] border border-[#3ED6B8] flex items-center justify-center text-[#3ED6B8] shadow-[0_0_20px_#3ED6B8] animate-pulse">
                            <CheckCircle2 size={28} />
                        </div>
                        <span className="font-mono text-xs font-bold text-[#3ED6B8] tracking-widest uppercase">
                            Analyzing Signature...
                        </span>
                    </div>
                )}
            </div>

            {/* Bottom Controls */}
            <div className="p-4 bg-[#131519] border-t border-[#1C1F25] space-y-3">
                <p className="text-center text-zinc-400 text-[11px] font-mono tracking-wide">
                    {label}
                </p>
                <Button
                    onClick={captureImage}
                    disabled={!isCameraReady || isProcessing}
                    className="w-full h-12 bg-[#5B6EF5] hover:bg-[#4C5FD8] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(91,110,245,0.35)] transition-all active:scale-[0.98] disabled:opacity-40"
                >
                    {isProcessing ? (
                        <>
                            <Loader2 className="h-4 w-4 animate-spin text-white" />
                            <span>Verifying Face Biometrics...</span>
                        </>
                    ) : (
                        <>
                            <Camera className="h-4 w-4 text-white" />
                            <span>Capture & Register Face</span>
                        </>
                    )}
                </Button>
            </div>

            <canvas ref={canvasRef} className="hidden" />
        </div>
    );
}
