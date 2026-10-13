'use client';

import React, { useState } from 'react';
import FaceScanner from './FaceScanner';
import { apiRequest, endpoints } from '@/lib/api';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { BadgeCheck, ShieldAlert } from 'lucide-react';

interface FaceRegistrationProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

export default function FaceRegistration({ isOpen, onClose, onSuccess }: FaceRegistrationProps) {
    const [isRegistering, setIsRegistering] = useState(false);
    const [success, setSuccess] = useState(false);

    const handleCapture = async (base64Image: string) => {
        setIsRegistering(true);
        try {
            // The backend expects just the base64 string, usually without the data:image/jpeg;base64, prefix
            const cleanBase64 = base64Image.split(',')[1];

            const response = await apiRequest<{ status: string; message: string }>(endpoints.faceRegister, {
                method: 'POST',
                body: JSON.stringify({ image: cleanBase64 }),
            });

            if (response.status === 'SUCCESS' || response.status === 'REGISTERED') {
                setSuccess(true);
                toast.success("Face signature registered successfully!");
                setTimeout(() => {
                    onClose();
                    if (onSuccess) onSuccess();
                }, 2000);
            } else {
                toast.error(response.message || "Registration failed");
            }
        } catch (error: any) {
            console.error("Face registration error:", error);
            toast.error(error.message || "An error occurred during registration");
        } finally {
            setIsRegistering(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md bg-zinc-950 border-zinc-800 text-white">
                <DialogHeader>
                    <DialogTitle className="text-xl font-bold flex items-center gap-2">
                        {success ? "Registration Complete" : "Register Your Face"}
                        {success ? <BadgeCheck className="text-emerald-500" /> : <span className="text-[10px] text-emerald-400 font-mono px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">v2.0 Direct AI</span>}
                    </DialogTitle>
                    <DialogDescription className="text-zinc-400">
                        {success
                            ? "Your biometric signature has been securely stored. You can now use face recognition for attendance."
                            : "We'll create a unique mathematical signature of your face. Your actual photo is never stored."}
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4">
                    {success ? (
                        <div className="flex flex-col items-center justify-center p-8 bg-emerald-500/10 rounded-2xl border border-emerald-500/20">
                            <div className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
                                <BadgeCheck size={48} className="text-white" />
                            </div>
                            <p className="text-emerald-400 font-bold text-lg">Identity Secured</p>
                        </div>
                    ) : (
                        <FaceScanner
                            onCapture={handleCapture}
                            isProcessing={isRegistering}
                            label="Centering face ensures best accuracy"
                        />
                    )}
                </div>

                {!success && (
                    <div className="flex items-start gap-3 p-4 bg-indigo-500/10 rounded-xl border border-indigo-500/20">
                        <ShieldAlert className="text-indigo-400 mt-1 shrink-0" size={18} />
                        <p className="text-xs text-indigo-200/70 leading-relaxed">
                            <strong>Privacy Note:</strong> Only your 128-dimensional face encoding is stored. This cannot be used to reconstruct your image.
                        </p>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
