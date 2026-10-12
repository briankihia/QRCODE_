'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as faceapi from 'face-api.js';
import { Camera, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface FaceScannerProps {
    onCapture: (base64Image: string) => void;
    isProcessing?: boolean;
    label?: string;
}

export default function FaceScanner({ onCapture, isProcessing = false, label = "Position your face in the frame" }: FaceScannerProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isModelsLoaded, setIsModelsLoaded] = useState(false);
    const [isCameraReady, setIsCameraReady] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [detection, setDetection] = useState<any>(null);

    useEffect(() => {
        const loadModels = async () => {
            try {
                const MODEL_URL = '/models';
                await Promise.all([
                    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
                    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
                ]);
                setIsModelsLoaded(true);
            } catch (err) {
                console.error("Failed to load face-api models:", err);
                setError("Failed to load recognition models. Please ensure models are in /public/models");
            }
        };

        loadModels();
        startVideo();

        return () => {
            stopVideo();
        };
    }, []);

    const startVideo = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: "user"
                }
            });
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                // Wait for video to be ready before playing
                videoRef.current.onloadedmetadata = () => {
                    videoRef.current?.play().catch(err => {
                        // Silence AbortError or other playback interruptions
                        if (err.name !== 'AbortError') {
                            console.warn("Video playback interrupted:", err);
                        }
                    });
                };
                setIsCameraReady(true);
            }
        } catch (err) {
            console.error("Error accessing camera:", err);
            setError("Could not access camera. Please check permissions.");
        }
    };

    const stopVideo = () => {
        if (videoRef.current && videoRef.current.srcObject) {
            const stream = videoRef.current.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
        }
    };

    useEffect(() => {
        let intervalId: any;
        if (isModelsLoaded && isCameraReady && videoRef.current) {
            intervalId = setInterval(async () => {
                if (!videoRef.current) return;
                const detections = await faceapi.detectSingleFace(
                    videoRef.current,
                    new faceapi.TinyFaceDetectorOptions()
                ).withFaceLandmarks();

                setDetection(detections);
            }, 200);
        }
        return () => clearInterval(intervalId);
    }, [isModelsLoaded, isCameraReady]);

    const captureImage = () => {
        if (!videoRef.current || !canvasRef.current || !detection) return;

        const canvas = canvasRef.current;
        const video = videoRef.current;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const base64Image = canvas.toDataURL('image/jpeg', 0.8);
            onCapture(base64Image);
        }
    };

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center p-8 bg-red-50 rounded-xl border border-red-200 text-red-700">
                <AlertCircle className="w-12 h-12 mb-4" />
                <p className="text-center font-medium">{error}</p>
                <Button variant="outline" className="mt-4" onClick={() => window.location.reload()}>
                    Retry
                </Button>
            </div>
        );
    }

    return (
        <div className="relative w-full max-w-sm mx-auto overflow-hidden rounded-2xl bg-zinc-900 border border-zinc-800 shadow-xl">
            <div className="aspect-square relative">
                <video
                    ref={videoRef}
                    muted
                    playsInline
                    className="w-full h-full object-cover grayscale-[0.3]"
                />

                {/* Detection Overlay */}
                {!detection && isCameraReady && (
                    <div className="absolute inset-0 flex items-center justify-center border-2 border-dashed border-zinc-700 m-8 rounded-full animate-pulse">
                        <p className="text-zinc-500 text-sm font-medium">Align Face</p>
                    </div>
                )}

                {detection && (
                    <div className="absolute inset-0 border-4 border-emerald-500/50 m-12 rounded-3xl pointer-events-none">
                        <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-emerald-400"></div>
                        <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-emerald-400"></div>
                        <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-emerald-400"></div>
                        <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-emerald-400"></div>
                    </div>
                )}

                {!isModelsLoaded && (
                    <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center backdrop-blur-sm">
                        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mb-2" />
                        <p className="text-white text-xs font-medium">Initializing AI...</p>
                    </div>
                )}
            </div>

            <div className="p-4 bg-zinc-950/80 backdrop-blur-md border-t border-zinc-800">
                <p className="text-center text-zinc-400 text-xs mb-3 font-medium uppercase tracking-wider">{label}</p>
                <Button
                    onClick={captureImage}
                    disabled={!detection || isProcessing}
                    className="w-full h-12 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition-all active:scale-95 disabled:opacity-50 disabled:grayscale"
                >
                    {isProcessing ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Verifying...
                        </>
                    ) : (
                        <>
                            <Camera className="mr-2 h-5 w-5" />
                            Capture & Verify
                        </>
                    )}
                </Button>
            </div>

            <canvas ref={canvasRef} className="hidden" />
        </div>
    );
}
