import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode, CameraDevice } from 'html5-qrcode';
import { apiRequest, endpoints } from '@/lib/api';
import { toast } from 'sonner';
import { Loader2, Camera, UserCheck, X, SwitchCamera, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface LecturerScannerProps {
  sessionId: number;
  onScanSuccess?: (data: any) => void;
  onClose: () => void;
}

export default function LecturerScanner({
  sessionId,
  onScanSuccess,
  onClose,
}: LecturerScannerProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [activeCameraIndex, setActiveCameraIndex] = useState<number>(0);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isCameraStarting, setIsCameraStarting] = useState<boolean>(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Scan handler
  const handleDecodedText = useCallback(async (decodedText: string) => {
    if (isProcessing) return;
    setIsProcessing(true);

    try {
      // Direct session scan payload without location prompts
      const payload = {
        payload: decodedText,
        session_id: sessionId,
      };

      const response = await apiRequest<{
        status: string;
        student_name: string;
        message: string;
      }>(endpoints.scanStudent, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (navigator.vibrate) navigator.vibrate(200);
      toast.success(`Verified: ${response.student_name}`);

      if (onScanSuccess) {
        onScanSuccess({
          ...response,
          timestamp: new Date().toLocaleTimeString(),
        });
      }
    } catch (error: any) {
      toast.error(error.message || 'QR Verification failed');
    } finally {
      setTimeout(() => {
        setIsProcessing(false);
      }, 1500);
    }
  }, [sessionId, isProcessing, onScanSuccess]);

  // Start or switch camera
  const startCamera = async (targetFacing: 'environment' | 'user', specificDeviceId?: string) => {
    try {
      setIsCameraStarting(true);
      setCameraError(null);

      // Stop previous stream if running
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            await scannerRef.current.stop();
          }
        } catch (e) {
          console.warn('Error stopping current scanner stream:', e);
        }
      }

      // Initialize scanner instance if needed
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('reader');
      }

      const scanner = scannerRef.current;

      // Enumerate available cameras
      let devices = cameras;
      if (devices.length === 0) {
        try {
          devices = await Html5Qrcode.getCameras();
          setCameras(devices);
        } catch (e) {
          console.warn('Could not list cameras prior to permission:', e);
        }
      }

      const config = {
        fps: 15,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0,
      };

      // Determine camera target (back camera preferred by default)
      let cameraConfig: any = { facingMode: targetFacing };

      if (specificDeviceId) {
        cameraConfig = specificDeviceId;
      } else if (devices.length > 0) {
        if (targetFacing === 'environment') {
          // Look for back/rear camera in labels
          const backCam = devices.find((d) => {
            const l = d.label.toLowerCase();
            return l.includes('back') || l.includes('rear') || l.includes('environment');
          });
          if (backCam) {
            cameraConfig = backCam.id;
          }
        } else {
          // Look for front/selfie camera in labels
          const frontCam = devices.find((d) => {
            const l = d.label.toLowerCase();
            return l.includes('front') || l.includes('user') || l.includes('selfie');
          });
          if (frontCam) {
            cameraConfig = frontCam.id;
          }
        }
      }

      try {
        await scanner.start(
          cameraConfig,
          config,
          (decoded) => handleDecodedText(decoded),
          () => {} // Silent on intermediate frame misses
        );
      } catch (primaryErr) {
        console.warn('Primary camera config start failed, trying fallback:', primaryErr);
        // Fallback: try direct facingMode or the first available device
        if (devices.length > 0 && cameraConfig !== devices[0].id) {
          await scanner.start(
            devices[0].id,
            config,
            (decoded) => handleDecodedText(decoded),
            () => {}
          );
        } else {
          await scanner.start(
            { facingMode: targetFacing },
            config,
            (decoded) => handleDecodedText(decoded),
            () => {}
          );
        }
      }

      setFacingMode(targetFacing);
    } catch (err: any) {
      console.error('Failed to start camera scanner:', err);
      setCameraError(err?.message || 'Could not access camera. Please allow camera permissions.');
    } finally {
      setIsCameraStarting(false);
    }
  };

  // Switch between back and front camera
  const handleSwitchCamera = async () => {
    if (isCameraStarting || isProcessing) return;

    if (cameras.length > 1) {
      const nextIndex = (activeCameraIndex + 1) % cameras.length;
      setActiveCameraIndex(nextIndex);
      const nextDev = cameras[nextIndex];
      const isFront =
        nextDev.label.toLowerCase().includes('front') ||
        nextDev.label.toLowerCase().includes('user') ||
        nextDev.label.toLowerCase().includes('selfie');
      await startCamera(isFront ? 'user' : 'environment', nextDev.id);
    } else {
      const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
      await startCamera(nextFacing);
    }
  };

  const [isClosing, setIsClosing] = useState(false);

  // Gracefully stop camera before closing modal to prevent DOM race condition
  const handleClose = async () => {
    if (isClosing) return;
    setIsClosing(true);
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
      } catch (e) {
        console.warn('Camera stop on close warning:', e);
      }
      try {
        scannerRef.current.clear();
      } catch (e) {
        console.warn('Scanner clear on close warning:', e);
      }
      scannerRef.current = null;
    }
    onClose();
  };

  // Initial mount: Start Back Camera
  useEffect(() => {
    let isMounted = true;
    const timer = setTimeout(() => {
      if (isMounted) {
        startCamera('environment');
      }
    }, 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner) {
        try {
          if (scanner.isScanning) {
            scanner
              .stop()
              .catch(() => {})
              .finally(() => {
                try {
                  scanner.clear();
                } catch {}
              });
          } else {
            try {
              scanner.clear();
            } catch {}
          }
        } catch {}
      }
    };
  }, []);

  return (
    <div className="relative bg-[#131519] border border-white/10 rounded-2xl p-5 shadow-2xl hud-frame overflow-hidden max-w-sm mx-auto">
      <div className="hud-frame-tl" />
      <div className="hud-frame-tr" />
      <div className="hud-frame-bl" />
      <div className="hud-frame-br" />

      {/* Header Bar */}
      <div className="flex items-center justify-between pb-3 border-b border-[#1C1F25] mb-3">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#3ED6B8] animate-pulse" />
          <span className="font-mono text-[9px] uppercase tracking-widest text-[#3ED6B8] font-bold">
            HUD QR SCANNER ({facingMode === 'environment' ? 'BACK' : 'FRONT'})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSwitchCamera}
            disabled={isCameraStarting || isProcessing || isClosing}
            title="Switch Camera (Back / Front)"
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#191C22] hover:bg-[#252830] text-zinc-300 hover:text-white border border-white/10 text-[10px] font-mono transition-all disabled:opacity-50"
          >
            <SwitchCamera size={13} className={isCameraStarting ? 'animate-spin text-[#5B6EF5]' : 'text-[#3ED6B8]'} />
            <span>{facingMode === 'environment' ? 'Back Cam' : 'Front Cam'}</span>
          </button>
          <button
            type="button"
            onClick={handleClose}
            disabled={isClosing}
            className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-[#191C22] transition-colors disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Scanner Viewport */}
      <div className="relative aspect-square bg-[#0A0B0D] rounded-xl overflow-hidden border border-white/5 flex items-center justify-center">
        {/* html5-qrcode element */}
        <div
          id="reader"
          className="w-full h-full overflow-hidden [&_video]:w-full [&_video]:h-full [&_video]:object-cover [&_video]:rounded-xl"
        />

        {/* Reticle Guide */}
        {!isProcessing && !isCameraStarting && !cameraError && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
            <div className="w-56 h-56 border-2 border-dashed border-[#3ED6B8]/40 rounded-2xl relative">
              <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-[#3ED6B8]" />
              <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-[#3ED6B8]" />
              <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-[#3ED6B8]" />
              <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-[#3ED6B8]" />
            </div>
          </div>
        )}

        {/* Loading Spinner */}
        {isCameraStarting && (
          <div className="absolute inset-0 bg-[#0A0B0D]/90 flex flex-col items-center justify-center z-20 gap-2">
            <Loader2 className="w-8 h-8 text-[#5B6EF5] animate-spin" />
            <span className="font-mono text-xs text-zinc-400">
              Accessing {facingMode === 'environment' ? 'Back' : 'Front'} Camera...
            </span>
          </div>
        )}

        {/* Camera Error Display */}
        {cameraError && (
          <div className="absolute inset-0 bg-[#0A0B0D]/95 flex flex-col items-center justify-center p-4 text-center z-20 gap-2">
            <AlertCircle className="w-8 h-8 text-rose-500" />
            <p className="text-xs text-zinc-300 font-mono">{cameraError}</p>
            <Button
              size="sm"
              onClick={() => startCamera('environment')}
              className="mt-2 bg-[#5B6EF5] hover:bg-[#4C5FD8] text-xs h-8"
            >
              Retry Camera
            </Button>
          </div>
        )}

        {/* Success Overlay */}
        {isProcessing && (
          <div className="absolute inset-0 bg-[#0A0B0D]/85 backdrop-blur-sm flex flex-col items-center justify-center z-20 animate-in fade-in">
            <div className="w-16 h-16 rounded-full bg-[#173F38] border border-[#3ED6B8] flex items-center justify-center text-[#3ED6B8] mb-2 shadow-[0_0_25px_#3ED6B8]">
              <UserCheck size={32} />
            </div>
            <span className="font-mono text-xs font-bold text-[#3ED6B8] tracking-widest">
              STUDENT VERIFIED
            </span>
          </div>
        )}
      </div>

      {/* Control Buttons */}
      <div className="pt-3 space-y-2">
        <p className="text-[11px] text-zinc-400 font-mono text-center">
          Align rotating student QR token in target reticle
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            onClick={handleSwitchCamera}
            disabled={isCameraStarting || isProcessing}
            variant="outline"
            className="flex-1 h-10 border-[#1C1F25] bg-[#191C22] hover:bg-[#252830] text-zinc-200 text-xs rounded-xl flex items-center justify-center gap-2"
          >
            <SwitchCamera size={14} className="text-[#3ED6B8]" />
            Flip to {facingMode === 'environment' ? 'Front' : 'Back'} Camera
          </Button>
          <Button
            type="button"
            onClick={handleClose}
            disabled={isClosing}
            variant="outline"
            className="h-10 px-4 border-[#1C1F25] bg-[#191C22] hover:bg-[#1C1F25] text-zinc-400 hover:text-white text-xs rounded-xl disabled:opacity-50"
          >
            {isClosing ? 'Closing...' : 'Close'}
          </Button>
        </div>
      </div>
    </div>
  );
}
