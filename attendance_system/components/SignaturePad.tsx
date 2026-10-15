'use client';

import React, { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Eraser, Check, PenTool, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface SignaturePadProps {
  onSave: (signatureData: string) => void;
  onCancel?: () => void;
  title?: string;
  isSubmitting?: boolean;
}

export default function SignaturePad({
  onSave,
  onCancel,
  title = 'Draw Student Signature',
  isSubmitting = false,
}: SignaturePadProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  // Set up responsive canvas dimensions and drawing stroke context
  useEffect(() => {
    const updateSize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const rect = container.getBoundingClientRect();
      const targetWidth = Math.floor(rect.width) || 320;
      const targetHeight = 160;

      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        // Preserve existing drawing if resizing
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = canvas.width;
        tempCanvas.height = canvas.height;
        const tempCtx = tempCanvas.getContext('2d');
        if (tempCtx && canvas.width > 0 && canvas.height > 0) {
          tempCtx.drawImage(canvas, 0, 0);
        }

        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.strokeStyle = '#1e1b4b';
          ctx.lineWidth = 3.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (hasDrawn && tempCtx) {
            ctx.drawImage(tempCanvas, 0, 0);
          }
        }
      }
    };

    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [hasDrawn]);

  // Intercept and prevent mobile screen scrolling / dragging
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const preventTouchScroll = (e: TouchEvent) => {
      e.preventDefault();
    };

    canvas.addEventListener('touchstart', preventTouchScroll, { passive: false });
    canvas.addEventListener('touchmove', preventTouchScroll, { passive: false });

    return () => {
      canvas.removeEventListener('touchstart', preventTouchScroll);
      canvas.removeEventListener('touchmove', preventTouchScroll);
    };
  }, []);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture fails
    }
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const { x, y } = getPointerPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getPointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDrawing) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture release fails
      }
      setIsDrawing(false);
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  // Smart Bounding-Box Cropping: extracts only drawn area with 6px padding
  const getTrimmedDataUrl = (): string | null => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const width = canvas.width;
    const height = canvas.height;
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const alpha = data[idx + 3];
        if (alpha > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX === -1 || maxY === -1) {
      return null;
    }

    const padding = 6;
    const cropX = Math.max(0, minX - padding);
    const cropY = Math.max(0, minY - padding);
    const cropWidth = Math.min(width - cropX, (maxX - minX) + padding * 2);
    const cropHeight = Math.min(height - cropY, (maxY - minY) + padding * 2);

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = cropWidth;
    tempCanvas.height = cropHeight;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return null;

    tempCtx.drawImage(
      canvas,
      cropX, cropY, cropWidth, cropHeight,
      0, 0, cropWidth, cropHeight
    );

    return tempCanvas.toDataURL('image/png');
  };

  const handleSaveSignature = () => {
    if (!hasDrawn) {
      toast.error('Please provide a signature first');
      return;
    }
    const trimmed = getTrimmedDataUrl();
    if (!trimmed) {
      toast.error('Please provide a signature first');
      return;
    }
    onSave(trimmed);
  };

  return (
    <div className="relative bg-[#131519] border border-[#1C1F25] rounded-2xl p-4 shadow-2xl hud-frame space-y-3.5">
      <div className="hud-frame-tl" />
      <div className="hud-frame-tr" />
      <div className="hud-frame-bl" />
      <div className="hud-frame-br" />

      <div className="text-center space-y-0.5">
        <div className="flex items-center justify-center gap-1.5 font-mono text-[9px] uppercase tracking-widest text-[#3ED6B8] font-bold">
          <PenTool size={12} />
          FINAL VERIFICATION STEP
        </div>
        <h2 className="text-sm font-bold text-white tracking-tight">{title}</h2>
        <p className="text-[10px] text-zinc-400">
          Draw your signature on the screen to finalize attendance
        </p>
      </div>

      <div
        ref={containerRef}
        className="w-full border border-white/20 rounded-xl overflow-hidden bg-slate-50 shadow-inner"
      >
        <canvas
          ref={canvasRef}
          style={{ touchAction: 'none' }}
          className="w-full h-[160px] cursor-crosshair bg-white block"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      </div>

      <div className="flex justify-between items-center gap-2 pt-0.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isSubmitting}
          onClick={clearCanvas}
          className="h-8 px-3 bg-[#191C22] border-[#1C1F25] hover:bg-[#1C1F25] text-zinc-300 text-xs rounded-xl flex items-center gap-1.5"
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
              disabled={isSubmitting}
              onClick={onCancel}
              className="h-8 text-xs text-zinc-400 hover:text-white"
            >
              Cancel
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={!hasDrawn || isSubmitting}
            onClick={handleSaveSignature}
            className="h-8 px-3.5 bg-[#3ED6B8] hover:bg-[#3ED6B8]/90 text-black font-bold text-xs rounded-xl shadow-[0_0_15px_rgba(62,214,184,0.3)] flex items-center gap-1.5 disabled:opacity-40"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                Signing...
              </>
            ) : (
              <>
                <Check size={14} />
                Confirm Signature
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
