import React, { useState, useEffect } from 'react';
import { 
  BarChart3, Building2, Calendar, Users, GraduationCap, 
  ShieldAlert, BrainCircuit, AlertTriangle, LogOut, Radio, 
  QrCode, ShieldCheck, Activity, Layers, Eye, ArrowLeft, Menu, X
} from 'lucide-react';
import { getStoredUser, clearAdminAuth, AdminUser, adminFetch } from './lib/api';
import Login from './components/Login';
import Overview from './components/Overview';
import Tenants from './components/Tenants';
import Sessions from './components/Sessions';
import UsersComponent from './components/Users';
import Academic from './components/Academic';
import Security from './components/Security';
import AskTheData from './components/AskTheData';
import StudentsRisk from './components/StudentsRisk';

export default function App() {
  const [currentUser, setCurrentUser] = useState<AdminUser | null>(getStoredUser());
  const [impersonatedTenant, setImpersonatedTenant] = useState<{ id: number; name: string; subdomain: string } | null>(() => {
    const savedTenant = localStorage.getItem('admin_tenant');
    if (savedTenant) {
      return { id: 0, name: savedTenant.toUpperCase(), subdomain: savedTenant };
    }
    return null;
  });
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [inProgressCount, setInProgressCount] = useState<number>(0);
  const [lastSyncSeconds, setLastSyncSeconds] = useState<number>(3);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);

  // Poll in-progress sessions & live sync status
  useEffect(() => {
    if (!currentUser) return;

    let lastSyncTimestamp = Date.now();

    const fetchSync = async () => {
      try {
        const res = await adminFetch('/admin/live-status/');
        if (res.ok) {
          const d = await res.json();
          setInProgressCount(d.in_progress_count || 0);
          lastSyncTimestamp = Date.now();
          setLastSyncSeconds(0);
        }
      } catch (e) {
        // Silently keep polling
      }
    };

    fetchSync();
    const pollInterval = setInterval(fetchSync, 15000);
    const ticker = setInterval(() => {
      setLastSyncSeconds(Math.max(0, Math.floor((Date.now() - lastSyncTimestamp) / 1000)));
    }, 1000);

    return () => {
      clearInterval(pollInterval);
      clearInterval(ticker);
    };
  }, [currentUser, impersonatedTenant]);

  if (!currentUser) {
    return <Login onLoginSuccess={(u) => setCurrentUser(u)} />;
  }

  const isSuperuser = Boolean(currentUser.is_superuser || currentUser.username === 'admin');
  const isPlatformSuperadmin = isSuperuser && !impersonatedTenant;
  const isEnterprise = currentUser.tenant_type === 'ENTERPRISE';

  // Admin Initials for Profile Pill
  const initials = (
    (currentUser.first_name?.[0] || '') + 
    (currentUser.last_name?.[0] || '')
  ).toUpperCase() || currentUser.username.slice(0, 2).toUpperCase();

  const handleLogout = () => {
    clearAdminAuth();
    setImpersonatedTenant(null);
    setCurrentUser(null);
  };

  // Nav Items configured per Role & Tenant Visibility Matrix
  // Superadmin has high-level governance; Campus specific curriculum only appears in Impersonation / Campus Admin mode
  const navItems = [
    {
      id: 'overview',
      label: isPlatformSuperadmin ? 'Global Overview' : (isEnterprise ? 'Shift Console' : 'Campus Overview'),
      icon: BarChart3,
      show: true,
    },
    {
      id: 'tenants',
      label: 'Tenant Organizations',
      icon: Building2,
      show: isPlatformSuperadmin, // Only shown in Platform Superadmin mode
      badge: 'Superuser'
    },
    {
      id: 'academic',
      label: isEnterprise ? 'Org Structure' : 'Academic Structure',
      icon: GraduationCap,
      show: !isPlatformSuperadmin, // Campus curriculum only visible when inspecting a tenant or for tenant admin
    },
    {
      id: 'risk',
      label: isEnterprise ? 'Attendance Risk' : 'Students At Risk',
      icon: AlertTriangle,
      show: !isPlatformSuperadmin, // Campus academic warning only visible when inspecting a tenant or for tenant admin
    },
    {
      id: 'sessions',
      label: isPlatformSuperadmin ? 'Live Sessions & Concurrency' : (isEnterprise ? 'Shifts & Meetings' : 'Sessions (Lectures)'),
      icon: Calendar,
      show: true,
    },
    {
      id: 'users',
      label: isPlatformSuperadmin ? 'Global User Directory' : (isEnterprise ? 'Personnel Registry' : 'User Registry'),
      icon: Users,
      show: true,
    },
    {
      id: 'security',
      label: isPlatformSuperadmin ? 'Security & Fraud Radar' : 'Security & Integrity',
      icon: ShieldAlert,
      show: true,
    },
    {
      id: 'ask',
      label: 'Ask the Data',
      icon: BrainCircuit,
      show: true,
      badge: 'AI Analyst'
    },
  ];

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Mobile Drawer Overlay */}
      {sidebarOpen && (
        <div 
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden transition-opacity" 
        />
      )}

      {/* Sidebar */}
      <aside className={`fixed md:static inset-y-0 left-0 z-50 w-64 bg-slate-900 border-r border-slate-800 flex flex-col justify-between shrink-0 transition-transform duration-300 ${
        sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'
      }`}>
        <div>
          {/* Brand header */}
          <div className="p-6 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shadow-inner">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-100 tracking-tight">Attenda Admin</h1>
                <div className="text-[10px] text-slate-400 font-medium">
                  {impersonatedTenant 
                    ? `${impersonatedTenant.name} (Scoped)`
                    : (isSuperuser ? 'Platform Superuser' : (currentUser.tenant_name || 'Campus Tenant Realm'))}
                </div>
              </div>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="md:hidden p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Navigation links */}
          <nav className="p-3 space-y-1">
            {navItems.filter(item => item.show).map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive 
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' 
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded tracking-wide ${
                      isActive 
                        ? 'bg-white/20 text-white' 
                        : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer Telemetry */}
        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-500 space-y-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-mono text-slate-400">WebSocket / Channel layer</span>
          </div>
          <div className="text-[10px] text-slate-500">
            Last event {lastSyncSeconds}s ago · 120 req/min
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Impersonation Alert Banner */}
        {impersonatedTenant && (
          <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 md:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-200 shrink-0">
            <div className="flex items-center gap-2.5">
              <Eye className="h-4 w-4 text-amber-400 animate-pulse shrink-0" />
              <span>
                Drill-Down Active: Inspecting <strong className="text-amber-100 font-bold">{impersonatedTenant.name}</strong> ({impersonatedTenant.subdomain}.attenda.com)
              </span>
              <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-mono border border-amber-500/30">
                Tenant Scoped Mode
              </span>
            </div>
            <button
              onClick={() => {
                setImpersonatedTenant(null);
                localStorage.removeItem('admin_tenant');
                setActiveTab('tenants');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold text-xs border border-amber-500/40 transition-colors cursor-pointer shadow-sm self-start sm:self-auto"
              title="Return to multi-tenant platform view"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Return to Platform Superadmin
            </button>
          </div>
        )}

        {/* Persistent Global Topbar */}
        <header className="h-16 bg-slate-900 border-b border-slate-800 px-4 md:px-6 flex items-center justify-between shrink-0">
          {/* Live Status Chips */}
          <div className="flex items-center gap-2 md:gap-3">
            {/* Mobile Hamburger Toggle */}
            <button
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              title="Open Navigation Menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Live Count Chip */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-full text-xs font-medium text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                <strong className="text-slate-100">{inProgressCount}</strong> {isEnterprise ? 'shifts' : 'sessions'} in progress
              </span>
            </div>

            {/* Cryptographic Status Indicator */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-full text-xs font-mono text-indigo-400">
              <QrCode className="h-3.5 w-3.5 text-indigo-400" />
              <span>Dynamic QR rotating · 60s</span>
            </div>
          </div>

          {/* Admin Profile Pill & Logout */}
          <div className="flex items-center gap-3">
            {/* Profile Pill */}
            <div className="flex items-center gap-2.5 bg-slate-950 border border-slate-800 pl-2 pr-3.5 py-1.5 rounded-full">
              <div className="h-7 w-7 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shadow-inner">
                {initials}
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-slate-200 leading-none">{currentUser.username}</div>
                <div className="text-[10px] text-slate-400 leading-none mt-0.5 font-mono">
                  {impersonatedTenant ? `Superuser (as ${impersonatedTenant.subdomain})` : (isSuperuser ? 'Platform Superuser' : (isEnterprise ? 'Enterprise Admin' : 'Campus Admin'))}
                </div>
              </div>
            </div>

            {/* Logout button */}
            <button
              onClick={handleLogout}
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 hover:text-rose-400 text-slate-400 transition-colors cursor-pointer"
              title="Sign out of operations console"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* View Container */}
        <main className="flex-1 overflow-y-auto p-6 bg-slate-950">
          {activeTab === 'overview' && <Overview user={currentUser} isEnterprise={isEnterprise} />}
          {activeTab === 'tenants' && isPlatformSuperadmin && (
            <Tenants 
              onImpersonate={(tenant) => {
                setImpersonatedTenant({ id: tenant.id, name: tenant.name, subdomain: tenant.subdomain });
                localStorage.setItem('admin_tenant', tenant.subdomain);
                setActiveTab('overview');
              }} 
            />
          )}
          {activeTab === 'sessions' && <Sessions isEnterprise={isEnterprise} isPlatformSuperadmin={isPlatformSuperadmin} />}
          {activeTab === 'users' && <UsersComponent currentUser={currentUser} isEnterprise={isEnterprise} isPlatformSuperadmin={isPlatformSuperadmin} />}
          {activeTab === 'academic' && <Academic />}
          {activeTab === 'risk' && <StudentsRisk />}
          {activeTab === 'security' && <Security />}
          {activeTab === 'ask' && <AskTheData />}
        </main>
      </div>
    </div>
  );
}
