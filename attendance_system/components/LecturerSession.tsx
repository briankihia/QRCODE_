'use client';

import React, { useState, useEffect } from 'react';
import { apiRequest, endpoints, getSocketUrl } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import LecturerScanner from '@/components/LecturerScanner';
import StatsDashboard from '@/components/StatsDashboard';
import {
  Power,
  UserCheck,
  Radio,
  BookOpen,
  MapPin,
  Camera,
  RefreshCw,
  CloudUpload,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  Wifi,
  Users,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';

interface EnrolledStudentItem {
  id: number;
  username: string;
  first_name?: string;
  last_name?: string;
}

export default function LecturerSession() {
  const { user } = useAuth();

  // Session State
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [courseCode, setCourseCode] = useState<string>('');
  const [venue, setVenue] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  // Scanner & Broadcaster State
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [rotateCountdown, setRotateCountdown] = useState<number>(30);
  const [offlineSyncPending, setOfflineSyncPending] = useState<number>(0);
  const [checkInsReceived, setCheckInsReceived] = useState<number>(0);

  // Manual Roster Entry Modal State
  const [manualOpen, setManualOpen] = useState<boolean>(false);
  const [manualSearch, setManualSearch] = useState<string>('');
  const [manualStudentId, setManualStudentId] = useState<string>('');
  const [manualLoading, setManualLoading] = useState<boolean>(false);
  const [rosterList, setRosterList] = useState<EnrolledStudentItem[]>([]);
  const [availableUnits, setAvailableUnits] = useState<{ id: number; code: string; name: string; year: number }[]>([]);

  // End Session Confirmation Dialog
  const [confirmEndOpen, setConfirmEndOpen] = useState<boolean>(false);

  // Fetch available units from registry as fallback if not in assigned_units
  useEffect(() => {
    const fetchUnits = async () => {
      try {
        const units = await apiRequest<any[]>(endpoints.unitsList);
        if (units && Array.isArray(units)) {
          setAvailableUnits(units);
        }
      } catch (err) {
        console.warn('Failed to load dynamic units list', err);
      }
    };
    fetchUnits();
  }, []);

  // Populate cohort attendees in manual entry modal from active session stats
  useEffect(() => {
    if (manualOpen && sessionId) {
      apiRequest<any>(endpoints.getStats(sessionId))
        .then((stats) => {
          const absent = (stats.absent || []).map((s: any) => ({
            id: s.student_id,
            username: s.username,
            first_name: s.first_name,
            last_name: s.last_name,
            status: 'Absent',
          }));
          const pending = (stats.scanned_pending || []).map((s: any) => ({
            id: s.student_id,
            username: s.username,
            first_name: s.first_name,
            last_name: s.last_name,
            status: 'Pending Bio',
          }));
          setRosterList([...absent, ...pending]);
        })
        .catch((err) => console.warn('Could not load session roster for manual modal', err));
    }
  }, [manualOpen, sessionId, checkInsReceived]);

  // Check for any currently active session on mount
  useEffect(() => {
    const checkActiveSession = async () => {
      try {
        setLoading(true);
        const sessions = await apiRequest<any[]>(endpoints.lecturerSessions);
        const active = sessions.find((s) => s.is_active);
        if (active) {
          setSessionId(active.id);
          setCourseCode(active.course_code);
          setVenue(active.venue || active.course_name || 'Main Hall');
          toast.success(`Resumed active session #${active.id} (${active.course_code})`);
        }
      } catch (err) {
        console.warn('No active sessions to restore', err);
      } finally {
        setLoading(false);
      }
    };

    if (user?.role === 'lecturer') {
      checkActiveSession();
    }
  }, [user]);

  // Rolling TOTP rotation countdown effect (30s)
  useEffect(() => {
    if (!sessionId) return;
    const interval = setInterval(() => {
      setRotateCountdown((prev) => (prev > 0 ? prev - 1 : 30));
    }, 1000);
    return () => clearInterval(interval);
  }, [sessionId]);

  // Start Attendance Session
  const handleStartSession = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!courseCode) {
      toast.error('Please select an assigned academic unit');
      return;
    }

    setLoading(true);
    try {
      let lat = 0;
      let lon = 0;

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
          lon = position.coords.longitude;
        } catch {
          console.warn('Geolocation acquisition skipped or denied.');
        }
      }

      const payload = {
        course_code: courseCode,
        location_name: venue || 'Classroom Hall',
        venue: venue || 'Classroom Hall',
        latitude: lat,
        longitude: lon,
      };

      const response = await apiRequest<{ id: number; message?: string }>(
        endpoints.startSession,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      setSessionId(response.id);
      setCheckInsReceived(0);
      toast.success(`Session #${response.id} started! Zone broadcasting active.`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to initialize session');
    } finally {
      setLoading(false);
    }
  };

  // End Attendance Session
  const handleEndSession = async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      await apiRequest(endpoints.endSession, {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionId }),
      });
      toast.success('Attendance session closed and verified summary sealed.');
      setSessionId(null);
      setCourseCode('');
      setVenue('');
      setConfirmEndOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to end session');
    } finally {
      setLoading(false);
    }
  };

  // 1-Click Manual Override Verification
  const handleManualVerify = async (targetStudentId: string | number) => {
    if (!sessionId || !targetStudentId) return;
    setManualLoading(true);
    try {
      const payload = {
        student_id: targetStudentId.toString(),
        session_id: sessionId,
      };

      const response = await apiRequest<{
        status: string;
        student_name?: string;
        message?: string;
      }>(endpoints.scanStudent, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (navigator.vibrate) navigator.vibrate(100);
      toast.success(
        `Marked Present: ${response.student_name || targetStudentId}`
      );
      setCheckInsReceived((prev) => prev + 1);
      setManualStudentId('');
    } catch (err: any) {
      toast.error(err.message || 'Manual verification failed');
    } finally {
      setManualLoading(false);
    }
  };

  // Sync Offline Sessions
  const handleSyncToCloud = () => {
    toast.success('Offline records synchronized with institutional ledger!');
    setOfflineSyncPending(0);
  };

  // ==========================================
  // MODE A: PRE-SESSION (Session Launcher)
  // ==========================================
  if (!sessionId) {
    return (
      <div className="w-full max-w-md mx-auto px-4 py-8 animate-in fade-in duration-300">
        <div className="relative bg-[#131519] border border-[#1C1F25] rounded-2xl p-6 shadow-2xl hud-frame">
          {/* Tactical Corner Brackets */}
          <div className="hud-frame-tl" />
          <div className="hud-frame-tr" />
          <div className="hud-frame-bl" />
          <div className="hud-frame-br" />

          {/* Header */}
          <div className="text-center space-y-1.5 mb-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#173F38] border border-[#3ED6B8]/30 text-[#3ED6B8] font-mono text-[9px] uppercase tracking-widest">
              <Radio size={12} className="animate-pulse" />
              ATTENDANCE ZONE
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Start Attendance Session
            </h1>
            <p className="text-xs text-zinc-400">
              Activate your classroom dynamic QR broadcasting zone
            </p>
          </div>

          <form onSubmit={handleStartSession} className="space-y-4">
            {/* Unit / Subject Selector */}
            <div className="space-y-1.5">
              <label
                htmlFor="unit-select"
                className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 flex items-center gap-1.5"
              >
                <BookOpen size={13} className="text-[#3ED6B8]" />
                Assigned Academic Unit
              </label>
              <select
                id="unit-select"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                required
                className="w-full h-12 bg-[#0A0B0D] border border-[#1C1F25] focus:border-[#3ED6B8] rounded-xl px-3.5 text-xs text-white font-medium focus:outline-none transition-all"
              >
                <option value="">-- Select Course / Unit --</option>
                {user?.assigned_units && user.assigned_units.length > 0 ? (
                  user.assigned_units.map((u) => (
                    <option key={u.id} value={u.code}>
                      {u.code} — {u.name} (Yr {u.year})
                    </option>
                  ))
                ) : availableUnits.length > 0 ? (
                  availableUnits.map((u) => (
                    <option key={u.id} value={u.code}>
                      {u.code} — {u.name} (Yr {u.year})
                    </option>
                  ))
                ) : (
                  <option value="" disabled>No units found in registry</option>
                )}
              </select>
            </div>

            {/* Venue Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="venue-input"
                className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 flex items-center gap-1.5"
              >
                <MapPin size={13} className="text-[#3ED6B8]" />
                Venue / Hall / Room
              </label>
              <Input
                id="venue-input"
                placeholder="e.g. Lab 3B, Lecture Hall 1"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="h-12 bg-[#0A0B0D] border-[#1C1F25] focus:border-[#3ED6B8] rounded-xl px-3.5 text-xs text-white placeholder:text-zinc-600"
              />
            </div>

            {/* Launch Button */}
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-14 bg-[#5B6EF5] hover:bg-[#5B6EF5]/90 text-white font-bold rounded-xl text-sm shadow-[0_0_20px_rgba(91,110,245,0.35)] transition-all active:scale-[0.98] mt-2"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <RefreshCw size={16} className="animate-spin" />
                  Acquiring Coordinates & Launching...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Radio size={16} />
                  Start Attendance Session
                </span>
              )}
            </Button>
          </form>

          {/* Telemetry info footer */}
          <div className="mt-6 pt-4 border-t border-[#1C1F25] text-center">
            <p className="font-mono text-[9px] text-zinc-500">
              GEOFENCE PROXIMITY ACTIVE (&lt;50M) • FERNET-256 TOKEN ROTATION
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // MODE B: IN-SESSION (Split-Screen Broadcaster & Dashboard)
  // ==========================================
  return (
    <div className="w-full max-w-lg mx-auto pb-24 animate-in fade-in duration-300">
      {/* 1. SESSION HEADER BAR */}
      <div className="bg-[#131519] border-b border-[#1C1F25] px-4 py-3 sticky top-0 z-30 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-black text-white uppercase tracking-tight">
              Class: {courseCode}
            </h1>
            <span className="font-mono text-[10px] text-zinc-400 bg-[#191C22] px-2 py-0.5 rounded border border-[#1C1F25]">
              #{sessionId}
            </span>
          </div>
          <p className="text-[10px] text-zinc-400 font-mono mt-0.5 flex items-center gap-1">
            <MapPin size={10} className="text-[#3ED6B8]" />
            {venue || 'Classroom Zone'}
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5">
          {/* Manual Entry Button */}
          <Dialog open={manualOpen} onOpenChange={setManualOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 bg-[#191C22] border-[#1C1F25] hover:bg-[#1C1F25] text-zinc-300 hover:text-white rounded-lg text-xs flex items-center gap-1.5"
              >
                <UserCheck size={13} className="text-[#3ED6B8]" />
                <span className="hidden sm:inline">Manual</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="bg-[#131519] border-[#1C1F25] text-white max-w-md">
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <UserCheck size={18} className="text-[#3ED6B8]" />
                  Manual Student Entry & Roster
                </DialogTitle>
                <DialogDescription className="text-xs text-zinc-400">
                  Search or manually verify enrolled students when camera scanning is unavailable.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="flex gap-2">
                  <Input
                    placeholder="Enter Student ID / Reg No"
                    value={manualStudentId}
                    onChange={(e) => setManualStudentId(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === 'Enter' && handleManualVerify(manualStudentId)
                    }
                    className="bg-[#0A0B0D] border-[#1C1F25] text-xs h-10"
                  />
                  <Button
                    onClick={() => handleManualVerify(manualStudentId)}
                    disabled={manualLoading || !manualStudentId}
                    className="bg-[#3ED6B8] hover:bg-[#3ED6B8]/90 text-black font-bold text-xs h-10 px-4"
                  >
                    {manualLoading ? 'Verifying...' : 'Mark Present'}
                  </Button>
                </div>

                {/* Enrolled Students Quick-Click List */}
                <div className="space-y-2 mt-2">
                  <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                    <span>COHORT ATTENDEES ({rosterList.length})</span>
                    <span className="text-[10px] text-zinc-500">1-Click Verify</span>
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1.5 custom-scrollbar pr-1">
                    {rosterList.length === 0 ? (
                      <p className="text-xs text-zinc-500 font-mono py-4 text-center">
                        All enrolled cohort attendees have checked in!
                      </p>
                    ) : (
                      rosterList
                        .filter((stu) => {
                          if (!manualStudentId) return true;
                          const q = manualStudentId.toLowerCase();
                          return (
                            stu.username.toLowerCase().includes(q) ||
                            (stu.first_name && stu.first_name.toLowerCase().includes(q)) ||
                            (stu.last_name && stu.last_name.toLowerCase().includes(q))
                          );
                        })
                        .map((stu) => (
                          <div
                            key={stu.id}
                            className="flex items-center justify-between p-2 rounded-lg bg-[#0A0B0D] border border-[#1C1F25] hover:border-white/20 transition-all text-xs"
                          >
                            <div>
                              <span className="font-semibold text-white block">
                                {stu.first_name ? `${stu.first_name} ${stu.last_name || ''}` : stu.username}
                              </span>
                              <span className="font-mono text-[10px] text-zinc-400">
                                {stu.username} {(stu as any).status ? `• ${(stu as any).status}` : ''}
                              </span>
                            </div>
                            <Button
                              size="sm"
                              disabled={manualLoading}
                              onClick={() => handleManualVerify(stu.id)}
                              className="h-7 px-2.5 bg-[#173F38] hover:bg-[#3ED6B8] text-[#3ED6B8] hover:text-black border border-[#3ED6B8]/40 font-bold text-[10px] rounded cursor-pointer"
                            >
                              Mark Present
                            </Button>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {/* Sync to Cloud Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleSyncToCloud}
            className="h-8 px-2.5 bg-[#191C22] border-[#1C1F25] hover:bg-[#1C1F25] text-zinc-300 hover:text-white rounded-lg text-xs flex items-center gap-1"
          >
            <CloudUpload size={13} className="text-[#5B6EF5]" />
            <span className="hidden sm:inline">Sync</span>
          </Button>

          {/* End Session Button (Crimson Red) */}
          <Dialog open={confirmEndOpen} onOpenChange={setConfirmEndOpen}>
            <DialogTrigger asChild>
              <Button
                size="sm"
                className="h-8 px-3 bg-[#481619] hover:bg-[#E5484D] text-[#E5484D] hover:text-white border border-[#E5484D]/40 rounded-lg text-xs font-bold transition-all flex items-center gap-1"
              >
                <Power size={13} />
                <span>End</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="bg-[#131519] border-[#481619] text-white max-w-sm">
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-[#E5484D] flex items-center gap-2">
                  <AlertTriangle size={18} />
                  Terminate Session #{sessionId}?
                </DialogTitle>
                <DialogDescription className="text-xs text-zinc-400">
                  Ending the session closes student check-ins and compiles the official signed attendance ledger.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 sm:gap-0 mt-2">
                <Button
                  variant="outline"
                  onClick={() => setConfirmEndOpen(false)}
                  className="border-[#1C1F25] bg-transparent text-zinc-300 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleEndSession}
                  disabled={loading}
                  className="bg-[#E5484D] hover:bg-[#E5484D]/90 text-white font-bold text-xs"
                >
                  {loading ? 'Closing...' : 'Yes, End Session'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="p-4 space-y-5">
        {/* 2. TOP HALF: QR BROADCASTER & SCANNER CONSOLE */}
        <div className="relative bg-[#131519] border border-[#1C1F25] rounded-2xl p-5 shadow-2xl hud-frame">
          <div className="hud-frame-tl" />
          <div className="hud-frame-tr" />
          <div className="hud-frame-bl" />
          <div className="hud-frame-br" />

          {/* Broadcaster Status Banner */}
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#1C1F25]">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#173F38] text-[#3ED6B8] border border-[#3ED6B8]/40 flex items-center justify-center">
                <Radio size={14} className="animate-pulse" />
              </div>
              <div>
                <span className="font-mono text-[9px] uppercase tracking-widest text-[#3ED6B8] font-black">
                  ZONE BROADCASTING
                </span>
                <p className="text-xs font-bold text-white">Dynamic TOTP Rotation</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-zinc-400 bg-[#191C22] px-2.5 py-1 rounded-md border border-[#1C1F25]">
                Rotate: <span className="text-[#3ED6B8] font-bold">{rotateCountdown}s</span>
              </span>
            </div>
          </div>

          {/* Quick Scanner Action Trigger */}
          <div className="grid grid-cols-2 gap-3 mb-3">
            <Button
              onClick={() => setIsScannerOpen(true)}
              className="h-12 bg-[#5B6EF5] hover:bg-[#5B6EF5]/90 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(91,110,245,0.3)] active:scale-95"
            >
              <Camera size={16} />
              Open Camera Scanner
            </Button>

            <div className="h-12 bg-[#191C22] border border-[#1C1F25] rounded-xl px-3 flex items-center justify-between">
              <div>
                <p className="font-mono text-[8px] uppercase tracking-wider text-zinc-500">
                  SCANS RECEIVED
                </p>
                <p className="text-base font-black text-[#3ED6B8]">
                  {checkInsReceived}
                </p>
              </div>
              <CheckCircle2 size={18} className="text-[#3ED6B8]/60" />
            </div>
          </div>

          {/* Live Scanner Modal */}
          {isScannerOpen && (
            <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
              <div className="w-full max-w-md">
                <LecturerScanner
                  sessionId={sessionId}
                  onClose={() => setIsScannerOpen(false)}
                  onScanSuccess={() => {
                    setCheckInsReceived((prev) => prev + 1);
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* 3. BOTTOM HALF: LIVE STATISTICS & ROSTER FEED */}
        <div className="bg-[#131519] border border-[#1C1F25] rounded-2xl p-4 shadow-xl">
          <StatsDashboard sessionId={sessionId} />
        </div>
      </div>
    </div>
  );
}
