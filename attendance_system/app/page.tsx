'use client';

import { useState } from 'react';
import StudentView from '@/components/StudentView';
import LecturerView from '@/components/LecturerView';
import HistoryView from '@/components/HistoryView';
import ProfileView from '@/components/ProfileView';
import Navigation from '@/components/Navigation';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import OnboardingOverlay from '@/components/OnboardingOverlay';
import AdminView from '@/components/AdminView';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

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
    return <div className="flex items-center justify-center min-h-screen bg-zinc-950 text-zinc-400">Loading...</div>;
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
      <div className="relative min-h-screen bg-gray-50 pb-20">
        {/* Onboarding Overlay */}
        {user.is_first_login && <OnboardingOverlay />}

        {/* Content based on active tab */}
        {activeTab === 'home' &&
          (user.role === 'student' ? <StudentView /> : <LecturerView />)}
        {activeTab === 'history' && <HistoryView userRole={user.role} />}
        {activeTab === 'profile' && <ProfileView userRole={user.role} />}

        {/* Navigation */}
        <Navigation
          activeTab={activeTab}
          onTabChange={setActiveTab}
          userRole={user.role}
        />
      </div>
    </ProtectedRoute>
  );
}
