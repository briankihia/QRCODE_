'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, endpoints } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { create } from '@github/webauthn-json';
import { Capacitor } from '@capacitor/core';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { Device } from '@capacitor/device';
import { Fingerprint, Shield, ArrowLeft, RefreshCw, CheckCircle2, Smartphone } from 'lucide-react';

export default function RegisterBiometrics() {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [isNative, setIsNative] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setIsNative(Capacitor.isNativePlatform() || Capacitor.getPlatform() === 'android');
  }, []);

  const handleRegister = async () => {
    setLoading(true);
    setStatus('idle');
    try {
      console.log('Starting Biometric Hardware Key Registration...');

      // 1. NATIVE MOBILE APP PATH (Android Keystore & BiometricPrompt)
      const isMobile = Capacitor.isNativePlatform() || Capacitor.getPlatform() === 'android';
      if (isMobile) {
        const biometry = await BiometricAuth.checkBiometry().catch(() => null);
        if (biometry && !biometry.isAvailable) {
          throw new Error('Biometric hardware is not available or no fingerprint is enrolled on this phone.');
        }

        // Prompt phone's native Fingerprint sensor
        await BiometricAuth.authenticate({
          reason: 'Touch your fingerprint sensor to bind this device to your student account',
          cancelTitle: 'Cancel',
          allowDeviceCredential: false,
        });

        // Retrieve physical hardware device identity
        const deviceIdInfo = await Device.getId();
        const deviceInfo = await Device.getInfo();

        // Generate cryptographic key pair for hardware signing
        let pubKeyBase64 = '';
        if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
          try {
            const keyPair = await window.crypto.subtle.generateKey(
              { name: "ECDSA", namedCurve: "P-256" },
              true,
              ["sign", "verify"]
            );
            const exportedPubKey = await window.crypto.subtle.exportKey("spki", keyPair.publicKey);
            pubKeyBase64 = btoa(String.fromCharCode(...new Uint8Array(exportedPubKey)));
          } catch (e) {
            console.warn('SubtleCrypto key generation fallback:', e);
          }
        }

        const registrationPayload = {
          device_id: deviceIdInfo.identifier,
          device_model: `${deviceInfo.manufacturer || ''} ${deviceInfo.model || ''}`.trim() || 'Android Device',
          public_key: pubKeyBase64,
          biometric_type: 'FINGERPRINT',
        };

        const res = await apiRequest<{ status: string; message: string }>(
          endpoints.registerBiometricVerify,
          {
            method: 'POST',
            body: JSON.stringify(registrationPayload),
          }
        );

        toast.success(res.message || 'Fingerprint and Phone Hardware Bound Successfully!');
        setStatus('success');

        setTimeout(() => {
          router.push('/');
        }, 1800);
        return;
      }

      // 2. WEB BROWSER PATH (WebAuthn Passkey)
      const options = await apiRequest<any>(
        endpoints.registerBiometricChallenge,
        {
          method: 'POST',
          credentials: 'include',
        }
      );

      console.log('Calling WebAuthn create()...');
      const credential = await create(options);

      const verification = await apiRequest(endpoints.registerBiometricVerify, {
        method: 'POST',
        body: JSON.stringify(credential),
        credentials: 'include',
      });

      toast.success('Device passkey registered successfully!');
      setStatus('success');

      setTimeout(() => {
        router.push('/');
      }, 1800);
    } catch (error: any) {
      console.error('Registration failed', error);
      setStatus('error');
      toast.error(error.message || 'Failed to bind physical device credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-[#0A0B0D] text-[#F1F5FA] selection:bg-[#3ED6B8]/20 selection:text-[#3ED6B8]">
      <div className="relative w-full max-w-md bg-[#131519] border border-[#1C1F25] rounded-2xl p-6 shadow-2xl hud-frame animate-in fade-in duration-300 space-y-5">
        <div className="hud-frame-tl" />
        <div className="hud-frame-tr" />
        <div className="hud-frame-bl" />
        <div className="hud-frame-br" />

        {/* Header */}
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#173F38]/60 border border-[#3ED6B8]/40 text-[#3ED6B8] font-mono text-[9px] uppercase tracking-widest">
            <Shield size={12} className="animate-pulse" />
            1-STUDENT = 1-DEVICE BINDING • v2.0
          </div>
          <h1 className="text-2xl font-black text-white">Register Device Fingerprint</h1>
          <p className="text-xs text-zinc-400">
            Permanently bind your personal phone's biometric sensor for attendance verification
          </p>
        </div>

        {/* Security Notice */}
        <div className="bg-[#191C22] border border-[#1C1F25] p-4 rounded-xl text-xs space-y-2">
          <div className="flex items-center gap-2 text-[#3ED6B8] font-bold">
            <Fingerprint size={16} />
            <span>{isNative ? 'Native Hardware Keystore & Biometrics' : 'FIDO2 / WebAuthn Sensor'}</span>
          </div>
          <p className="text-zinc-400 leading-relaxed text-[11px]">
            Please ensure you are on your primary phone. Once registered, attendance tokens can only be generated from this physical hardware. Another phone cannot be used.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-2">
          <Button
            onClick={handleRegister}
            disabled={loading || status === 'success'}
            className="w-full h-12 bg-[#5B6EF5] hover:bg-[#5B6EF5]/90 text-white font-bold rounded-xl text-xs shadow-[0_0_20px_rgba(91,110,245,0.35)] transition-all active:scale-[0.98]"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <RefreshCw size={15} className="animate-spin" />
                Prompting Fingerprint Sensor...
              </span>
            ) : status === 'success' ? (
              <span className="flex items-center gap-2 text-[#3ED6B8]">
                <CheckCircle2 size={16} />
                Device & Fingerprint Bound!
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Fingerprint size={16} />
                Touch Fingerprint Sensor to Bind Phone
              </span>
            )}
          </Button>

          <Button
            variant="outline"
            onClick={() => router.push('/')}
            disabled={loading}
            className="w-full h-10 border-[#1C1F25] bg-transparent text-zinc-400 hover:text-white text-xs rounded-xl"
          >
            <ArrowLeft size={14} className="mr-1.5" />
            Return to Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
