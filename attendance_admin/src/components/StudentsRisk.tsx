import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle, ArrowUpRight, ArrowDownRight, ArrowRight, 
  ShieldCheck, RefreshCw, EyeOff, CheckCircle2 
} from 'lucide-react';
import { adminFetch } from '../lib/api';

export default function StudentsRisk() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchRiskData = async () => {
    try {
      setLoading(true);
      const res = await adminFetch('/admin/risk/');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (e) {
      console.error('Failed to load risk registry', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRiskData();
  }, []);

  const students = data?.students || [];
  const atRiskCount = data?.at_risk_count || 0;
  const threshold = data?.statutory_threshold || 75.0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 border border-slate-800 p-6 rounded-2xl backdrop-blur-md">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-100">
              Academic Risk & Policy Disqualification Ledger
            </h2>
            <span className="text-[10px] font-semibold uppercase tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2 py-0.5 rounded">
              &lt; {threshold}% Statutory Rule
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Privacy-safe anonymized roster flagging students at risk of exam disqualification
          </p>
        </div>

        <button
          onClick={fetchRiskData}
          className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors flex items-center gap-2 text-xs font-medium cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Registry
        </button>
      </div>

      {/* KPI Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Statutory Threshold</span>
          <div className="text-2xl font-bold text-slate-100 mt-1">{threshold}%</div>
          <p className="text-[11px] text-slate-400 mt-0.5">Minimum attendance required for examination entry</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Cohort at Risk</span>
          <div className="text-2xl font-bold text-rose-400 mt-1">{atRiskCount} students</div>
          <p className="text-[11px] text-rose-400/80 mt-0.5">Below required statutory threshold</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Privacy Assurance</span>
          <div className="text-2xl font-bold text-indigo-400 mt-1 flex items-center gap-2">
            <EyeOff className="h-6 w-6" /> Anonymized
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">Masked registration identifiers limit exposure</p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Masked Student ID</th>
                <th className="py-3 px-4">Academic Program</th>
                <th className="py-3 px-4">Attendance Progress</th>
                <th className="py-3 px-4">Missed Sessions</th>
                <th className="py-3 px-4">Directional Trend</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500/50 mx-auto mb-2" />
                    All students are currently meeting or exceeding attendance standards.
                  </td>
                </tr>
              ) : (
                students.map((s: any) => {
                  const rate = s.attendance_percentage;
                  const isRed = rate < 65;
                  const isAmber = rate >= 65 && rate < 75;

                  return (
                    <tr key={s.student_id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-indigo-400 font-semibold">
                        {s.masked_username}
                      </td>
                      <td className="py-3.5 px-4 text-slate-200">
                        {s.course} (Yr {s.year || 1})
                      </td>
                      <td className="py-3.5 px-4 w-48">
                        <div className="flex items-center gap-3">
                          <span className={`font-mono font-bold text-[11px] ${
                            isRed ? 'text-rose-400' : isAmber ? 'text-amber-400' : 'text-emerald-400'
                          }`}>
                            {rate}%
                          </span>
                          <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                            <div 
                              className={`h-2 rounded-full ${
                                isRed ? 'bg-rose-500' : isAmber ? 'bg-amber-500' : 'bg-emerald-500'
                              }`} 
                              style={{ width: `${Math.min(100, rate)}%` }} 
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-300">
                        {s.missed_sessions} missed / {s.sessions_held} held
                      </td>
                      <td className="py-3.5 px-4">
                        {s.trend === 'improving' && (
                          <span className="flex items-center gap-1 text-emerald-400 font-semibold text-[11px]">
                            <ArrowUpRight className="h-3.5 w-3.5" /> Improving
                          </span>
                        )}
                        {s.trend === 'declining' && (
                          <span className="flex items-center gap-1 text-rose-400 font-semibold text-[11px]">
                            <ArrowDownRight className="h-3.5 w-3.5" /> Declining
                          </span>
                        )}
                        {s.trend === 'steady' && (
                          <span className="flex items-center gap-1 text-slate-400 text-[11px]">
                            <ArrowRight className="h-3.5 w-3.5" /> Steady
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {s.is_at_risk ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                            At Risk
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            Compliant
                          </span>
                        )}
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
