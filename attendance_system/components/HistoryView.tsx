'use client';

import React, { useState, useEffect } from 'react';
import {
  CalendarDays,
  Clock,
  MapPin,
  Users,
  ChevronRight,
  ArrowLeft,
  Download,
  CheckCircle2,
  XCircle,
  Radio,
  FileText,
  ShieldCheck,
  RefreshCw,
  Search,
  Fingerprint,
  Camera,
  UserCheck,
  Check,
} from 'lucide-react';
import { apiRequest, endpoints, getApiBaseUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { downloadAttendancePDF } from '@/lib/downloadPdf';

// Types
interface AttendanceRecord {
  id: number;
  student: number;
  student_username: string;
  first_name?: string;
  last_name?: string;
  lecturer_scanned: boolean;
  biometric_verified: boolean;
  verification_method?: string;
  total_duration?: number;
  timestamp: string;
}

interface LectureSession {
  id: number;
  course_code: string;
  course_name?: string;
  venue: string;
  start_time: string;
  end_time?: string;
  is_active: boolean;
  student_count?: number;
}

interface UnverifiedStudent {
  id: number;
  username: string;
  first_name?: string;
  last_name?: string;
}

interface LectureSessionDetail extends LectureSession {
  attendance_records: AttendanceRecord[];
  unverified_students?: UnverifiedStudent[];
}

interface StudentAnalytics {
  overall_attendance_rate: number;
  total_attended: number;
  total_sessions: number;
  unit_stats: Array<{
    unit_id: number;
    code: string;
    name: string;
    year: number;
    sessions_held: number;
    sessions_attended: number;
    attendance_percentage: number;
  }>;
  recent_history: Array<{
    course_code: string;
    course_name?: string;
    lecturer_name?: string;
    venue?: string;
    timestamp: string;
    biometric_verified: boolean;
    verification_method?: string;
  }>;
}

export default function HistoryView({
  userRole,
}: {
  userRole: 'student' | 'lecturer' | 'admin';
}) {
  // Common State
  const [loading, setLoading] = useState<boolean>(true);

  // Student State
  const [studentAnalytics, setStudentAnalytics] = useState<StudentAnalytics | null>(null);
  const [filterStudentStatus, setFilterStudentStatus] = useState<'all' | 'present' | 'pending'>('all');

  // Lecturer State
  const [sessions, setSessions] = useState<LectureSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<LectureSessionDetail | null>(null);
  const [view, setView] = useState<'list' | 'detail'>('list');
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);
  const [lecturerSearch, setLecturerSearch] = useState<string>('');
  const [manualInput, setManualInput] = useState<string>('');
  const [isManualMarking, setIsManualMarking] = useState<boolean>(false);
  const [activeLedgerTab, setActiveLedgerTab] = useState<'verified' | 'unverified'>('verified');
  const [detailFilterSearch, setDetailFilterSearch] = useState<string>('');

  // 1. Fetch Student History
  useEffect(() => {
    if (userRole === 'student') {
      const fetchStudentHistory = async () => {
        setLoading(true);
        try {
          const data = await apiRequest<StudentAnalytics>(
            endpoints.studentAnalytics
          );
          setStudentAnalytics(data);
        } catch (error) {
          console.warn('Failed to load student analytics:', error);
        } finally {
          setLoading(false);
        }
      };
      fetchStudentHistory();
    }
  }, [userRole]);

  // 2. Fetch Lecturer Sessions
  useEffect(() => {
    if (userRole === 'lecturer' && view === 'list') {
      const fetchLecturerSessions = async () => {
        setLoading(true);
        try {
          const data = await apiRequest<LectureSession[]>(
            endpoints.lecturerSessions
          );
          setSessions(data);
        } catch (error) {
          console.warn('Failed to fetch lecturer sessions:', error);
        } finally {
          setLoading(false);
        }
      };
      fetchLecturerSessions();
    }
  }, [userRole, view]);

  // Click on a session in Lecturer list
  const handleSessionClick = async (sessionId: number) => {
    setLoading(true);
    try {
      const data = await apiRequest<LectureSessionDetail>(
        endpoints.lecturerSessionDetails(sessionId)
      );
      setSelectedSession(data);
      setView('detail');
    } catch (error: any) {
      toast.error('Failed to load session details');
    } finally {
      setLoading(false);
    }
  };

  // End an active session from history list
  const handleEndSession = async (sessionId: number) => {
    try {
      setLoading(true);
      await apiRequest(endpoints.endSession, {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionId }),
      });
      toast.success('Session concluded successfully.');
      setSelectedSession((prev) =>
        prev ? { ...prev, is_active: false } : null
      );
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, is_active: false } : s))
      );
    } catch (e) {
      toast.error('Failed to conclude session');
    } finally {
      setLoading(false);
    }
  };

  // Export PDF from Detail View
  const handleExportPDF = async (sessionId: number) => {
    try {
      setIsExportingPDF(true);
      await downloadAttendancePDF(sessionId, selectedSession?.course_code || 'Session');
    } catch (error: any) {
      toast.error(error.message || 'Error exporting PDF');
    } finally {
      setIsExportingPDF(false);
    }
  };

  // Manual Mark Student Present in History
  const handleManualMarkInHistory = async (targetStudentId: string | number, studentName?: string) => {
    if (!selectedSession) return;
    try {
      setIsManualMarking(true);
      const res = await apiRequest<{ status: string; message?: string; student_name?: string }>(
        endpoints.scanStudent,
        {
          method: 'POST',
          body: JSON.stringify({
            session_id: selectedSession.id,
            student_id: targetStudentId.toString(),
          }),
        }
      );
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(80);
      }
      toast.success(res.message || `Marked present: ${studentName || targetStudentId}`);
      setManualInput('');
      const refreshed = await apiRequest<LectureSessionDetail>(
        endpoints.lecturerSessionDetails(selectedSession.id)
      );
      setSelectedSession(refreshed);
    } catch (err: any) {
      toast.error(err.message || 'Failed to mark student present');
    } finally {
      setIsManualMarking(false);
    }
  };

  // ==========================================
  // STUDENT VIEW: Verified Timeline
  // ==========================================
  if (userRole === 'student') {
    const records = studentAnalytics?.recent_history || [];
    const filteredRecords = records.filter((r) => {
      if (filterStudentStatus === 'present') return r.biometric_verified;
      if (filterStudentStatus === 'pending') return !r.biometric_verified;
      return true;
    });

    return (
      <div className="w-full max-w-md mx-auto px-4 py-6 space-y-5 animate-in fade-in duration-300">
        {/* Header */}
        <div className="border-b border-[#1C1F25] pb-3">
          <div className="flex items-center gap-1.5 font-mono text-[9px] text-[#3ED6B8] uppercase tracking-widest font-black">
            <span>VERIFIED TIMELINE</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#3ED6B8]" />
          </div>
          <h1 className="text-xl font-black text-white tracking-tight">
            Attendance History
          </h1>
          <p className="text-xs text-zinc-400">
            Cryptographic ledger of your academic presence records
          </p>
        </div>

        {/* Overall KPI Compliance Banner */}
        {studentAnalytics && (
          <div className="relative bg-[#131519] border border-[#1C1F25] rounded-2xl p-4 shadow-xl hud-frame">
            <div className="hud-frame-tl" />
            <div className="hud-frame-tr" />
            <div className="hud-frame-bl" />
            <div className="hud-frame-br" />

            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500 font-bold">
                  OVERALL COMPLIANCE RATE
                </span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-3xl font-black text-[#3ED6B8]">
                    {studentAnalytics.overall_attendance_rate}%
                  </span>
                  <span className="text-xs font-mono text-zinc-400">
                    ({studentAnalytics.total_attended} /{' '}
                    {studentAnalytics.total_sessions} Classes)
                  </span>
                </div>
              </div>

              <div className="w-12 h-12 rounded-xl bg-[#173F38] border border-[#3ED6B8]/30 flex items-center justify-center text-[#3ED6B8]">
                <ShieldCheck size={24} />
              </div>
            </div>

            {/* Linear Progress */}
            <div className="w-full h-1.5 bg-[#0A0B0D] rounded-full overflow-hidden mt-3 border border-white/5">
              <div
                className="h-full bg-gradient-to-r from-[#5B6EF5] to-[#3ED6B8] rounded-full transition-all duration-1000"
                style={{
                  width: `${studentAnalytics.overall_attendance_rate}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Filter Pills */}
        <div className="flex gap-1.5 bg-[#131519] p-1 rounded-xl border border-[#1C1F25]">
          {(
            [
              { id: 'all', label: `All (${records.length})` },
              {
                id: 'present',
                label: `Present (${records.filter((r) => r.biometric_verified).length})`,
              },
              {
                id: 'pending',
                label: `Pending Bio (${records.filter((r) => !r.biometric_verified).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterStudentStatus(tab.id)}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                filterStudentStatus === tab.id
                  ? 'bg-[#191C22] text-[#3ED6B8] border border-[#3ED6B8]/30 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Timeline Cards Feed */}
        {loading ? (
          <div className="text-center py-12 font-mono text-xs text-zinc-500 animate-pulse">
            Querying student presence ledger...
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="bg-[#131519] border border-[#1C1F25] rounded-2xl p-8 text-center space-y-2">
            <Clock size={28} className="mx-auto text-zinc-600" />
            <p className="text-xs text-zinc-400 font-mono">
              No attendance records recorded yet.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRecords.map((item, idx) => (
              <div
                key={idx}
                className="bg-[#131519] border border-[#1C1F25] hover:border-white/20 rounded-xl p-4 transition-all shadow-sm space-y-2.5"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-white tracking-tight">
                      {item.course_code}
                    </h3>
                    <p className="text-xs text-zinc-400">
                      {item.course_name || 'Classroom Lecture'}
                    </p>
                  </div>

                  {/* Status Pill */}
                  <span
                    className={`font-mono text-[9px] font-bold px-2.5 py-1 rounded-md border ${
                      item.biometric_verified
                        ? 'bg-[#173F38] text-[#3ED6B8] border-[#3ED6B8]/40'
                        : 'bg-[#3D2E0B] text-[#F5A524] border-[#F5A524]/40'
                    }`}
                  >
                    {item.biometric_verified ? 'PRESENT' : 'PENDING BIO'}
                  </span>
                </div>

                {/* Info Grid */}
                <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-400 font-mono pt-1 border-t border-[#1C1F25]">
                  <div className="flex items-center gap-1.5">
                    <CalendarDays size={12} className="text-[#3ED6B8]" />
                    <span>
                      {new Date(item.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock size={12} className="text-[#3ED6B8]" />
                    <span>
                      {new Date(item.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin size={12} className="text-zinc-500" />
                    <span>{item.venue || 'Classroom Zone'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {item.verification_method === 'FACE' ? (
                      <Camera size={12} className="text-[#5B6EF5]" />
                    ) : (
                      <Fingerprint size={12} className="text-[#5B6EF5]" />
                    )}
                    <span className="uppercase text-[#5B6EF5] font-bold">
                      {item.verification_method || 'DYNAMIC QR'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // LECTURER VIEW: DETAIL VIEW (Drill Down)
  // ==========================================
  if (view === 'detail' && selectedSession) {
    const presentCount = selectedSession.attendance_records.filter(
      (r) => r.biometric_verified
    ).length;
    const pendingCount = selectedSession.attendance_records.filter(
      (r) => !r.biometric_verified
    ).length;
    const unverifiedCount = selectedSession.unverified_students?.length || 0;

    const query = detailFilterSearch.toLowerCase();
    const filteredVerifiedRecords = selectedSession.attendance_records.filter((rec) => {
      const name = `${rec.first_name || ''} ${rec.last_name || ''}`.toLowerCase();
      const uname = (rec.student_username || '').toLowerCase();
      return name.includes(query) || uname.includes(query);
    });

    const filteredUnverifiedStudents = (selectedSession.unverified_students || []).filter((stu) => {
      const name = `${stu.first_name || ''} ${stu.last_name || ''}`.toLowerCase();
      const uname = (stu.username || '').toLowerCase();
      return name.includes(query) || uname.includes(query);
    });

    return (
      <div className="w-full max-w-lg mx-auto px-4 py-6 space-y-5 animate-in fade-in duration-300">
        {/* Back and Action Bar */}
        <div className="flex items-center justify-between border-b border-[#1C1F25] pb-3">
          <button
            onClick={() => {
              setSelectedSession(null);
              setView('list');
            }}
            className="flex items-center gap-1.5 text-xs font-mono text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={14} />
            Back to Sessions
          </button>

          <div className="flex items-center gap-2">
            {selectedSession.is_active && (
              <Button
                size="sm"
                onClick={() => handleEndSession(selectedSession.id)}
                className="h-8 px-3 bg-[#481619] hover:bg-[#E5484D] text-[#E5484D] hover:text-white border border-[#E5484D]/40 rounded-lg text-xs font-bold"
              >
                End Session
              </Button>
            )}

            <Button
              size="sm"
              onClick={() => handleExportPDF(selectedSession.id)}
              disabled={isExportingPDF}
              className="h-8 px-3 bg-[#191C22] hover:bg-[#1C1F25] text-zinc-200 border border-white/10 rounded-lg text-xs flex items-center gap-1.5"
            >
              <Download size={13} className="text-[#3ED6B8]" />
              {isExportingPDF ? 'Exporting...' : 'Export PDF'}
            </Button>
          </div>
        </div>

        {/* Session Card Overview */}
        <div className="bg-[#131519] border border-[#1C1F25] rounded-2xl p-5 shadow-xl space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-black text-white">
                  {selectedSession.course_code}
                </h1>
                <span className="font-mono text-[10px] text-zinc-400 bg-[#0A0B0D] px-2 py-0.5 rounded border border-[#1C1F25]">
                  #{selectedSession.id}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                {selectedSession.course_name || 'Academic Lecture Session'}
              </p>
            </div>

            {selectedSession.is_active ? (
              <span className="font-mono text-[9px] font-bold text-[#3ED6B8] bg-[#173F38] px-2.5 py-1 rounded-md border border-[#3ED6B8]/40 animate-pulse flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#3ED6B8]" />
                LIVE
              </span>
            ) : (
              <span className="font-mono text-[9px] text-zinc-400 bg-[#191C22] px-2 py-1 rounded-md border border-[#1C1F25]">
                ENDED
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1C1F25] text-xs font-mono text-zinc-400">
            <div className="flex items-center gap-1.5">
              <CalendarDays size={13} className="text-[#3ED6B8]" />
              <span>
                {new Date(selectedSession.start_time).toLocaleDateString()}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin size={13} className="text-[#3ED6B8]" />
              <span>{selectedSession.venue}</span>
            </div>
          </div>
        </div>

        {/* Attendance Breakdown Pills */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-[#131519] p-3 rounded-xl border border-[#1C1F25] flex items-center justify-between">
            <div>
              <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500 font-bold">
                PRESENT ATTENDEES
              </span>
              <p className="text-xl font-black text-[#3ED6B8] mt-0.5">
                {presentCount}
              </p>
            </div>
            <CheckCircle2 size={20} className="text-[#3ED6B8]/60" />
          </div>

          <div className="bg-[#131519] p-3 rounded-xl border border-[#1C1F25] flex items-center justify-between">
            <div>
              <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500 font-bold">
                PENDING BIO
              </span>
              <p className="text-xl font-black text-[#F5A524] mt-0.5">
                {pendingCount}
              </p>
            </div>
            <Clock size={20} className="text-[#F5A524]/60" />
          </div>
        </div>

        {/* Ledger Header & Tab Switcher */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 bg-[#0A0B0D] p-1 rounded-lg border border-[#1C1F25]">
              <button
                onClick={() => setActiveLedgerTab('verified')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeLedgerTab === 'verified'
                    ? 'bg-[#191C22] text-[#3ED6B8] border border-[#3ED6B8]/30 shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Verified Attendees ({selectedSession.attendance_records.length})
              </button>
              <button
                onClick={() => setActiveLedgerTab('unverified')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeLedgerTab === 'unverified'
                    ? 'bg-[#191C22] text-[#F5A524] border border-[#F5A524]/30 shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Unverified Cohort ({unverifiedCount})
              </button>
            </div>
          </div>

          {/* Quick Manual Entry Bar when on Unverified tab */}
          {activeLedgerTab === 'unverified' && (
            <div className="bg-[#131519] border border-[#1C1F25] rounded-xl p-3 space-y-2">
              <span className="font-mono text-[9px] uppercase tracking-wider text-[#3ED6B8] font-bold flex items-center gap-1">
                <UserCheck size={12} />
                Direct Student Override Check-in
              </span>
              <div className="flex gap-2">
                <Input
                  placeholder="Enter Student Reg No or ID (e.g. CS101/01)"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === 'Enter' &&
                    manualInput &&
                    handleManualMarkInHistory(manualInput)
                  }
                  className="bg-[#0A0B0D] border-[#1C1F25] text-xs h-9"
                />
                <Button
                  size="sm"
                  disabled={isManualMarking || !manualInput}
                  onClick={() => handleManualMarkInHistory(manualInput)}
                  className="h-9 px-3 bg-[#3ED6B8] hover:bg-[#3ED6B8]/90 text-black font-bold text-xs shrink-0 cursor-pointer"
                >
                  {isManualMarking ? 'Marking...' : 'Mark Present'}
                </Button>
              </div>
            </div>
          )}

          {/* Filter Search */}
          <div className="relative">
            <Search
              size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
            />
            <Input
              placeholder={
                activeLedgerTab === 'verified'
                  ? 'Filter verified attendees by name or ID...'
                  : 'Search unverified cohort by name or ID...'
              }
              value={detailFilterSearch}
              onChange={(e) => setDetailFilterSearch(e.target.value)}
              className="h-9 pl-8 bg-[#0A0B0D] border-[#1C1F25] text-xs text-white placeholder:text-zinc-600 rounded-lg"
            />
          </div>

          {/* Table / List */}
          <div className="bg-[#131519] border border-[#1C1F25] rounded-xl overflow-hidden divide-y divide-[#1C1F25] max-h-[350px] overflow-y-auto custom-scrollbar">
            {activeLedgerTab === 'verified' ? (
              // VERIFIED TAB
              filteredVerifiedRecords.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8 font-mono">
                  No verified attendees match the search filter.
                </p>
              ) : (
                filteredVerifiedRecords.map((rec) => {
                  const studentName =
                    rec.first_name && rec.last_name
                      ? `${rec.first_name} ${rec.last_name}`
                      : rec.student_username;
                  return (
                    <div
                      key={rec.id}
                      className="p-3 flex items-center justify-between hover:bg-[#191C22] transition-colors"
                    >
                      <div>
                        <p className="text-xs font-bold text-white">
                          {studentName}
                        </p>
                        <p className="font-mono text-[9px] text-zinc-500 mt-0.5">
                          ID: {rec.student_username} •{' '}
                          {new Date(rec.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {rec.verification_method && ` • ${rec.verification_method}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded border ${
                            rec.biometric_verified
                              ? 'bg-[#173F38] text-[#3ED6B8] border-[#3ED6B8]/40'
                              : 'bg-[#3D2E0B] text-[#F5A524] border-[#F5A524]/40'
                          }`}
                        >
                          {rec.biometric_verified ? 'VERIFIED' : 'PENDING BIO'}
                        </span>

                        {!rec.biometric_verified && (
                          <Button
                            size="sm"
                            disabled={isManualMarking}
                            onClick={() =>
                              handleManualMarkInHistory(rec.student, studentName)
                            }
                            className="h-6 px-2 bg-[#173F38] hover:bg-[#3ED6B8] text-[#3ED6B8] hover:text-black border border-[#3ED6B8]/40 font-mono font-bold text-[9px] rounded flex items-center gap-1 cursor-pointer"
                            title="Approve pending verification"
                          >
                            <Check size={10} />
                            Approve
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              // UNVERIFIED COHORT TAB
              filteredUnverifiedStudents.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8 font-mono">
                  {unverifiedCount === 0
                    ? 'All enrolled cohort students have been verified!'
                    : 'No unverified cohort students match search.'}
                </p>
              ) : (
                filteredUnverifiedStudents.map((stu) => {
                  const studentName =
                    stu.first_name && stu.last_name
                      ? `${stu.first_name} ${stu.last_name}`
                      : stu.username;
                  return (
                    <div
                      key={stu.id}
                      className="p-3 flex items-center justify-between hover:bg-[#191C22] transition-colors"
                    >
                      <div>
                        <p className="text-xs font-bold text-white">
                          {studentName}
                        </p>
                        <p className="font-mono text-[9px] text-zinc-500 mt-0.5">
                          ID: {stu.username} • Enrolled Cohort
                        </p>
                      </div>

                      <Button
                        size="sm"
                        disabled={isManualMarking}
                        onClick={() =>
                          handleManualMarkInHistory(stu.id, studentName)
                        }
                        className="h-7 px-2.5 bg-[#173F38] hover:bg-[#3ED6B8] text-[#3ED6B8] hover:text-black border border-[#3ED6B8]/40 font-mono font-bold text-[10px] rounded flex items-center gap-1 shadow-sm active:scale-95 cursor-pointer"
                        title="Mark student present manually"
                      >
                        <Check size={11} />
                        <span>Mark Present</span>
                      </Button>
                    </div>
                  );
                })
              )
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // LECTURER VIEW: LIST VIEW (Managed Sessions)
  // ==========================================
  const filteredSessions = sessions.filter(
    (s) =>
      s.course_code.toLowerCase().includes(lecturerSearch.toLowerCase()) ||
      (s.venue && s.venue.toLowerCase().includes(lecturerSearch.toLowerCase()))
  );

  return (
    <div className="w-full max-w-lg mx-auto px-4 py-6 space-y-5 animate-in fade-in duration-300">
      {/* Header */}
      <div className="border-b border-[#1C1F25] pb-3">
        <div className="flex items-center gap-1.5 font-mono text-[9px] text-[#3ED6B8] uppercase tracking-widest font-black">
          <span>FACILITATOR LOG</span>
          <span className="w-1.5 h-1.5 rounded-full bg-[#3ED6B8]" />
        </div>
        <h1 className="text-xl font-black text-white tracking-tight">
          Managed Sessions
        </h1>
        <p className="text-xs text-zinc-400">
          Review, resume ongoing classes, or download certified PDF sheets
        </p>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
        />
        <Input
          placeholder="Search by course code or venue..."
          value={lecturerSearch}
          onChange={(e) => setLecturerSearch(e.target.value)}
          className="h-10 pl-9 bg-[#131519] border-[#1C1F25] text-xs text-white placeholder:text-zinc-600 rounded-xl"
        />
      </div>

      {/* Sessions List */}
      {loading && sessions.length === 0 ? (
        <div className="text-center py-12 font-mono text-xs text-zinc-500 animate-pulse">
          Loading instructional sessions archive...
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="bg-[#131519] border border-[#1C1F25] rounded-2xl p-8 text-center space-y-2">
          <Clock size={28} className="mx-auto text-zinc-600" />
          <p className="text-xs text-zinc-400 font-mono">
            No class sessions registered yet.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSessions.map((session) => (
            <div
              key={session.id}
              onClick={() => handleSessionClick(session.id)}
              className="group bg-[#131519] border border-[#1C1F25] hover:border-[#3ED6B8]/40 rounded-xl p-4 transition-all cursor-pointer shadow-sm relative"
            >
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-white group-hover:text-[#3ED6B8] transition-colors">
                      {session.course_code}
                    </h3>
                    <span className="font-mono text-[9px] text-zinc-500">
                      #{session.id}
                    </span>
                  </div>
                  {session.course_name && (
                    <p className="text-xs text-zinc-400">{session.course_name}</p>
                  )}
                </div>

                {/* Status Badge */}
                {session.is_active ? (
                  <span className="font-mono text-[9px] font-bold text-[#3ED6B8] bg-[#173F38] px-2.5 py-1 rounded-md border border-[#3ED6B8]/40 animate-pulse flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#3ED6B8]" />
                    LIVE
                  </span>
                ) : (
                  <span className="font-mono text-[9px] text-zinc-500 bg-[#191C22] px-2 py-0.5 rounded border border-[#1C1F25]">
                    CONCLUDED
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400 pt-2 border-t border-[#1C1F25]">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <CalendarDays size={12} className="text-[#3ED6B8]" />
                    {new Date(session.start_time).toLocaleDateString()}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <MapPin size={12} className="text-zinc-500" />
                    {session.venue}
                  </span>
                </div>

                <div className="flex items-center gap-1 text-[#3ED6B8] group-hover:translate-x-1 transition-transform">
                  <span className="text-[10px] font-bold">Details</span>
                  <ChevronRight size={14} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
