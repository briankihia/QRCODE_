'use client';

import React, { useState, useEffect } from 'react';
import { Fingerprint, Eye, BarChart3, QrCode, RefreshCw } from 'lucide-react';
import StudentQRGenerator from './StudentQRGenerator';
import BiometricPrompt from './BiometricPrompt';
import Link from 'next/link';
import { apiRequest, endpoints } from '@/lib/api';
import { Button } from '@/components/ui/button';

export default function StudentView() {
  const [activeSubTab, setActiveSubTab] = useState<'checkin' | 'analytics'>('checkin');

  // QR and Verification State
  const [showBiometricUnlock, setShowBiometricUnlock] = useState(false);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [qrFlash, setQrFlash] = useState(false);
  const [unlockedBiometric, setUnlockedBiometric] = useState(false);
  const [biometricMode, setBiometricMode] = useState<'fingerprint' | 'face'>('fingerprint');
  const [facePrompt, setFacePrompt] = useState('Blink to Verify');

  // Analytics State
  const [analytics, setAnalytics] = useState<any>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  const fetchAnalytics = async () => {
    setLoadingAnalytics(true);
    try {
      const data = await apiRequest<any>(endpoints.studentAnalytics);
      setAnalytics(data);
    } catch (err) {
      console.error('Failed to load student analytics:', err);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === 'analytics') {
      fetchAnalytics();
    }
  }, [activeSubTab]);

  // Simulate QR code flashing every 3 seconds
  useEffect(() => {
    const qrInterval = setInterval(() => {
      setQrFlash(true);
      setTimeout(() => setQrFlash(false), 600);
    }, 3000);
    return () => clearInterval(qrInterval);
  }, []);

  // Handle Real Biometric Trigger
  const handleBiometricTrigger = (sid: number) => {
    setSessionId(sid);
    setShowBiometricUnlock(true);
    setUnlockedBiometric(false);
  };

  // Simulate biometric signal received
  const handleSimulateSignal = () => {
    setSessionId(12345);
    setShowBiometricUnlock(true);
    setUnlockedBiometric(false);
  };

  // Callback for successful verification
  const handleVerificationSuccess = () => {
    setUnlockedBiometric(true);
    setTimeout(() => {
      setShowBiometricUnlock(false);
      setSessionId(null);
    }, 2000);
  };

  const handleVerificationCancel = () => {
    setShowBiometricUnlock(false);
    setSessionId(null);
  };

  // Simulate fingerprint/face unlock
  const handleBiometricUnlock = () => {
    setUnlockedBiometric(true);
    setTimeout(() => {
      setShowBiometricUnlock(false);
      alert('✓ Attendance Marked Successfully!');
    }, 1500);
  };

  const toggleBiometricMode = () => {
    setBiometricMode(biometricMode === 'fingerprint' ? 'face' : 'fingerprint');
    if (biometricMode === 'fingerprint') {
      setFacePrompt('Align Your Face');
    } else {
      setFacePrompt('Blink to Verify');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-start p-4 pb-24 pt-6">
      {/* Sub tabs controls */}
      <div className="w-full max-w-sm mb-6 flex bg-zinc-200/60 p-1 rounded-xl border border-gray-200">
        <button
          onClick={() => setActiveSubTab('checkin')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${activeSubTab === 'checkin'
              ? 'bg-white text-zinc-900 shadow-sm'
              : 'text-zinc-500 hover:text-zinc-950'
            }`}
        >
          <QrCode size={14} /> Live Check-In
        </button>
        <button
          onClick={() => setActiveSubTab('analytics')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${activeSubTab === 'analytics'
              ? 'bg-white text-zinc-900 shadow-sm'
              : 'text-zinc-500 hover:text-zinc-950'
            }`}
        >
          <BarChart3 size={14} /> Course Analytics
        </button>
      </div>

      {activeSubTab === 'checkin' ? (
        <div className="w-full flex flex-col items-center">
          {/* Status Indicator */}
          <div className="mb-6 text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-white rounded-full text-xs font-semibold border border-gray-200 shadow-sm">
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
              <span className="text-gray-600">
                {showBiometricUnlock ? 'Unlock with Biometric' : 'Awaiting Lecturer Scan'}
              </span>
            </div>
          </div>

          {/* Smart Card Area - Replaced with Live QR Generator */}
          <div className="w-full max-w-sm mb-6">
            <StudentQRGenerator onBiometricTrigger={handleBiometricTrigger} />
          </div>

          {/* Guest Mode Toggle */}
          <button
            onClick={toggleBiometricMode}
            className="text-xs text-blue-600 hover:text-blue-700 font-semibold mb-6 transition-colors"
          >
            Switch to {biometricMode === 'fingerprint' ? 'Face Liveness' : 'Fingerprint'} Mode
          </button>

          {/* Register Device Button */}
          <div className="mb-4">
            <Link href="/register-biometrics">
              <button className="px-6 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg font-bold transition-all text-xs border">
                Register Face / Touch Hardware
              </button>
            </Link>
          </div>

          {/* Trigger Biometric Unlock Button */}
          {!showBiometricUnlock && (
            <button
              onClick={handleSimulateSignal}
              className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all hover:shadow-lg hover:shadow-blue-600/20 text-xs active:scale-95"
            >
              Simulate Lecturer Signal
            </button>
          )}

          {/* Biometric Unlock Overlay */}
          {showBiometricUnlock && sessionId && (
            <BiometricPrompt
              sessionId={sessionId}
              hasFaceRegistered={false}
              hasFingerprintRegistered={false}
              onSuccess={handleVerificationSuccess}
              onCancel={handleVerificationCancel}
            />
          )}

          {/* Legacy/Simulated Overlay */}
          {showBiometricUnlock && !sessionId && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
              <div className="w-full max-w-sm">
                {biometricMode === 'fingerprint' ? (
                  <div className="bg-white rounded-2xl p-8 shadow-2xl border border-gray-200 text-center space-y-6">
                    <h2 className="text-xl font-bold text-gray-900">Biometric Unlock</h2>
                    <div className="flex justify-center">
                      <div className="relative w-28 h-28">
                        <Fingerprint
                          size={80}
                          className={`mx-auto transition-all duration-700 ${unlockedBiometric ? 'scale-110 text-emerald-500 animate-none' : 'scale-100 text-blue-600 animate-pulse'
                            }`}
                        />
                        {unlockedBiometric && (
                          <div className="absolute inset-0 animate-ping opacity-75 rounded-full border-4 border-emerald-500"></div>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-gray-500 font-medium">
                      {unlockedBiometric ? 'Fingerprint Verified!' : 'Place Your Finger on Reader'}
                    </p>
                    <button
                      onClick={handleBiometricUnlock}
                      disabled={unlockedBiometric}
                      className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-emerald-600 disabled:hover:bg-emerald-600 text-white rounded-xl font-bold transition-all text-xs shadow-md"
                    >
                      {unlockedBiometric ? '✓ Verified' : 'Authenticate'}
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-2xl p-8 shadow-2xl border border-gray-200 text-center space-y-6">
                    <h2 className="text-xl font-bold text-gray-900">Face Liveness</h2>
                    <div className="flex justify-center">
                      <div className="relative w-32 h-32 border-4 border-blue-500 rounded-full flex items-center justify-center bg-gray-50 overflow-hidden">
                        <Eye
                          size={56}
                          className={`transition-all duration-700 ${unlockedBiometric ? 'scale-110 text-emerald-500' : 'scale-100 text-blue-600 animate-pulse'
                            }`}
                        />
                        <div className="absolute inset-0 border-4 border-blue-500 rounded-full animate-spin opacity-20"></div>
                      </div>
                    </div>
                    <p className="text-xs text-gray-500 font-medium">{facePrompt}</p>
                    <p className="text-[10px] text-gray-400">For guest devices without native biometric readers</p>
                    <button
                      onClick={handleBiometricUnlock}
                      disabled={unlockedBiometric}
                      className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-emerald-600 disabled:hover:bg-emerald-600 text-white rounded-xl font-bold transition-all text-xs shadow-md"
                    >
                      {unlockedBiometric ? '✓ Verified' : 'Verify Face'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="w-full max-w-sm space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-gray-900">Course History</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAnalytics}
              disabled={loadingAnalytics}
              className="flex items-center gap-1.5 h-8 text-[11px]"
            >
              <RefreshCw size={12} className={loadingAnalytics ? 'animate-spin' : ''} /> Sync Stats
            </Button>
          </div>

          {loadingAnalytics ? (
            <div className="text-center py-12 text-zinc-400 animate-pulse font-medium text-xs">
              Retrieving academic registers...
            </div>
          ) : !analytics ? (
            <div className="text-center py-12 text-gray-500 text-xs">No analytics data available.</div>
          ) : (
            <div className="space-y-6">
              {/* Overall Stats Card */}
              <div className="bg-white border border-gray-200 p-6 rounded-2xl text-center space-y-4 shadow-sm">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Overall Attendance Rate</p>
                <div className="relative w-32 h-32 mx-auto flex items-center justify-center">
                  {/* Track circle */}
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      className="stroke-gray-100"
                      strokeWidth="8"
                      fill="transparent"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      className="stroke-blue-600 transition-all duration-1000 ease-out"
                      strokeWidth="8"
                      fill="transparent"
                      strokeDasharray={`${2 * Math.PI * 40}`}
                      strokeDashoffset={`${2 * Math.PI * 40 * (1 - analytics.overall_attendance_rate / 100)}`}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute text-center">
                    <span className="text-3xl font-extrabold text-gray-900">
                      {analytics.overall_attendance_rate}%
                    </span>
                    <p className="text-[9px] text-gray-400 font-semibold mt-0.5">
                      {analytics.total_attended}/{analytics.total_sessions} Classes
                    </p>
                  </div>
                </div>
              </div>

              {/* Unit Breakdown */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Unit Statistics</h3>
                {analytics.unit_stats?.length === 0 ? (
                  <p className="text-xs text-gray-400 py-4 text-center">No units assigned yet.</p>
                ) : (
                  analytics.unit_stats?.map((unit: any) => (
                    <div key={unit.unit_id} className="bg-white border border-gray-200 p-4 rounded-xl space-y-2 shadow-sm">
                      <div className="flex justify-between items-start">
                        <div className="text-left">
                          <h4 className="font-bold text-xs text-gray-900">{unit.code}</h4>
                          <p className="text-[10px] text-gray-400 truncate max-w-[200px]">{unit.name}</p>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${unit.attendance_percentage >= 75
                            ? 'bg-emerald-50 border-emerald-100 text-emerald-700'
                            : 'bg-amber-50 border-amber-100 text-amber-700'
                          }`}>
                          {unit.attendance_percentage}%
                        </span>
                      </div>

                      {/* Linear progress track */}
                      <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-1000 ${unit.attendance_percentage >= 75 ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          style={{ width: `${unit.attendance_percentage}%` }}
                        ></div>
                      </div>
                      <p className="text-[9px] text-gray-400 font-semibold text-left">
                        Attended {unit.sessions_attended} of {unit.sessions_held} lectures (Year {unit.year})
                      </p>
                    </div>
                  ))
                )}
              </div>

              {/* Recent History log */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Recent Activity</h3>
                <div className="space-y-2">
                  {analytics.recent_history?.length === 0 ? (
                    <p className="text-xs text-gray-400 py-4 text-center">No logs generated yet.</p>
                  ) : (
                    analytics.recent_history?.map((rec: any, idx: number) => (
                      <div key={idx} className="flex justify-between items-center p-3 bg-white border border-gray-200 rounded-xl text-xs shadow-sm">
                        <div className="text-left">
                          <p className="font-bold text-gray-800">{rec.course_code}</p>
                          <p className="text-[9px] text-gray-400 mt-0.5">
                            {new Date(rec.timestamp).toLocaleDateString()} {new Date(rec.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className={`font-bold uppercase text-[9px] px-2 py-0.5 rounded ${rec.biometric_verified
                              ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                              : 'bg-amber-50 text-amber-600 border border-amber-100'
                            }`}>
                            {rec.biometric_verified ? 'Verified' : 'Pending'}
                          </span>
                          <p className="text-[9px] text-gray-400 capitalize mt-1">
                            {rec.verification_method?.toLowerCase() || 'unverified'}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
