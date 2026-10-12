import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, AlertOctagon, Smartphone, KeyRound, 
  RefreshCw, CheckCircle2, Clock, MapPin, Search 
} from 'lucide-react';
import { adminFetch } from '../lib/api';

export default function Security() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');

  const fetchSecurity = async () => {
    try {
      setLoading(true);
      const res = await adminFetch('/admin/security/');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (e) {
      console.error('Failed to load security incidents', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSecurity();
  }, []);

  const metrics = data?.metrics || {
    device_binding_mismatches: 0,
    unverified_abandonments: 0,
    biometric_failures: 0,
    invalid_token_attempts: 0,
    total_security_events: 0
  };

  const incidents = (data?.incidents || []).filter((inc: any) => {
    if (filterSeverity === 'ALL') return true;
    return inc.severity === filterSeverity;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 border border-slate-800 p-6 rounded-2xl backdrop-blur-md">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-rose-500" />
            Security, Anti-Fraud & Verification Integrity Center
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Audit logs for hardware device binding collisions, unverified scan abandonments, and biometric mismatches
          </p>
        </div>
        <button
          onClick={fetchSecurity}
          className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors flex items-center gap-2 text-xs font-medium cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Audit Feed
        </button>
      </div>

      {/* A. Top Fraud & Violation KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Unverified Scan Abandonment */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Unverified Abandonments</span>
            <AlertOctagon className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-2">{metrics.unverified_abandonments}</div>
          <p className="text-[11px] text-slate-400 mt-1">Scanned QR but skipped biometrics</p>
        </div>

        {/* KPI 2: Device Mismatches */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Device Collisions</span>
            <Smartphone className="h-4 w-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-rose-400 mt-2">{metrics.device_binding_mismatches}</div>
          <p className="text-[11px] text-slate-400 mt-1">Unauthorized phone login attempts</p>
        </div>

        {/* KPI 3: Biometric Match Failures */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Biometric Rejections</span>
            <KeyRound className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold text-indigo-400 mt-2">{metrics.biometric_failures}</div>
          <p className="text-[11px] text-slate-400 mt-1">Dlib face distance / Passkey fails</p>
        </div>

        {/* KPI 4: Invalid / Expired QR Tokens */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Stale / Replay Nonce</span>
            <ShieldAlert className="h-4 w-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-slate-100 mt-2">{metrics.invalid_token_attempts}</div>
          <p className="text-[11px] text-slate-400 mt-1">Expired 60s dynamic QR windows</p>
        </div>
      </div>

      {/* B. Flagged Incidents Feed (Audit Stream) */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-100">Flagged Incidents Audit Feed</h3>
            <p className="text-xs text-slate-400">Chronological tamper-proof ledger of verification anomalies</p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Filter Severity:</span>
            {['ALL', 'HIGH', 'MEDIUM'].map((sev) => (
              <button
                key={sev}
                onClick={() => setFilterSeverity(sev)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filterSeverity === sev 
                    ? 'bg-indigo-600 text-white' 
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Incident Classification</th>
                <th className="py-3 px-4">User / Attendee</th>
                <th className="py-3 px-4">Session & Course</th>
                <th className="py-3 px-4">Audit Description</th>
                <th className="py-3 px-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {incidents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500/50 mx-auto mb-2" />
                    Zero security violations detected in the audit stream.
                  </td>
                </tr>
              ) : (
                incidents.map((inc: any) => (
                  <tr key={inc.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-4">
                      {inc.severity === 'HIGH' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                          HIGH
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                          MEDIUM
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-200">
                      {inc.incident_type}
                    </td>
                    <td className="py-3.5 px-4">
                      {inc.user ? (
                        <div>
                          <div className="font-semibold text-slate-100">{inc.user.name || inc.user.username}</div>
                          <div className="text-[10px] font-mono text-indigo-400">{inc.user.username}</div>
                        </div>
                      ) : (
                        <span className="text-slate-500 italic">Anonymous Attempt</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-300">
                      {inc.session ? inc.session.course_code : 'N/A'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 max-w-xs">
                      {inc.description}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-400 whitespace-nowrap">
                      {new Date(inc.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
