'use client';

import { useState, useEffect } from 'react';
import StudentAttendance from '@/components/StudentAttendance';
import LecturerSession from '@/components/LecturerSession';
import HistoryView from '@/components/HistoryView';
import ProfileView from '@/components/ProfileView';
import Navigation from '@/components/Navigation';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import OnboardingOverlay from '@/components/OnboardingOverlay';
import AdminView from '@/components/AdminView';
import { useRouter } from 'next/navigation';

export default function Page() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'home' | 'history' | 'profile'>('home');

  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/login');
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#0A0B0D] text-zinc-400 font-mono text-xs space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#3ED6B8] border-t-transparent animate-spin" />
        <span className="tracking-widest uppercase">Initializing Telemetry Node...</span>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (user.role === 'admin') {
    return (
      <ProtectedRoute>
        <AdminView />
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="relative min-h-screen bg-[#0A0B0D] text-[#F1F5FA] pb-24 selection:bg-[#3ED6B8]/20 selection:text-[#3ED6B8]">
        {/* Onboarding Overlay */}
        {user.is_first_login && <OnboardingOverlay />}

        {/* Content based on active tab */}
        <main className="w-full">
          {activeTab === 'home' &&
            (user.role === 'student' ? <StudentAttendance /> : <LecturerSession />)}
          {activeTab === 'history' && <HistoryView userRole={user.role} />}
          {activeTab === 'profile' && <ProfileView userRole={user.role} />}
        </main>

        {/* Persistent Cybernetic Navigation Bar */}
        <Navigation
          activeTab={activeTab}
          onTabChange={setActiveTab}
          userRole={user.role}
        />
      </div>
    </ProtectedRoute>
  );
}
