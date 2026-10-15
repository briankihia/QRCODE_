import React, { useState, useEffect } from 'react';
import { 
  Users, CheckCircle2, AlertTriangle, Clock, ShieldAlert,
  ArrowUpRight, ArrowDownRight, RefreshCw, Filter, Scan, KeyRound, UserCheck, Shield, FileDown
} from 'lucide-react';
import { adminFetch, AdminUser, getApiBaseUrl, getStoredToken } from '../lib/api';

interface OverviewProps {
  user: AdminUser;
  isEnterprise: boolean;
}

export default function Overview({ user, isEnterprise }: OverviewProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);
  const [exportingSessionId, setExportingSessionId] = useState<number | null>(null);

  const handleExportPDF = async (sessionId: number, courseCode: string = 'Session') => {
    try {
      setExportingSessionId(sessionId);
      const token = getStoredToken();
      const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
      const downloadUrl = `${getApiBaseUrl()}/sessions/${sessionId}/export-pdf/${tokenParam}`;

      const res = await fetch(downloadUrl, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        throw new Error('Failed to generate attendance PDF report.');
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
      const token = getStoredToken();
      const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
      window.open(`${getApiBaseUrl()}/sessions/${sessionId}/export-pdf/${tokenParam}`, '_blank');
    } finally {
      setExportingSessionId(null);
    }
  };

  const handleQuickDownload = () => {
    const sid = prompt('Enter Session ID to export certified PDF ledger:');
    if (sid && sid.trim()) {
      handleExportPDF(parseInt(sid.trim()), 'Session');
    }
  };

  const fetchOverview = async (courseFilter = selectedCourse) => {
    try {
      const url = courseFilter ? `/admin/overview/?course=${encodeURIComponent(courseFilter)}` : '/admin/overview/';
      const res = await adminFetch(url);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (e) {
      console.error('Failed to load overview data', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchOverview();
    const interval = setInterval(() => {
      fetchOverview();
    }, 25000); // Polled every 25 seconds
    return () => clearInterval(interval);
  }, [selectedCourse]);

  const handleCourseChange = (course: string) => {
    setSelectedCourse(course);
    setRefreshing(true);
    fetchOverview(course);
  };

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-400">
        <RefreshCw className="h-6 w-6 animate-spin mr-2" />
        Loading telemetry stream...
      </div>
    );
  }

  const kpis = data || {
    overall_attendance_rate: 0,
    trend_direction: 'down',
    sessions_today: 0,
    in_progress_count: 0,
    students_tracked: 0,
    avg_session_duration: 0,
    unverified_flags: 0,
    below_75_count: 0,
    below_75_percentage: 0,
    trend_data: [],
    available_courses: [],
    modality_split: { face_count: 0, face_percentage: 0, webauthn_count: 0, webauthn_percentage: 0 },
    live_stream: [],
    outcome_distribution: { verified: 0, unverified_abandonment: 0, device_mismatches: 0, invalid_tokens: 0, biometric_failures: 0 }
  };

  return (
    <div className="space-y-6">
      {/* Top Header with Filter & Poll Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 border border-slate-800 p-4 rounded-2xl backdrop-blur-md">
        <div>
          <h2 className="text-xl font-bold text-slate-100 tracking-tight">
            {user.is_superuser ? 'Global System Overview' : (isEnterprise ? 'Enterprise Shift Console' : 'Institutional Overview')}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time telemetry and audit feed · Polling every 25 seconds
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl text-xs text-slate-300">
            <Filter className="h-3.5 w-3.5 text-indigo-400" />
            <select
              value={selectedCourse}
              onChange={(e) => handleCourseChange(e.target.value)}
              className="bg-transparent border-none text-xs text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="" className="bg-slate-900 text-slate-200">All {isEnterprise ? 'Shifts' : 'Courses'}</option>
              {kpis.available_courses?.map((c: string) => (
                <option key={c} value={c} className="bg-slate-900 text-slate-200">{c}</option>
              ))}
            </select>
          </div>

          <button
            onClick={handleQuickDownload}
            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-colors flex items-center gap-1.5 text-xs font-semibold shadow-sm cursor-pointer"
            title="Download signed attendance PDF ledger by Session ID"
          >
            <FileDown className="h-4 w-4" />
            <span className="hidden sm:inline">Export Session PDF</span>
          </button>

          <button
            onClick={() => { setRefreshing(true); fetchOverview(); }}
            disabled={refreshing}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
            title="Refresh now"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* A. Executive KPI Cards (Top Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* Card 1: Overall Attendance */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Overall Rate</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              {kpis.overall_attendance_rate}%
              {kpis.trend_direction === 'up' ? (
                <span className="flex items-center text-xs font-semibold text-emerald-400">
                  <ArrowUpRight className="h-4 w-4" /> &ge;75%
                </span>
              ) : (
                <span className="flex items-center text-xs font-semibold text-rose-400">
                  <ArrowDownRight className="h-4 w-4" /> &lt;75%
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Verified check-in compliance</p>
          </div>
        </div>

        {/* Card 2: Sessions Today */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">{isEnterprise ? 'Shifts Today' : 'Sessions Today'}</span>
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-slate-100">{kpis.sessions_today}</div>
            <p className="text-[11px] text-amber-400 mt-1 flex items-center gap-1">
              <span>● {kpis.in_progress_count}</span> currently in progress
            </p>
          </div>
        </div>

        {/* Card 3: Headcount Tracked */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">{isEnterprise ? 'Employees' : 'Students Tracked'}</span>
            <Users className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-slate-100">{kpis.students_tracked}</div>
            <p className="text-[11px] text-slate-400 mt-1">Enrolled active cohort</p>
          </div>
        </div>

        {/* Card 4: Avg Dwell Duration */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Avg. Dwell Time</span>
            <Clock className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-slate-100">{kpis.avg_session_duration}m</div>
            <p className="text-[11px] text-slate-400 mt-1">Verified presence duration</p>
          </div>
        </div>

        {/* Card 5: Unverified / Flags */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Unverified Flags</span>
            <ShieldAlert className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-amber-400">{kpis.unverified_flags}</div>
            <p className="text-[11px] text-slate-400 mt-1">Abandoned secondary biometrics</p>
          </div>
        </div>

        {/* Card 6: Below 75% Risk */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">At-Risk (&lt;75%)</span>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-rose-400">{kpis.below_75_count}</div>
            <p className="text-[11px] text-rose-400/80 mt-1">{kpis.below_75_percentage}% of total cohort</p>
          </div>
        </div>
      </div>

      {/* B. Visual Telemetry Charts (Middle Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Attendance Trajectory Chart (7-Day Rolling) */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-100">7-Day Attendance Trajectory</h3>
              <p className="text-xs text-slate-400">Daily verified presence percentages</p>
            </div>
            <span className="text-xs font-mono text-indigo-400 bg-indigo-500/10 px-2.5 py-1 rounded-lg border border-indigo-500/20">
              Statutory Threshold: 75%
            </span>
          </div>

          <div className="h-56 flex items-end justify-between gap-3 pt-8 pb-4 px-2 border-b border-slate-800">
            {kpis.trend_data?.map((day: any, idx: number) => {
              const heightPct = Math.max(8, Math.min(100, day.attendance_rate));
              const isPassing = day.attendance_rate >= 75;
              return (
                <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                  {/* Tooltip */}
                  <div className="absolute -top-10 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-950 border border-slate-800 text-[10px] text-slate-200 px-2 py-1 rounded shadow-lg pointer-events-none whitespace-nowrap z-10">
                    {day.date}: {day.attendance_rate}% ({day.verified} verified)
                  </div>

                  <span className="text-[10px] font-mono text-slate-400 mb-1 font-semibold">{day.attendance_rate}%</span>
                  <div 
                    style={{ height: `${heightPct}%` }}
                    className={`w-full max-w-[42px] rounded-t-lg transition-all ${
                      isPassing ? 'bg-indigo-600 group-hover:bg-indigo-500' : 'bg-rose-500/80 group-hover:bg-rose-500'
                    }`}
                  />
                  <span className="text-xs font-medium text-slate-400 mt-2">{day.day_label}</span>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-3">
            <span>Past 7 Days Continuous Aggregation</span>
            <span className="flex items-center gap-2">
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-indigo-600" /> &ge;75% Standard
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-rose-500 ml-2" /> &lt;75% Warning
            </span>
          </div>
        </div>

        {/* Modality Split Chart */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-100">Verification Modality Split</h3>
            <p className="text-xs text-slate-400 mb-6">Multi-factor biometric adoption ratio</p>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1.5 font-medium">
                  <span className="flex items-center gap-2 text-slate-300">
                    <Scan className="h-4 w-4 text-indigo-400" /> Facial Recognition (FACE)
                  </span>
                  <span className="font-mono text-indigo-400 font-bold">{kpis.modality_split?.face_percentage}%</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2.5 overflow-hidden border border-slate-800">
                  <div 
                    className="bg-indigo-500 h-2.5 rounded-full transition-all"
                    style={{ width: `${kpis.modality_split?.face_percentage}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-500 font-mono mt-1 block">
                  {kpis.modality_split?.face_count} verified records
                </span>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5 font-medium">
                  <span className="flex items-center gap-2 text-slate-300">
                    <KeyRound className="h-4 w-4 text-emerald-400" /> WebAuthn Passkeys / Fingerprint
                  </span>
                  <span className="font-mono text-emerald-400 font-bold">{kpis.modality_split?.webauthn_percentage}%</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2.5 overflow-hidden border border-slate-800">
                  <div 
                    className="bg-emerald-500 h-2.5 rounded-full transition-all"
                    style={{ width: `${kpis.modality_split?.webauthn_percentage}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-500 font-mono mt-1 block">
                  {kpis.modality_split?.webauthn_count} verified records
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 bg-slate-950 border border-slate-800/80 rounded-xl mt-6 text-[11px] text-slate-400">
            <span className="font-semibold text-slate-300">Hardware Bound:</span> Both modalities require prior dynamic QR handshake + primary device pairing.
          </div>
        </div>
      </div>

      {/* C. Live Verification Ledger & Outcome Distribution (Bottom Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Verification Stream (2 Cols) */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                Live Verification Stream
              </h3>
              <p className="text-xs text-slate-400">Streaming dynamic QR + biometric completions</p>
            </div>
            <span className="text-xs font-mono text-slate-400 bg-slate-950 px-2 py-1 rounded border border-slate-800">
              Latest 15 Check-ins
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Attendee Name</th>
                  <th className="py-2.5 px-3">{isEnterprise ? 'Shift Code' : 'Course'}</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Outcome</th>
                  <th className="py-2.5 px-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-medium">
                {kpis.live_stream?.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No check-ins recorded yet today
                    </td>
                  </tr>
                ) : (
                  kpis.live_stream?.map((row: any) => (
                    <tr key={row.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-2.5 px-3 font-mono text-slate-400">{row.time}</td>
                      <td className="py-2.5 px-3 text-slate-200">{row.attendee_name}</td>
                      <td className="py-2.5 px-3 font-mono text-indigo-400">{row.course_code}</td>
                      <td className="py-2.5 px-3 text-slate-300">
                        {row.verification_method === 'FACE' && <span className="flex items-center gap-1"><Scan className="h-3 w-3 text-indigo-400" /> Face</span>}
                        {row.verification_method === 'FINGERPRINT' && <span className="flex items-center gap-1"><KeyRound className="h-3 w-3 text-emerald-400" /> Passkey</span>}
                        {row.verification_method === 'MANUAL' && <span className="flex items-center gap-1 text-emerald-400">Manual</span>}
                        {row.verification_method === 'NONE' && <span className="text-slate-500">Scan Only</span>}
                      </td>
                      <td className="py-2.5 px-3">
                        {row.outcome === 'Verified' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            Pending Bio
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {row.session_id ? (
                          <button
                            onClick={() => handleExportPDF(row.session_id, row.course_code)}
                            disabled={exportingSessionId === row.session_id}
                            className="p-1 rounded bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-300 transition-colors cursor-pointer"
                            title="Download Signed PDF Audit Sheet for Session"
                          >
                            <FileDown className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="text-slate-600 text-[10px]">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Outcome Distribution Bar Breakdown */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-100">Outcome Distribution</h3>
            <p className="text-xs text-slate-400 mb-6">Pipeline classification of all check-in attempts</p>

            <div className="space-y-3.5">
              {/* Verified */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">Verified Present</span>
                  <span className="font-mono text-emerald-400 font-bold">{kpis.outcome_distribution?.verified}</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div className="bg-emerald-500 h-2 rounded-full" style={{ width: `${Math.min(100, (kpis.outcome_distribution?.verified || 0) * 10)}%` }} />
                </div>
              </div>

              {/* Unverified Abandonment */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">Unverified / Abandoned</span>
                  <span className="font-mono text-amber-400 font-bold">{kpis.outcome_distribution?.unverified_abandonment}</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${Math.min(100, (kpis.outcome_distribution?.unverified_abandonment || 0) * 10)}%` }} />
                </div>
              </div>

              {/* Device Mismatches */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">Device Binding Collision</span>
                  <span className="font-mono text-rose-400 font-bold">{kpis.outcome_distribution?.device_mismatches}</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div className="bg-rose-500 h-2 rounded-full" style={{ width: `${Math.min(100, (kpis.outcome_distribution?.device_mismatches || 0) * 10)}%` }} />
                </div>
              </div>

              {/* Stale / Invalid QR Tokens */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">Expired / Invalid QR Nonce</span>
                  <span className="font-mono text-rose-400 font-bold">{kpis.outcome_distribution?.invalid_tokens}</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div className="bg-rose-500 h-2 rounded-full" style={{ width: `${Math.min(100, (kpis.outcome_distribution?.invalid_tokens || 0) * 10)}%` }} />
                </div>
              </div>

              {/* Biometric Failures */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">Biometric Match Failure</span>
                  <span className="font-mono text-rose-400 font-bold">{kpis.outcome_distribution?.biometric_failures}</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div className="bg-rose-500 h-2 rounded-full" style={{ width: `${Math.min(100, (kpis.outcome_distribution?.biometric_failures || 0) * 10)}%` }} />
                </div>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 mt-6 pt-4 border-t border-slate-800">
            Encrypted 60s dynamic QR codes protect against replay and proxy scanning.
          </div>
        </div>
      </div>
    </div>
  );
}
