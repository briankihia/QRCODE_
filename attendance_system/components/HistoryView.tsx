'use client';

import { useState, useEffect } from 'react';
import { CalendarDays, Clock, MapPin, Users, ChevronRight, ArrowLeft, Download, CheckCircle2, XCircle } from 'lucide-react';
import { apiRequest, endpoints } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';

// Types matches backend serializers
interface AttendanceRecord {
  id: number;
  student: number;
  student_username: string;
  lecturer_scanned: boolean;
  biometric_verified: boolean;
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
  // Computed on frontend or if backend adds it later
  student_count?: number;
}

interface LectureSessionDetail extends LectureSession {
  attendance_records: AttendanceRecord[];
}

export default function HistoryView({ userRole }: { userRole: 'student' | 'lecturer' }) {
  // If student, we might want a different view, but for now assuming Lecturer focus as per prompt.
  // The prompt specifically asked for "Lecturer Dashboard" refactor.

  const [sessions, setSessions] = useState<LectureSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<LectureSessionDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<'list' | 'detail'>('list');

  // Fetch Session List
  useEffect(() => {
    if (userRole === 'lecturer' && view === 'list') {
      fetchSessions();
    }
  }, [userRole, view]);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      // NOTE: Backend endpoint /api/lecturer/sessions/
      const data = await apiRequest<LectureSession[]>(endpoints.lecturerSessions);
      setSessions(data);
    } catch (error) {
      console.error("Failed to fetch sessions", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSessionClick = async (sessionId: number) => {
    setLoading(true);
    try {
      const data = await apiRequest<LectureSessionDetail>(endpoints.lecturerSessionDetails(sessionId));
      setSelectedSession(data);
      setView('detail');
    } catch (error: any) {
      toast.error('Failed to load session details');
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    setSelectedSession(null);
    setView('list');
  };

  const handleDownloadPDF = () => {
    toast.info("PDF Download feature coming soon!");
  };

  const handleEndSession = async (sessionId: number) => {
    try {
      setLoading(true);
      await apiRequest(endpoints.endSession, {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionId })
      });
      toast.info('Session ended successfully');
      
      // Update selectedSession and local list so it reflects immediately
      setSelectedSession(prev => prev ? { ...prev, is_active: false } : null);
      setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, is_active: false } : s));
    } catch (e) {
      console.error(e);
      toast.error('Failed to end session.');
    } finally {
      setLoading(false);
    }
  };

  if (view === 'detail' && selectedSession) {
    return (
      <div className="min-h-screen bg-background text-foreground p-4 pb-24">
        {/* Header */}
        <div className="mb-6">
          <Button variant="ghost" className="pl-0 hover:bg-transparent hover:text-primary mb-2" onClick={handleBack}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to History
          </Button>
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-bold">{selectedSession.course_code}</h1>
              <p className="text-muted-foreground text-sm">{selectedSession.course_name || 'No Course Name'}</p>
            </div>
            <div className="flex gap-2">
              {selectedSession.is_active && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => handleEndSession(selectedSession.id)}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  End Session
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={handleDownloadPDF}>
                <Download className="mr-2 h-4 w-4" />
                Export PDF
              </Button>
            </div>
          </div>
        </div>

        {/* Session Info Card */}
        <div className="bg-card rounded-xl p-4 border border-border mb-6 grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-muted-foreground uppercase">Date & Time</p>
            <p className="font-medium text-sm flex items-center gap-2 mt-1">
              <CalendarDays size={14} />
              {new Date(selectedSession.start_time).toLocaleDateString()}
            </p>
            <p className="font-medium text-sm flex items-center gap-2 mt-1 pl-6 text-muted-foreground">
              <Clock size={14} />
              {new Date(selectedSession.start_time).toLocaleTimeString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground uppercase">Venue</p>
            <p className="font-medium text-sm flex items-center gap-2 mt-1">
              <MapPin size={14} />
              {selectedSession.venue}
            </p>
          </div>
        </div>

        {/* Attendance List */}
        <div>
          <h2 className="font-bold mb-4 flex items-center justify-between">
            <span>Attendance Records</span>
            <span className="text-xs bg-muted px-2 py-1 rounded-full text-muted-foreground">
              Total: {selectedSession.attendance_records.length}
            </span>
          </h2>

          <div className="space-y-2">
            {selectedSession.attendance_records.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground border border-dashed rounded-xl">
                No records found for this session.
              </div>
            ) : (
              selectedSession.attendance_records.map((record) => (
                <div key={record.id} className="bg-card p-3 rounded-lg border border-border flex items-center justify-between">
                  <div>
                    <p className="font-medium">{record.student_username}</p>
                    <p className="text-xs text-muted-foreground">
                      Scanned: {new Date(record.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {record.biometric_verified ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-emerald-500 bg-emerald-500/10 px-2 py-1 rounded-full border border-emerald-500/20">
                        <CheckCircle2 size={12} />
                        Present
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-medium text-yellow-500 bg-yellow-500/10 px-2 py-1 rounded-full border border-yellow-500/20">
                        <Clock size={12} />
                        Pending Bio
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground p-4 pb-24">
      {/* List View Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Session History</h1>
        <p className="text-muted-foreground">
          {userRole === 'student' ? 'Your attendance records' : 'Manage past class sessions'}
        </p>
      </div>

      {loading && sessions.length === 0 ? (
        <div className="flex justify-center py-12">Loading...</div>
      ) : (
        <div className="space-y-4">
          {sessions.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <p>No sessions found.</p>
            </div>
          ) : (
            sessions.map((session) => (
              <div
                key={session.id}
                onClick={() => handleSessionClick(session.id)}
                className="bg-card rounded-xl p-4 border border-border hover:border-primary/50 transition-all cursor-pointer active:scale-[0.99]"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-bold text-lg">{session.course_code}</h3>
                    {session.course_name && <p className="text-sm text-muted-foreground">{session.course_name}</p>}
                  </div>
                  {session.is_active ? (
                    <span className="bg-emerald-500/10 text-emerald-500 text-xs px-2 py-1 rounded-full animate-pulse border border-emerald-500/20">
                      Active
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-full">
                      Ended
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <CalendarDays size={14} />
                    {new Date(session.start_time).toLocaleDateString()}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin size={14} />
                    {session.venue}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
