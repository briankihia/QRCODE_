'use client';

import React, { useState } from 'react';
import LecturerSession from '@/components/LecturerSession';
import StudentAttendance from '@/components/StudentAttendance';
import { Button } from '@/components/ui/button';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Radio, ArrowLeft, GraduationCap, Shield } from 'lucide-react';

export default function AttendancePage() {
  const [role, setRole] = useState<'lecturer' | 'student' | null>(null);

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-[#0A0B0D] text-slate-100 py-8 px-4">
        {!role ? (
          <div className="max-w-md mx-auto relative bg-[#131519] border border-[#1C1F25] rounded-2xl p-6 shadow-2xl hud-frame">
            <div className="hud-frame-tl" />
            <div className="hud-frame-tr" />
            <div className="hud-frame-bl" />
            <div className="hud-frame-br" />

            <div className="text-center space-y-1 mb-6">
              <span className="font-mono text-[9px] uppercase tracking-widest text-[#3ED6B8] font-bold">
                ATTENDA TELEMETRY PORTAL
              </span>
              <h1 className="text-xl font-black text-white">Select Your Role</h1>
              <p className="text-xs text-zinc-400">
                Choose mode to initialize biometric attendance interface
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <Button
                onClick={() => setRole('lecturer')}
                className="h-28 flex flex-col items-center justify-center gap-2 bg-[#191C22] hover:bg-[#1C1F25] border border-white/10 hover:border-[#5B6EF5]/50 text-white rounded-xl transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-[#2B3163] text-[#5B6EF5] flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Radio size={20} />
                </div>
                <div className="text-center">
                  <span className="text-xs font-bold block">Lecturer</span>
                  <span className="font-mono text-[8px] text-zinc-500 uppercase">
                    Broadcaster
                  </span>
                </div>
              </Button>

              <Button
                onClick={() => setRole('student')}
                className="h-28 flex flex-col items-center justify-center gap-2 bg-[#191C22] hover:bg-[#1C1F25] border border-white/10 hover:border-[#3ED6B8]/50 text-white rounded-xl transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-[#173F38] text-[#3ED6B8] flex items-center justify-center group-hover:scale-105 transition-transform">
                  <GraduationCap size={20} />
                </div>
                <div className="text-center">
                  <span className="text-xs font-bold block">Student</span>
                  <span className="font-mono text-[8px] text-zinc-500 uppercase">
                    Check-in Node
                  </span>
                </div>
              </Button>
            </div>
          </div>
        ) : (
          <div className="max-w-lg mx-auto">
            <div className="mb-4">
              <button
                onClick={() => setRole(null)}
                className="text-xs font-mono text-zinc-400 hover:text-white transition-colors flex items-center gap-1.5"
              >
                <ArrowLeft size={13} />
                Return to Role Selection
              </button>
            </div>

            {role === 'lecturer' ? <LecturerSession /> : <StudentAttendance />}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
