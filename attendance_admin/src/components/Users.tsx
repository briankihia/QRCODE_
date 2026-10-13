import React, { useState, useEffect } from 'react';
import { 
  Users as UsersIcon, UserPlus, Smartphone, RotateCcw, Trash2, Edit3, 
  GraduationCap, Briefcase, RefreshCw, CheckCircle, AlertCircle, ShieldAlert,
  X, KeyRound, Lock 
} from 'lucide-react';
import { adminFetch, AdminUser } from '../lib/api';

interface UsersProps {
  currentUser: AdminUser;
  isEnterprise: boolean;
  isPlatformSuperadmin?: boolean;
}

export default function Users({ currentUser, isEnterprise, isPlatformSuperadmin = false }: UsersProps) {
  const [activeSubTab, setActiveSubTab] = useState<'admins' | 'students' | 'lecturers' | 'provision'>(
    isPlatformSuperadmin ? 'admins' : 'students'
  );
  const [students, setStudents] = useState<any[]>([]);
  const [lecturers, setLecturers] = useState<any[]>([]);
  const [tenantAdmins, setTenantAdmins] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Form states (Provisioning)
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<'STUDENT' | 'LECTURER'>('STUDENT');
  const [courseId, setCourseId] = useState('');
  const [year, setYear] = useState('1');
  const [submitting, setSubmitting] = useState(false);

  // Edit User Modal states
  const [editUser, setEditUser] = useState<any | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<'STUDENT' | 'LECTURER' | 'ADMIN'>('STUDENT');
  const [editCourseId, setEditCourseId] = useState('');
  const [editYear, setEditYear] = useState('1');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const startEditUser = (u: any, defaultRole: 'STUDENT' | 'LECTURER' | 'ADMIN') => {
    setEditUser(u);
    const parts = (u.name || '').split(' ');
    setEditFirstName(parts[0] || '');
    setEditLastName(parts.slice(1).join(' ') || '');
    setEditEmail(u.email || '');
    setEditRole(defaultRole);
    setEditCourseId(u.course_id ? String(u.course_id) : '');
    setEditYear(u.year ? String(u.year) : '1');
    setEditPassword('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setSavingEdit(true);
    try {
      const res = await adminFetch('/admin/users/', {
        method: 'PUT',
        body: JSON.stringify({
          user_id: editUser.id,
          first_name: editFirstName,
          last_name: editLastName,
          email: editEmail,
          role: editRole,
          course_id: editRole === 'STUDENT' ? editCourseId : undefined,
          year: editRole === 'STUDENT' ? editYear : undefined,
          password: editPassword.trim() || undefined,
        })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ text: data.message, type: 'success' });
        setEditUser(null);
        fetchUsers();
      } else {
        setMessage({ text: data.error || 'Failed to update user', type: 'error' });
      }
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setSavingEdit(false);
    }
  };

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const res = await adminFetch('/admin/users/');
      if (res.ok) {
        const data = await res.json();
        setStudents(data.students || []);
        setLecturers(data.lecturers || []);
        setTenantAdmins(data.tenant_admins || []);
      }

      const cRes = await adminFetch('/admin/academic/');
      if (cRes.ok) {
        const cData = await cRes.json();
        setCourses(cData.courses || []);
      }
    } catch (e) {
      console.error('Failed to load users', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleResetDevice = async (studentId: number, studentUsername: string) => {
    if (!confirm(`Are you sure you want to unbind the physical device ID for student ${studentUsername}? They will be able to register a new smartphone on next login.`)) {
      return;
    }

    try {
      const res = await adminFetch('/admin/users/', {
        method: 'POST',
        body: JSON.stringify({ action: 'reset_device', student_id: studentId })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ text: data.message, type: 'success' });
        fetchUsers();
      } else {
        setMessage({ text: data.error || 'Failed to reset device', type: 'error' });
      }
    } catch (e: any) {
      setMessage({ text: e.message, type: 'error' });
    }
  };

  const handleDeleteUser = async (userId: number, targetUsername: string) => {
    if (!confirm(`Delete user '${targetUsername}' permanently? This action cannot be reversed.`)) {
      return;
    }

    try {
      const res = await adminFetch('/admin/users/', {
        method: 'DELETE',
        body: JSON.stringify({ user_id: userId })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ text: data.message, type: 'success' });
        fetchUsers();
      } else {
        setMessage({ text: data.error || 'Failed to delete user', type: 'error' });
      }
    } catch (e: any) {
      setMessage({ text: e.message, type: 'error' });
    }
  };

  const handleProvisionUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);

    try {
      const res = await adminFetch('/admin/users/', {
        method: 'POST',
        body: JSON.stringify({
          username,
          password,
          email,
          first_name: firstName,
          last_name: lastName,
          role,
          course_id: role === 'STUDENT' ? courseId : undefined,
          year: role === 'STUDENT' ? year : undefined,
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to provision user');
      }

      setMessage({ text: data.message, type: 'success' });
      setUsername('');
      setPassword('');
      setEmail('');
      setFirstName('');
      setLastName('');
      fetchUsers();
      setActiveSubTab(role === 'STUDENT' ? 'students' : 'lecturers');
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 border border-slate-800 p-6 rounded-2xl backdrop-blur-md">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-100">
              {isPlatformSuperadmin ? 'Global Identity & Device Security Directory' : (isEnterprise ? 'Personnel & Device Registry' : 'Campus User & Device Security Registry')}
            </h2>
            {isPlatformSuperadmin && (
              <span className="text-[10px] font-semibold uppercase tracking-wider bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded font-mono">
                Platform Directory
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {isPlatformSuperadmin 
              ? 'Multi-tenant administrator directory, cross-institutional hardware biometric bindings audit, and password overrides'
              : 'Hardware device ID unbinding, credential provisioning, and role administration'}
          </p>
        </div>

        {/* Sub-tab pills */}
        <div className="flex items-center gap-1.5 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
          {isPlatformSuperadmin && (
            <button
              onClick={() => setActiveSubTab('admins')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-2 ${
                activeSubTab === 'admins' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Tenant Administrators ({tenantAdmins.length})
            </button>
          )}
          <button
            onClick={() => setActiveSubTab('students')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'students' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            {isEnterprise ? 'Employees' : (isPlatformSuperadmin ? 'Enrolled Students' : 'Students')} ({students.length})
          </button>
          <button
            onClick={() => setActiveSubTab('lecturers')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'lecturers' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            {isEnterprise ? 'Supervisors' : (isPlatformSuperadmin ? 'Lecturers' : 'Lecturers')} ({lecturers.length})
          </button>
          {/* "Provision User" is strictly for Campus Admins or when drill-down into a tenant scope */}
          {!isPlatformSuperadmin && (
            <button
              onClick={() => setActiveSubTab('provision')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-2 ${
                activeSubTab === 'provision' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Enroll Campus User
            </button>
          )}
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

      {/* Sub-view 0: Tenant Root Administrators (Platform Superadmin exclusive) */}
      {activeSubTab === 'admins' && isPlatformSuperadmin && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                Tenant Root Administrators
              </h3>
              <p className="text-xs text-slate-400">
                Administrative accounts provisioned to govern institution tenant scopes (is_staff = True)
              </p>
            </div>
            <button onClick={fetchUsers} className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Admin Username</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Contact Email</th>
                  <th className="py-3 px-4">System Role</th>
                  <th className="py-3 px-4">Provisioned Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-medium">
                {tenantAdmins.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No tenant root administrators registered yet. Onboard tenants in Tenant Organizations.
                    </td>
                  </tr>
                ) : (
                  tenantAdmins.map((a: any) => (
                    <tr key={a.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 font-mono text-indigo-400 font-semibold">{a.username}</td>
                      <td className="py-3 px-4 text-slate-100">{a.name}</td>
                      <td className="py-3 px-4 text-slate-300">{a.email || '—'}</td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                          {a.role}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-400">{a.date_joined}</td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          {a.is_active ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          onClick={() => startEditUser(a, 'ADMIN')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600 border border-indigo-500/30 text-indigo-300 hover:text-white transition-all text-xs font-semibold cursor-pointer"
                          title="Override administrator password or update contact email"
                        >
                          <Edit3 className="h-3 w-3" />
                          Override Credential
                        </button>
                        <button
                          onClick={() => handleDeleteUser(a.id, a.username)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition-colors text-xs font-medium cursor-pointer"
                          title="Deprovision tenant admin"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-view 1: Students / Attendees Registry */}
      {activeSubTab === 'students' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                {isEnterprise ? 'Enrolled Personnel Directory' : 'Enrolled Students & Device Security'}
              </h3>
              <p className="text-xs text-slate-400">
                Manage hardware bindings to enforce anti-fraud single-device policies
              </p>
            </div>
            <button onClick={fetchUsers} className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Registration / ID</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Program & Cohort</th>
                  <th className="py-3 px-4">Attendance Rate</th>
                  <th className="py-3 px-4">Bound Hardware Device ID</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-medium">
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      No students found in the active tenant.
                    </td>
                  </tr>
                ) : (
                  students.map((s: any) => (
                    <tr key={s.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-indigo-400 font-semibold">{s.username}</td>
                      <td className="py-3.5 px-4">
                        <div className="text-slate-100">{s.name}</div>
                        <div className="text-[10px] text-slate-500">{s.email || 'No email registered'}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        <span className="bg-slate-950 border border-slate-800 px-2 py-0.5 rounded text-[11px]">
                          {s.course} (Yr {s.year})
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                          s.attendance_percentage >= 75 
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}>
                          {s.attendance_percentage}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400">
                        {s.primary_device_id === 'Not Bound' ? (
                          <span className="text-slate-500 italic">Unbound</span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-slate-300">
                            <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
                            {s.primary_device_id.slice(0, 16)}...
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => startEditUser(s, 'STUDENT')}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600/20 hover:text-indigo-400 text-slate-400 transition-colors cursor-pointer"
                            title="Edit Profile & Password"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleResetDevice(s.id, s.username)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-amber-600/20 hover:text-amber-400 text-slate-400 transition-colors cursor-pointer"
                            title="Reset Bound Device ID"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteUser(s.id, s.username)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/20 hover:text-rose-400 text-slate-400 transition-colors cursor-pointer"
                            title="Delete Student"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-view 2: Lecturers / Facilitators Registry */}
      {activeSubTab === 'lecturers' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                {isEnterprise ? 'Supervisors & Hosts' : 'Faculty Lecturers & Facilitators'}
              </h3>
              <p className="text-xs text-slate-400">Instructors authorized to start active sessions</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Username</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Contact Email</th>
                  <th className="py-3 px-4">Sessions Hosted</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-medium">
                {lecturers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-500">
                      No lecturers registered yet.
                    </td>
                  </tr>
                ) : (
                  lecturers.map((l: any) => (
                    <tr key={l.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-indigo-400 font-semibold">{l.username}</td>
                      <td className="py-3.5 px-4 text-slate-100">{l.name}</td>
                      <td className="py-3.5 px-4 text-slate-400">{l.email || 'N/A'}</td>
                      <td className="py-3.5 px-4 font-mono text-slate-300">{l.sessions_hosted} lectures</td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => startEditUser(l, 'LECTURER')}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600/20 hover:text-indigo-400 text-slate-400 transition-colors cursor-pointer"
                            title="Edit Profile & Password"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteUser(l.id, l.username)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/20 hover:text-rose-400 text-slate-400 transition-colors cursor-pointer"
                            title="Delete Lecturer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-view 3: Provision New User Form */}
      {activeSubTab === 'provision' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="text-sm font-bold text-slate-100 mb-1 flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-indigo-400" /> Provision Account
          </h3>
          <p className="text-xs text-slate-400 mb-6">
            Directly create and onboard new participants into the active tenant environment
          </p>

          <form onSubmit={handleProvisionUser} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Role Type</label>
                <select
                  value={role}
                  onChange={(e: any) => setRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="STUDENT">{isEnterprise ? 'Employee (Attendee)' : 'Student (Attendee)'}</option>
                  <option value="LECTURER">{isEnterprise ? 'Supervisor (Host)' : 'Lecturer (Faculty)'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Username / Reg No</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  placeholder="e.g. ST202401 or prof_smith"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">First Name</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Jane"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Last Name</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Doe"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Contact Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jane.doe@example.ac.ke"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Initial Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="••••••••••••"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {role === 'STUDENT' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Academic Degree Program</label>
                    <select
                      value={courseId}
                      onChange={(e) => setCourseId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">Select Degree Program</option>
                      {courses.map((c: any) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Current Year of Study</label>
                    <select
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="1">Year 1</option>
                      <option value="2">Year 2</option>
                      <option value="3">Year 3</option>
                      <option value="4">Year 4</option>
                    </select>
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium px-6 py-2.5 rounded-xl text-xs flex items-center gap-2 transition-all shadow-lg shadow-indigo-600/20 cursor-pointer"
              >
                {submitting ? 'Creating User...' : 'Provision Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit User Profile & Password Modal */}
      {editUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative">
            <div className="flex items-center justify-between mb-4 pb-4 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <Edit3 className="h-4 w-4 text-indigo-400" />
                  Edit User Profile
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Updating account <code className="text-indigo-300 font-mono">@{editUser.username}</code>
                </p>
              </div>
              <button
                onClick={() => setEditUser(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">First Name</label>
                  <input
                    type="text"
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Last Name</label>
                  <input
                    type="text"
                    value={editLastName}
                    onChange={(e) => setEditLastName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Email Address</label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Role</label>
                  <select
                    value={editRole}
                    onChange={(e: any) => setEditRole(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="STUDENT">Student</option>
                    <option value="LECTURER">Lecturer</option>
                    <option value="ADMIN">Administrator</option>
                  </select>
                </div>

                {editRole === 'STUDENT' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Year of Study</label>
                    <select
                      value={editYear}
                      onChange={(e) => setEditYear(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="1">Year 1</option>
                      <option value="2">Year 2</option>
                      <option value="3">Year 3</option>
                      <option value="4">Year 4</option>
                    </select>
                  </div>
                ) : (
                  <div />
                )}
              </div>

              {editRole === 'STUDENT' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Degree Program</label>
                  <select
                    value={editCourseId}
                    onChange={(e) => setEditCourseId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">Unassigned</option>
                    {courses.map((c: any) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-2 border-t border-slate-800">
                <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center gap-1.5">
                  <Lock className="h-3 w-3 text-amber-400" />
                  Reset / Override Password <span className="text-slate-500 text-[10px]">(leave blank to keep current)</span>
                </label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Enter new password to override"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 placeholder-slate-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer shadow-lg shadow-indigo-600/20"
                >
                  {savingEdit ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
