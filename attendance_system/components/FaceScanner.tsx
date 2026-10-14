'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, Loader2, AlertCircle, RefreshCw, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface FaceScannerProps {
    onCapture: (descriptor: number[]) => void;
    isProcessing?: boolean;
    label?: string;
}

export default function FaceScanner({
    onCapture,
    isProcessing = false,
    label = "Position your face inside the reticle"
}: FaceScannerProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [isCameraReady, setIsCameraReady] = useState(false);
    const [modelsLoaded, setModelsLoaded] = useState(false);
    const [isModelLoading, setIsModelLoading] = useState(true);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [faceapiInstance, setFaceapiInstance] = useState<any>(null);
    const [faceDetected, setFaceDetected] = useState(false);
    const [isExtracting, setIsExtracting] = useState(false);

    // 1. Dynamically import face-api.js and load models from /models
    useEffect(() => {
        let isMounted = true;
        const initFaceApi = async () => {
            try {
                const faceapi = await import('face-api.js');
                if (!isMounted) return;
                setFaceapiInstance(faceapi);

                const MODEL_URL = '/models';
                await Promise.all([
                    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
                    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
                    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
                ]);

                if (isMounted) {
                    setModelsLoaded(true);
                    setIsModelLoading(false);
                }
            } catch (err: any) {
                console.error("Failed to load face-api neural models:", err);
                if (isMounted) {
                    setIsModelLoading(false);
                    setCameraError("Failed to load local neural models. Please refresh the page.");
                }
            }
        };

        initFaceApi();
        return () => {
            isMounted = false;
        };
    }, []);

    // 2. Start Front-Facing Video Stream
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

    // 3. Periodic real-time face detection tracker
    useEffect(() => {
        if (!isCameraReady || !modelsLoaded || !faceapiInstance || !videoRef.current) return;

        let active = true;
        const checkFacePresence = async () => {
            if (!active || !videoRef.current || videoRef.current.paused || videoRef.current.ended) return;

            try {
                const options = new faceapiInstance.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });
                const detection = await faceapiInstance.detectSingleFace(videoRef.current, options);
                if (active) {
                    setFaceDetected(Boolean(detection));
                }
            } catch (e) {
                // Ignore transient frame read errors
            }
        };

        const interval = setInterval(checkFacePresence, 400);
        return () => {
            active = false;
            clearInterval(interval);
        };
    }, [isCameraReady, modelsLoaded, faceapiInstance]);

    // 4. Client-Side 128-D Vector Extraction (ZERO PHOTOS TAKEN OR SENT)
    const extract128DVector = async () => {
        if (!videoRef.current || !modelsLoaded || !faceapiInstance || isProcessing || isExtracting) return;

        setIsExtracting(true);
        try {
            const video = videoRef.current;
            const options = new faceapiInstance.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });

            // Extract 128-D descriptor directly from HTMLVideoElement stream
            const detection = await faceapiInstance
                .detectSingleFace(video, options)
                .withFaceLandmarks()
                .withFaceDescriptor();

            if (!detection) {
                toast.error("No face clearly detected. Please hold still and look directly into the camera.");
                setIsExtracting(false);
                return;
            }

            // Convert Float32Array(128) into standard array of 128 numbers
            const descriptor = Array.from(detection.descriptor) as number[];
            if (descriptor.length !== 128) {
                toast.error("Vector computation incomplete. Please try again.");
                setIsExtracting(false);
                return;
            }

            // Pass strictly the 128 float vector upward. No photo, no base64, no canvas.
            onCapture(descriptor);
        } catch (err: any) {
            console.error("128-D vector extraction error:", err);
            toast.error("Failed to compute face signature: " + (err.message || "Unknown error"));
            setIsExtracting(false);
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

    const isBusy = isProcessing || isExtracting;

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
                {isCameraReady && modelsLoaded && (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <div className={`w-52 h-64 border-2 ${faceDetected ? 'border-[#3ED6B8] shadow-[0_0_25px_rgba(62,214,184,0.35)]' : 'border-dashed border-zinc-600/60'} rounded-[50%] relative transition-all duration-300 flex items-center justify-center`}>
                            <div className={`absolute top-0 w-8 h-1 ${faceDetected ? 'bg-[#3ED6B8]' : 'bg-zinc-500'} rounded-full`} />
                            <div className={`absolute bottom-0 w-8 h-1 ${faceDetected ? 'bg-[#3ED6B8]' : 'bg-zinc-500'} rounded-full`} />
                            <div className={`absolute left-0 h-8 w-1 ${faceDetected ? 'bg-[#3ED6B8]' : 'bg-zinc-500'} rounded-full`} />
                            <div className={`absolute right-0 h-8 w-1 ${faceDetected ? 'bg-[#3ED6B8]' : 'bg-zinc-500'} rounded-full`} />
                        </div>
                        <span className={`font-mono text-[9px] uppercase tracking-widest mt-3 font-bold px-2 py-0.5 rounded border transition-colors ${
                            faceDetected 
                                ? 'text-[#3ED6B8] bg-[#0A0B0D]/90 border-[#3ED6B8]/40 shadow-[0_0_10px_rgba(62,214,184,0.2)]' 
                                : 'text-zinc-400 bg-[#0A0B0D]/80 border-zinc-700/40'
                        }`}>
                            {faceDetected ? '● FACE ALIGNED · READY' : 'POSITION FACE IN RETICLE'}
                        </span>
                    </div>
                )}

                {/* Loading Stream / Neural Model Overlay */}
                {(!isCameraReady || isModelLoading) && (
                    <div className="absolute inset-0 bg-[#0A0B0D] flex flex-col items-center justify-center gap-2">
                        <Loader2 className="w-8 h-8 text-[#5B6EF5] animate-spin" />
                        <span className="font-mono text-xs text-zinc-400">
                            {isModelLoading ? 'Loading 128-D Neural Model...' : 'Initializing Front Camera...'}
                        </span>
                    </div>
                )}

                {/* Processing In-Flight Overlay */}
                {isBusy && (
                    <div className="absolute inset-0 bg-[#0A0B0D]/90 backdrop-blur-sm flex flex-col items-center justify-center gap-2 z-20 animate-in fade-in">
                        <div className="w-14 h-14 rounded-full bg-[#173F38] border border-[#3ED6B8] flex items-center justify-center text-[#3ED6B8] shadow-[0_0_20px_#3ED6B8] animate-pulse">
                            <Sparkles size={26} />
                        </div>
                        <span className="font-mono text-xs font-bold text-[#3ED6B8] tracking-widest uppercase">
                            Computing 128-D Vector...
                        </span>
                        <span className="text-[10px] text-zinc-400 font-mono">Zero photos sent</span>
                    </div>
                )}
            </div>

            {/* Bottom Controls */}
            <div className="p-4 bg-[#131519] border-t border-[#1C1F25] space-y-3">
                <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-zinc-400">{label}</span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-semibold bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                        <ShieldCheck size={12} />
                        No Photo Stored
                    </span>
                </div>
                <Button
                    onClick={extract128DVector}
                    disabled={!isCameraReady || !modelsLoaded || isBusy || !faceDetected}
                    className="w-full h-12 bg-[#5B6EF5] hover:bg-[#4C5FD8] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(91,110,245,0.35)] transition-all active:scale-[0.98] disabled:opacity-40 cursor-pointer"
                >
                    {isBusy ? (
                        <>
                            <Loader2 className="h-4 w-4 animate-spin text-white" />
                            <span>Computing 128-D Signature...</span>
                        </>
                    ) : (
                        <>
                            <Camera className="h-4 w-4 text-white" />
                            <span>{faceDetected ? 'Extract 128-D Signature' : 'Align Face to Capture'}</span>
                        </>
                    )}
                </Button>
            </div>
        </div>
    );
}
