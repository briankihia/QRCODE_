'use client';

import React, { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Eraser, Check, PenTool } from 'lucide-react';

interface SignaturePadProps {
  onSave: (signatureData: string) => void;
  onCancel?: () => void;
  title?: string;
}

export default function SignaturePad({
  onSave,
  onCancel,
  title = 'Digital Signature Audit',
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();

    if ('touches' in e && e.touches.length > 0) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    } else if ('clientX' in e) {
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }
    return { x: 0, y: 0 };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const saveSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return;
    const dataUrl = canvas.toDataURL('image/png');
    onSave(dataUrl);
  };

  return (
    <div className="relative bg-[#131519] border border-[#1C1F25] rounded-2xl p-5 shadow-2xl hud-frame space-y-4">
      <div className="hud-frame-tl" />
      <div className="hud-frame-tr" />
      <div className="hud-frame-bl" />
      <div className="hud-frame-br" />

      <div className="text-center space-y-1">
        <div className="flex items-center justify-center gap-1.5 font-mono text-[9px] uppercase tracking-widest text-[#3ED6B8] font-bold">
          <PenTool size={12} />
          CRYPTOGRAPHIC AUDIT
        </div>
        <h2 className="text-base font-bold text-white tracking-tight">{title}</h2>
        <p className="text-[10px] text-zinc-400">
          Sign on the touchscreen canvas to certify your verified presence
        </p>
      </div>

      <div className="border border-white/20 rounded-xl overflow-hidden bg-slate-50 shadow-inner">
        <canvas
          ref={canvasRef}
          width={340}
          height={140}
          className="w-full h-[140px] touch-none cursor-crosshair bg-white"
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
        />
      </div>

      <div className="flex justify-between items-center gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={clearCanvas}
          className="h-9 px-3 bg-[#191C22] border-[#1C1F25] hover:bg-[#1C1F25] text-zinc-300 text-xs rounded-xl flex items-center gap-1.5"
        >
          <Eraser size={13} />
          Clear
        </Button>

        <div className="flex gap-2">
          {onCancel && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCancel}
              className="h-9 text-xs text-zinc-400 hover:text-white"
            >
              Skip
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={!hasDrawn}
            onClick={saveSignature}
            className="h-9 px-4 bg-[#3ED6B8] hover:bg-[#3ED6B8]/90 text-black font-bold text-xs rounded-xl shadow-[0_0_15px_rgba(62,214,184,0.3)] flex items-center gap-1.5 disabled:opacity-40"
          >
            <Check size={14} />
            Confirm Signature
          </Button>
        </div>
      </div>
    </div>
  );
}
