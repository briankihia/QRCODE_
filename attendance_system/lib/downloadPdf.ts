'use client';

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { getApiBaseUrl, endpoints } from '@/lib/api';
import { toast } from 'sonner';

/**
 * Downloads and saves session PDF audit reports.
 * On Android / iOS Native App (Capacitor): writes PDF to device cache and triggers
 * native Android Share sheet (Save to Downloads, Drive PDF Viewer, etc.).
 * On Web: triggers browser file download.
 */
export async function downloadAttendancePDF(sessionId: number, courseCode: string = 'Session'): Promise<void> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : '';
  const cleanCode = (courseCode || 'Session').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Attendance_${cleanCode}_${sessionId}.pdf`;

  const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
  const downloadUrl = `${getApiBaseUrl()}${endpoints.exportPDF(sessionId)}${tokenParam}`;
  const res = await fetch(downloadUrl, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(errorText || 'Server failed to generate attendance PDF report.');
  }

  const blob = await res.blob();

  // 1. NATIVE MOBILE APP PATH (Android / iOS via Capacitor)
  if (Capacitor.isNativePlatform()) {
    try {
      // Convert Blob to base64
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = () => {
          const result = reader.result as string;
          const base64 = result.includes(',') ? result.split(',')[1] : result;
          resolve(base64);
        };
        reader.readAsDataURL(blob);
      });

      // Write file to device
      const savedFile = await Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory: Directory.Cache,
      });

      // Open Android's native share / save intent
      const canShare = await Share.canShare().then(r => r.value).catch(() => false);
      if (canShare) {
        await Share.share({
          title: filename,
          text: `Official Attendance Audit Report (${cleanCode})`,
          url: savedFile.uri,
          dialogTitle: 'Save or View Attendance PDF',
        });
        toast.success('PDF ready! Choose Drive, Downloads, or your PDF app.');
      } else {
        toast.success(`PDF saved to device: ${filename}`);
      }
      return;
    } catch (nativeErr: any) {
      console.warn('Native filesystem write fallback:', nativeErr);
      // Fallback to web link if native write encounters permission block
    }
  }

  // 2. WEB BROWSER PATH (Desktop / Mobile Chrome / Safari)
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    window.URL.revokeObjectURL(url);
  }, 1000);

  toast.success('Official Attendance PDF audit sheet downloaded!');
}
