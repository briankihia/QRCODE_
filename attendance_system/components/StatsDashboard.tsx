'use client';

import React, { useEffect, useState, useRef } from 'react';
import { apiRequest, endpoints, getSocketUrl, getApiBaseUrl } from '@/lib/api';
import { toast } from 'sonner';
import {
  Download,
  Users,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  Wifi,
  Search,
  Filter,
  Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { downloadAttendancePDF } from '@/lib/downloadPdf';

interface Student {
  student_id: number;
  username: string;
  first_name?: string;
  last_name?: string;
  timestamp?: string;
  verification_method?: string;
  has_signature?: boolean;
  total_duration?: number;
}

interface StatsData {
  session_id: number;
  course_code: string;
  course_name: string;
  is_active: boolean;
  counts: {
    enrolled: number;
    verified: number;
    pending: number;
    absent: number;
    attendance_rate: number;
  };
  scanned_pending: Student[];
  fully_verified: Student[];
  absent: Student[];
}

interface StatsDashboardProps {
  sessionId: number;
}

export default function StatsDashboard({ sessionId }: StatsDashboardProps) {
  const [stats, setStats] = useState<StatsData>({
    session_id: sessionId,
    course_code: '',
    course_name: '',
    is_active: true,
    counts: {
      enrolled: 0,
      verified: 0,
      pending: 0,
      absent: 0,
      attendance_rate: 0,
    },
    scanned_pending: [],
    fully_verified: [],
    absent: [],
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [filterTab, setFilterTab] = useState<'all' | 'verified' | 'pending' | 'absent'>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [markingStudentId, setMarkingStudentId] = useState<number | null>(null);
  const socketRef = useRef<WebSocket | null>(null);

  const fetchStats = async () => {
    try {
      const data = await apiRequest<StatsData>(endpoints.getStats(sessionId));
      setStats(data);
    } catch (error) {
      console.warn('Failed to fetch session stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleManualMark = async (studentId: number, studentName: string) => {
    try {
      setMarkingStudentId(studentId);
      await apiRequest(endpoints.scanStudent, {
        method: 'POST',
        body: JSON.stringify({
          session_id: sessionId,
          student_id: studentId,
        }),
      });
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(80);
      }
      toast.success(`Marked present: ${studentName}`);
      await fetchStats();
    } catch (err: any) {
      toast.error(err.message || 'Failed to mark student present');
    } finally {
      setMarkingStudentId(null);
    }
  };

  // 1. Initial fetch & WebSockets real-time subscription
  useEffect(() => {
    fetchStats();

    try {
      const token =
        typeof window !== 'undefined' ? localStorage.getItem('auth_token') : '';
      const wsUrl = getSocketUrl(
        `/ws/attendance/?session_id=${sessionId}&token=${token}`
      );
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onopen = () => {
        setWsConnected(true);
        socket.send(
          JSON.stringify({ action: 'join_dashboard', session_id: sessionId })
        );
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (
            message.type === 'ATTENDANCE_UPDATE' ||
            message.type === 'STUDENT_SCANNED' ||
            message.type === 'STUDENT_VERIFIED'
          ) {
            fetchStats();
          }
        } catch (e) {
          console.error('WS parse error:', e);
        }
      };

      socket.onclose = () => setWsConnected(false);
      socket.onerror = () => setWsConnected(false);
    } catch (err) {
      console.warn('WebSocket fallback to polling');
    }

    // Periodic poll every 4 seconds as requested
    const interval = setInterval(fetchStats, 4000);

    return () => {
      clearInterval(interval);
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, [sessionId]);

  // Export PDF Report
  const handleExportPDF = async () => {
    try {
      setIsExporting(true);
      await downloadAttendancePDF(sessionId, stats.course_code || 'Session');
    } catch (error: any) {
      toast.error(error.message || 'Error generating PDF');
    } finally {
      setIsExporting(false);
    }
  };

  // Build Unified Filterable Roster Feed
  const allVerified = stats.fully_verified.map((s) => ({
    ...s,
    status: 'verified' as const,
  }));
  const allPending = stats.scanned_pending.map((s) => ({
    ...s,
    status: 'pending' as const,
  }));
  const allAbsent = stats.absent.map((s) => ({
    ...s,
    status: 'absent' as const,
  }));

  const combinedRoster = [...allVerified, ...allPending, ...allAbsent];

  const filteredRoster = combinedRoster.filter((item) => {
    const matchesFilter =
      filterTab === 'all'
        ? true
        : filterTab === 'verified'
        ? item.status === 'verified'
        : filterTab === 'pending'
        ? item.status === 'pending'
        : item.status === 'absent';

    const sName = `${item.first_name || ''} ${item.last_name || ''}`.toLowerCase();
    const sUsername = (item.username || '').toLowerCase();
    const query = searchTerm.toLowerCase();

    return matchesFilter && (sName.includes(query) || sUsername.includes(query));
  });

  return (
    <div className="space-y-4">
      {/* 1. 4 REAL-TIME KPI CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {/* ENROLLED */}
        <div className="bg-[#191C22] p-3 rounded-xl border border-[#1C1F25] relative">
          <div className="flex items-center justify-between text-zinc-500 mb-1">
            <span className="font-mono text-[9px] uppercase tracking-wider font-bold">
              ENROLLED
            </span>
            <Users size={13} className="text-[#5B6EF5]" />
          </div>
          <p className="text-xl font-black text-white">{stats.counts.enrolled}</p>
          <span className="font-mono text-[8px] text-zinc-500">Class Cohort</span>
        </div>

        {/* PRESENT */}
        <div className="bg-[#191C22] p-3 rounded-xl border border-[#1C1F25] relative">
          <div className="flex items-center justify-between text-zinc-500 mb-1">
            <span className="font-mono text-[9px] uppercase tracking-wider font-bold text-[#3ED6B8]">
              PRESENT
            </span>
            <CheckCircle2 size={13} className="text-[#3ED6B8]" />
          </div>
          <p className="text-xl font-black text-[#3ED6B8]">{stats.counts.verified}</p>
          <span className="font-mono text-[8px] text-[#3ED6B8]/70">
            {stats.counts.attendance_rate}% Verified
          </span>
        </div>

        {/* PENDING */}
        <div className="bg-[#191C22] p-3 rounded-xl border border-[#1C1F25] relative">
          <div className="flex items-center justify-between text-zinc-500 mb-1">
            <span className="font-mono text-[9px] uppercase tracking-wider font-bold text-[#F5A524]">
              PENDING
            </span>
            <Clock size={13} className="text-[#F5A524]" />
          </div>
          <p className="text-xl font-black text-[#F5A524]">{stats.counts.pending}</p>
          <span className="font-mono text-[8px] text-zinc-500">Awaiting Bio</span>
        </div>

        {/* ABSENT */}
        <div className="bg-[#191C22] p-3 rounded-xl border border-[#1C1F25] relative">
          <div className="flex items-center justify-between text-zinc-500 mb-1">
            <span className="font-mono text-[9px] uppercase tracking-wider font-bold text-[#E5484D]">
              ABSENT
            </span>
            <AlertCircle size={13} className="text-[#E5484D]" />
          </div>
          <p className="text-xl font-black text-[#E5484D]">{stats.counts.absent}</p>
          <span className="font-mono text-[8px] text-zinc-500">No Check-in</span>
        </div>
      </div>

      {/* 2. FEED TOOLBAR & PDF EXPORT */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          {/* Status Pill */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0A0B0D] border border-white/5 font-mono text-[9px]">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                wsConnected ? 'bg-[#3ED6B8] animate-pulse' : 'bg-[#F5A524]'
              }`}
            />
            <span className="text-zinc-400">
              {wsConnected ? 'WS LIVE (4s)' : 'POLL SYNC'}
            </span>
          </div>

          <span className="font-mono text-[9px] text-zinc-500">
            {filteredRoster.length} RECORDS
          </span>
        </div>

        <Button
          size="sm"
          onClick={handleExportPDF}
          disabled={isExporting}
          className="h-8 bg-[#191C22] hover:bg-[#1C1F25] text-zinc-200 border border-white/10 rounded-lg text-xs flex items-center gap-1.5"
        >
          <Download size={13} className="text-[#3ED6B8]" />
          <span>{isExporting ? 'Generating...' : 'Export PDF'}</span>
        </Button>
      </div>

      {/* 3. FILTER TABS & SEARCH */}
      <div className="space-y-2">
        <div className="flex gap-1 overflow-x-auto pb-1 custom-scrollbar">
          {(
            [
              { id: 'all', label: `All (${combinedRoster.length})` },
              { id: 'verified', label: `Verified (${allVerified.length})` },
              { id: 'pending', label: `Pending (${allPending.length})` },
              { id: 'absent', label: `Absent (${allAbsent.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                filterTab === tab.id
                  ? 'bg-[#191C22] text-[#3ED6B8] border border-[#3ED6B8]/30 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search
            size={13}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
          />
          <Input
            placeholder="Filter roster by student name or reg ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-9 pl-8 bg-[#0A0B0D] border-[#1C1F25] text-xs text-white placeholder:text-zinc-600 rounded-lg"
          />
        </div>
      </div>

      {/* 4. LIVE CLASS ROSTER FEED */}
      <div className="bg-[#0A0B0D] border border-[#1C1F25] rounded-xl overflow-hidden max-h-[300px] overflow-y-auto custom-scrollbar">
        {filteredRoster.length === 0 ? (
          <div className="text-center py-10 px-4">
            <p className="text-xs text-zinc-500 font-mono">
              No matching student records found.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#1C1F25]">
            {filteredRoster.map((student, idx) => {
              const fullName =
                student.first_name && student.last_name
                  ? `${student.first_name} ${student.last_name}`
                  : student.username;

              return (
                <div
                  key={`${student.student_id}-${idx}`}
                  className="p-3 flex items-center justify-between hover:bg-[#131519] transition-colors"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">
                        {fullName}
                      </span>
                      {student.has_signature && (
                        <span className="text-[9px] font-mono text-[#3ED6B8] bg-[#173F38] px-1.5 py-0.2 rounded border border-[#3ED6B8]/30">
                          SIGNED
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[9px] text-zinc-500">
                      <span>ID: {student.username}</span>
                      {student.verification_method && (
                        <span>• MODALITY: {student.verification_method}</span>
                      )}
                      {student.timestamp && (
                        <span>
                          •{' '}
                          {new Date(student.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Status & Action */}
                  <div className="flex items-center gap-2">
                    {student.status === 'verified' ? (
                      <span className="font-mono text-[10px] font-bold text-[#3ED6B8] bg-[#173F38] px-2.5 py-1 rounded-md border border-[#3ED6B8]/40">
                        VERIFIED
                      </span>
                    ) : (
                      <>
                        {student.status === 'pending' ? (
                          <span className="font-mono text-[10px] font-bold text-[#F5A524] bg-[#3D2E0B] px-2 py-0.5 rounded-md border border-[#F5A524]/40">
                            PENDING BIO
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] font-bold text-[#E5484D] bg-[#481619] px-2 py-0.5 rounded-md border border-[#E5484D]/40">
                            ABSENT
                          </span>
                        )}

                        <Button
                          size="sm"
                          disabled={markingStudentId === student.student_id}
                          onClick={() => handleManualMark(student.student_id, fullName)}
                          className="h-7 px-2 bg-[#173F38] hover:bg-[#3ED6B8] text-[#3ED6B8] hover:text-black border border-[#3ED6B8]/40 font-mono font-bold text-[10px] rounded transition-all cursor-pointer flex items-center gap-1 shadow-sm active:scale-95"
                          title="Manually verify student present for this session"
                        >
                          {markingStudentId === student.student_id ? (
                            <span className="animate-spin text-[10px]">⌛</span>
                          ) : (
                            <Check size={11} />
                          )}
                          <span>Mark Present</span>
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
