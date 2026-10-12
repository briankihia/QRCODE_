'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, endpoints } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { create } from '@github/webauthn-json';
import { Fingerprint, Shield, ArrowLeft, RefreshCw, CheckCircle2 } from 'lucide-react';

export default function RegisterBiometrics() {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const router = useRouter();

  const handleRegister = async () => {
    setLoading(true);
    setStatus('idle');
    try {
      console.log('Starting Biometric Registration...');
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
      toast.error(error.message || 'Failed to register hardware credentials');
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
            HARDWARE BINDING
          </div>
          <h1 className="text-2xl font-black text-white">Register Device Passkey</h1>
          <p className="text-xs text-zinc-400">
            Bind your physical device biometric sensor for attendance verification
          </p>
        </div>

        {/* Security Notice */}
        <div className="bg-[#191C22] border border-[#1C1F25] p-4 rounded-xl text-xs space-y-2">
          <div className="flex items-center gap-2 text-[#3ED6B8] font-bold">
            <Fingerprint size={16} />
            <span>FIDO2 / WebAuthn Sensor</span>
          </div>
          <p className="text-zinc-400 leading-relaxed text-[11px]">
            Please ensure you are on the primary hardware device you will use for classroom check-ins. Your private cryptographic key remains stored inside your device's Secure Enclave.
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
                Prompting Sensor...
              </span>
            ) : status === 'success' ? (
              <span className="flex items-center gap-2 text-[#3ED6B8]">
                <CheckCircle2 size={16} />
                Device Bound Successfully!
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Fingerprint size={16} />
                Touch to Register Biometrics
              </span>
            )}
          </Button>

          <Button
            variant="ghost"
            onClick={() => router.back()}
            className="w-full text-xs text-zinc-400 hover:text-white font-mono"
          >
            ← Return to Profile
          </Button>
        </div>
      </div>
    </div>
  );
}
