import React, { useState, useEffect } from 'react';
import { Building2, Plus, ShieldCheck, UserCheck, RefreshCw, CheckCircle, AlertCircle, Layers, Eye, Power } from 'lucide-react';
import { adminFetch } from '../lib/api';

interface TenantsProps {
  onImpersonate?: (tenant: any) => void;
}

export default function Tenants({ onImpersonate }: TenantsProps) {
  const [tenants, setTenants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [subdomain, setSubdomain] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const fetchTenants = async () => {
    try {
      setLoading(true);
      const res = await adminFetch('/admin/tenants/');
      if (res.ok) {
        const data = await res.json();
        setTenants(data.tenants || []);
      }
    } catch (e: any) {
      console.error('Failed to load tenants', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTenants();
  }, []);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);

    try {
      const res = await adminFetch('/admin/tenants/', {
        method: 'POST',
        body: JSON.stringify({
          name,
          subdomain,
          admin_username: adminUsername,
          admin_email: adminEmail,
          admin_password: adminPassword,
        })
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to provision tenant');
      }

      setMessage({ text: json.message || 'Tenant provisioned successfully', type: 'success' });
      setName('');
      setSubdomain('');
      setAdminUsername('');
      setAdminEmail('');
      setAdminPassword('');
      fetchTenants();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (tenantId: number, currentActive: boolean) => {
    try {
      const res = await adminFetch('/admin/tenants/', {
        method: 'PATCH',
        body: JSON.stringify({ tenant_id: tenantId, is_active: !currentActive })
      });
      const json = await res.json();
      if (res.ok) {
        setMessage({ text: json.message || 'Tenant status updated', type: 'success' });
        fetchTenants();
      } else {
        setMessage({ text: json.error || 'Failed to update status', type: 'error' });
      }
    } catch (e: any) {
      setMessage({ text: e.message || 'Error updating tenant', type: 'error' });
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="bg-slate-900/60 border border-slate-800 p-6 rounded-2xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-slate-100">Multi-Tenant Organization Hub</h2>
              <span className="text-[10px] font-semibold uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded">
                Superuser Exclusive
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Provision independent collegiate campuses and corporate tenant workspaces with isolated data partitions
            </p>
          </div>
        </div>
      </div>

      {message && (
        <div className={`p-4 rounded-xl border text-xs flex items-center gap-3 ${
          message.type === 'success' 
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' 
            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        }`}>
          {message.type === 'success' ? <CheckCircle className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <div>{message.text}</div>
        </div>
      )}

      {/* A. Onboard New Tenant Panel */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <h3 className="text-sm font-bold text-slate-100 mb-1 flex items-center gap-2">
          <Plus className="h-4 w-4 text-indigo-400" /> Onboard New Tenant Environment
        </h3>
        <p className="text-xs text-slate-400 mb-6">
          Provisions a cryptographic tenant realm alongside its root administrator account (is_staff = True)
        </p>

        <form onSubmit={handleCreateTenant} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Section 1: Organization Details */}
            <div className="bg-slate-950/60 border border-slate-800/80 p-5 rounded-xl space-y-4">
              <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-2">
                <Building2 className="h-3.5 w-3.5" /> 1. Organization Details
              </h4>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Institution / Company Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="e.g. University of Nairobi"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Tenant Subdomain Slug
                </label>
                <div className="flex items-center">
                  <input
                    type="text"
                    value={subdomain}
                    onChange={(e) => setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    required
                    placeholder="uon"
                    className="w-full bg-slate-900 border border-slate-800 rounded-l-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                  />
                  <span className="bg-slate-800 border border-l-0 border-slate-800 px-3 py-2 text-xs text-slate-400 rounded-r-xl font-mono">
                    .attenda.com
                  </span>
                </div>
              </div>
            </div>

            {/* Section 2: Initial Administrator Account */}
            <div className="bg-slate-950/60 border border-slate-800/80 p-5 rounded-xl space-y-4">
              <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5" /> 2. Root Tenant Administrator
              </h4>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Admin Username
                </label>
                <input
                  type="text"
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  required
                  placeholder="e.g. uon_admin"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Admin Contact Email
                </label>
                <input
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@uon.ac.ke"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Initial Password
                </label>
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  required
                  placeholder="••••••••••••"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium px-6 py-2.5 rounded-xl text-xs flex items-center gap-2 transition-all shadow-lg shadow-indigo-600/20 cursor-pointer"
            >
              {submitting ? 'Provisioning Environment...' : 'Commit & Provision Tenant'}
            </button>
          </div>
        </form>
      </div>

      {/* B. Active Organizations Directory */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-100">Active Institutional Environments</h3>
            <p className="text-xs text-slate-400">Auditing active tenants, global platform allocation and drill-down access</p>
          </div>
          <button
            onClick={fetchTenants}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
            title="Refresh organizations"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Tenant ID</th>
                <th className="py-3 px-4">Institution Name</th>
                <th className="py-3 px-4">Subdomain</th>
                <th className="py-3 px-4">Students</th>
                <th className="py-3 px-4">Lecturers</th>
                <th className="py-3 px-4">Sessions</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {tenants.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No custom tenants provisioned yet. Operating on Global Default Realm.
                  </td>
                </tr>
              ) : (
                tenants.map((t: any) => {
                  const isActive = t.status === 'Active';
                  return (
                    <tr key={t.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 font-mono text-slate-400">TNT-{String(t.id).padStart(3, '0')}</td>
                      <td className="py-3 px-4 text-slate-100 font-semibold">{t.name}</td>
                      <td className="py-3 px-4 font-mono text-indigo-400">{t.subdomain}.attenda.com</td>
                      <td className="py-3 px-4 text-slate-300">{t.student_count}</td>
                      <td className="py-3 px-4 text-slate-300">{t.lecturer_count}</td>
                      <td className="py-3 px-4 text-slate-300">{t.session_count}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                          isActive 
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}>
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onImpersonate?.(t)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600 border border-indigo-500/30 text-indigo-300 hover:text-white transition-all text-xs font-semibold cursor-pointer shadow-sm"
                            title={`Drill down & view dashboard as ${t.name}`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View As
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(t.id, isActive)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/30'
                                : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            }`}
                            title={isActive ? 'Suspend tenant access' : 'Activate tenant access'}
                          >
                            <Power className="h-3 w-3" />
                            {isActive ? 'Suspend' : 'Activate'}
                          </button>
                        </div>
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
