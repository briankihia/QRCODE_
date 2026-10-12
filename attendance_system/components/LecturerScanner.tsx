import React, { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner, Html5QrcodeScanType } from 'html5-qrcode';
import { apiRequest, endpoints } from '@/lib/api';
import { toast } from 'sonner';
import { Loader2, Camera, UserCheck, User, X, Scan } from 'lucide-react';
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
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!scannerRef.current) {
        const scanner = new Html5QrcodeScanner(
          'reader',
          {
            fps: 12,
            qrbox: { width: 240, height: 240 },
            aspectRatio: 1.0,
            showTorchButtonIfSupported: true,
            supportedScanTypes: [Html5QrcodeScanType.SCAN_TYPE_CAMERA],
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
        scannerRef.current.clear().catch((error) => {
          console.warn('Failed to clear html5-qrcode scanner: ', error);
        });
        scannerRef.current = null;
      }
    };
  }, []);

  const onScanSuccessCallback = async (decodedText: string) => {
    if (isProcessing) return;
    setIsProcessing(true);
    setLastScannedCode(decodedText);

    try {
      let lat: number | undefined;
      let long: number | undefined;

      if ('geolocation' in navigator) {
        try {
          const position = await new Promise<GeolocationPosition>(
            (resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, {
                timeout: 4000,
              });
            }
          );
          lat = position.coords.latitude;
          long = position.coords.longitude;
        } catch {
          console.warn('Location check skipped/failed');
        }
      }

      const payload = {
        payload: decodedText,
        session_id: sessionId,
        lecturer_latitude: lat,
        lecturer_longitude: long,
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
      setLastScannedCode(null);
    } finally {
      setTimeout(() => {
        setIsProcessing(false);
      }, 1500);
    }
  };

  const onScanFailureCallback = () => {
    // Silent on normal frame misses
  };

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
            HUD QR SCANNER ACTIVE
          </span>
        </div>
        <button
          onClick={onClose}
          className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-[#191C22] transition-colors"
        >
          <X size={18} />
        </button>
      </div>

      {/* Scanner Viewport */}
      <div className="relative aspect-square bg-[#0A0B0D] rounded-xl overflow-hidden border border-white/5">
        <div id="reader" className="w-full h-full"></div>

        {/* Processing State Overlay */}
        {isProcessing && (
          <div className="absolute inset-0 bg-[#0A0B0D]/80 backdrop-blur-sm flex flex-col items-center justify-center z-20 animate-in fade-in">
            <div className="w-16 h-16 rounded-full bg-[#173F38] border border-[#3ED6B8] flex items-center justify-center text-[#3ED6B8] mb-2 shadow-[0_0_20px_#3ED6B8]">
              <UserCheck size={32} />
            </div>
            <span className="font-mono text-xs font-bold text-[#3ED6B8] tracking-widest">
              STUDENT VERIFIED
            </span>
          </div>
        )}
      </div>

      <div className="pt-3 text-center space-y-2">
        <p className="text-xs text-zinc-400 font-mono">
          Align rotating student QR token in target reticle
        </p>
        <Button
          onClick={onClose}
          variant="outline"
          className="w-full h-10 border-[#1C1F25] bg-[#191C22] hover:bg-[#1C1F25] text-zinc-300 text-xs rounded-xl"
        >
          Close Camera
        </Button>
      </div>
    </div>
  );
}
