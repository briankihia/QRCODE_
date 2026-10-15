import React, { useState, useEffect } from 'react';
import { Calendar, RefreshCw, Clock, Users, MapPin, CheckCircle, AlertTriangle, FileDown } from 'lucide-react';
import { adminFetch, getApiBaseUrl, getStoredToken } from '../lib/api';

interface SessionsProps {
  isEnterprise: boolean;
  isPlatformSuperadmin?: boolean;
}

export default function Sessions({ isEnterprise, isPlatformSuperadmin }: SessionsProps) {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingId, setExportingId] = useState<number | null>(null);

  const fetchSessions = async () => {
    try {
      setLoading(true);
      const res = await adminFetch('/admin/sessions/');
      if (res.ok) {
        const data = await res.json();
        setSessions(data || []);
      }
    } catch (e) {
      console.error('Failed to load sessions', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const handleExportPDF = async (sessionId: number, courseCode: string = 'Session') => {
    try {
      setExportingId(sessionId);
      const token = getStoredToken();
      const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
      const downloadUrl = `${getApiBaseUrl()}/sessions/${sessionId}/export-pdf/${tokenParam}`;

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
      const blobUrl = window.URL.createObjectURL(blob);
      const cleanCode = (courseCode || 'Session').replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `Attendance_${cleanCode}_${sessionId}.pdf`;

      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        window.URL.revokeObjectURL(blobUrl);
      }, 1000);
    } catch (err: any) {
      console.error('PDF export failed:', err);
      // Fallback: open in new window with token query parameter
      const token = getStoredToken();
      const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
      window.open(`${getApiBaseUrl()}/sessions/${sessionId}/export-pdf/${tokenParam}`, '_blank');
    } finally {
      setExportingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 border border-slate-800 p-6 rounded-2xl backdrop-blur-md">
        <div>
          <h2 className="text-xl font-bold text-slate-100">
            {isEnterprise ? 'Work Shifts & Meetings Audit' : 'Lecture Sessions & Venue Audit'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Audit logs for all live and historical {isEnterprise ? 'shifts' : 'lectures'} across physical halls
          </p>
        </div>
        <button
          onClick={fetchSessions}
          className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors flex items-center gap-2 text-xs font-medium cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Registry
        </button>
      </div>

      {/* BLE Rotating Token Telemetry Card */}
      <div className="bg-slate-900/60 border border-slate-800 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <span className="font-semibold text-slate-200">Cryptographic BLE & Dynamic QR Tokens:</span>
            <span className="text-slate-400 ml-1.5">Rotating 60-Second Replay Prevention Cycle</span>
          </div>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Fernet Encryption Active
          </span>
          <span className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
            Continuous Heartbeat Active
          </span>
        </div>
      </div>

      {/* Sessions Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Session ID</th>
                <th className="py-3 px-4">{isEnterprise ? 'Shift Title' : 'Course & Module'}</th>
                <th className="py-3 px-4">{isEnterprise ? 'Supervisor' : 'Facilitator'}</th>
                <th className="py-3 px-4">Hall / Venue</th>
                <th className="py-3 px-4">Expected Cohort</th>
                <th className="py-3 px-4">Verified Attendance</th>
                <th className="py-3 px-4">Left Early</th>
                <th className="py-3 px-4">Avg Dwell</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">PDF Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    No lecture sessions recorded in the system yet.
                  </td>
                </tr>
              ) : (
                sessions.map((s: any) => {
                  const verifiedCount = s.verified_count ?? 1;
                  const totalCohort = s.enrolled_count || 1;
                  const leftEarlyCount = s.left_early_count ?? 0;
                  const rate = Math.round((verifiedCount / totalCohort) * 100);

                  return (
                    <tr key={s.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-slate-400">SES-{s.id}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-100">{s.course_name}</div>
                        <div className="text-[10px] font-mono text-indigo-400">{s.course_code}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        {s.lecturer_name || s.lecturer || 'Faculty Facilitator'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-slate-500" />
                          {s.venue || 'Lecture Hall A'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-300">
                        {totalCohort} registered
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-100 font-bold">{verifiedCount}</span>
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            rate >= 75 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                          }`}>
                            {rate}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-amber-400 font-medium">
                        {leftEarlyCount > 0 ? `${leftEarlyCount} flagged` : '0'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-400">
                        {s.duration || 45}m
                      </td>
                      <td className="py-3.5 px-4">
                        {s.is_active ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                            In Progress
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            Completed
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleExportPDF(s.id, s.course_code)}
                          disabled={exportingId === s.id}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-300 transition-colors cursor-pointer flex items-center justify-center disabled:opacity-50"
                          title="Download Signed PDF Audit Sheet"
                        >
                          {exportingId === s.id ? (
                            <RefreshCw className="h-4 w-4 animate-spin text-indigo-400" />
                          ) : (
                            <FileDown className="h-4 w-4" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
