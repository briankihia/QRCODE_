import React, { useState, useEffect } from 'react';
import { User, Mail, Phone, LogOut, Settings, Camera, Fingerprint, CheckCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, endpoints } from '@/lib/api';
import FaceRegistration from './FaceRegistration';

interface ProfileData {
  name: string;
  id: string;
  email: string;
  phone: string;
  department: string;
  role: 'student' | 'lecturer' | 'admin';
  avatar?: string;
}

export default function ProfileView({ userRole }: { userRole: 'student' | 'lecturer' | 'admin' }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [isFaceRegOpen, setIsFaceRegOpen] = useState(false);
  const [biometricStatus, setBiometricStatus] = useState({
    has_face_registered: false,
    has_fingerprint_registered: false
  });
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);

  useEffect(() => {
    const fetchBiometricStatus = async () => {
      if (userRole !== 'student') return;

      setIsLoadingStatus(true);
      try {
        const status = await apiRequest<{ has_face_registered: boolean, has_fingerprint_registered: boolean }>(endpoints.biometricStatus);
        setBiometricStatus(status);
      } catch (error) {
        console.error('Failed to fetch biometric status', error);
      } finally {
        setIsLoadingStatus(false);
      }
    };

    fetchBiometricStatus();
  }, [userRole]);

  if (!user) {
    return <div>Loading profile...</div>;
  }

  const getRoleId = (role: string, id: number) => {
    switch (role) {
      case 'student': return `STU-${id}`;
      case 'lecturer': return `LEC-${id}`;
      case 'admin': return `ADM-${id}`;
      default: return `USR-${id}`;
    }
  };

  const profileData: ProfileData = {
    name: `${user.first_name} ${user.last_name}`,
    id: getRoleId(user.role, user.id),
    email: user.email,
    phone: '+254 712 345 678', // Placeholder as it might not be in user object yet
    department: 'General Department', // Placeholder
    role: user.role,
  };

  return (
    <div className="min-h-screen bg-background text-foreground p-4 pb-24">
      {/* Profile Header */}
      <div className="text-center mb-8">
        <div className="w-24 h-24 bg-primary/20 rounded-full mx-auto mb-4 flex items-center justify-center border-2 border-primary">
          <User size={56} className="text-primary" />
        </div>
        <h1 className="text-3xl font-bold mb-1">{profileData.name}</h1>
        <p className="text-muted-foreground mb-4">{profileData.id}</p>
        <div className="inline-block px-4 py-2 bg-primary/10 rounded-full border border-primary/30">
          <p className="text-sm font-medium text-primary">
            {profileData.role === 'student' ? 'Student' : profileData.role === 'lecturer' ? 'Lecturer' : 'Admin'}
          </p>
        </div>
      </div>

      {/* Biometric Registration Cards (Student only) */}
      {userRole === 'student' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {/* Face Registration Card */}
          <div className="bg-card rounded-xl p-5 border border-border flex flex-col items-center text-center shadow-sm">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-3 ${biometricStatus.has_face_registered ? 'bg-emerald-500/20 text-emerald-500' : 'bg-primary/10 text-primary'}`}>
              <Camera size={24} />
            </div>
            <h3 className="font-bold mb-1">Face Recognition</h3>
            <p className="text-xs text-muted-foreground mb-4">Verification via camera</p>

            {biometricStatus.has_face_registered ? (
              <div className="flex items-center gap-2 text-emerald-500 font-medium text-sm py-2 px-4 bg-emerald-500/10 rounded-full">
                <CheckCircle size={16} />
                Face Registered
              </div>
            ) : (
              <button
                onClick={() => setIsFaceRegOpen(true)}
                className="w-full py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm font-medium transition-colors"
                disabled={isLoadingStatus}
              >
                {isLoadingStatus ? 'Checking...' : 'Register Face'}
              </button>
            )}
          </div>

          {/* Fingerprint Registration Card */}
          <div className="bg-card rounded-xl p-5 border border-border flex flex-col items-center text-center shadow-sm">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-3 ${biometricStatus.has_fingerprint_registered ? 'bg-emerald-500/20 text-emerald-500' : 'bg-primary/10 text-primary'}`}>
              <Fingerprint size={24} />
            </div>
            <h3 className="font-bold mb-1">Fingerprint / WebAuthn</h3>
            <p className="text-xs text-muted-foreground mb-4">Secure device biometrics</p>

            {biometricStatus.has_fingerprint_registered ? (
              <div className="flex items-center gap-2 text-emerald-500 font-medium text-sm py-2 px-4 bg-emerald-500/10 rounded-full">
                <CheckCircle size={16} />
                Fingerprint Registered
              </div>
            ) : (
              <button
                onClick={() => router.push('/register-biometrics')}
                className="w-full py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm font-medium transition-colors"
                disabled={isLoadingStatus}
              >
                {isLoadingStatus ? 'Checking...' : 'Register Fingerprint'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Contact Information */}
      <div className="bg-card rounded-xl p-6 border border-border mb-6">
        <h2 className="text-lg font-bold mb-4">Contact Information</h2>
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Mail size={20} className="text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Email</p>
              <p className="font-medium">{profileData.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Phone size={20} className="text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Phone</p>
              <p className="font-medium">{profileData.phone}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Academic Information */}
      <div className="bg-card rounded-xl p-6 border border-border mb-6">
        <h2 className="text-lg font-bold mb-4">Academic Information</h2>
        <div className="space-y-4">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">
              {userRole === 'student' ? 'Program' : 'Department'}
            </p>
            <p className="font-medium mt-1">{profileData.department}</p>
          </div>
          {userRole === 'student' && (
            <>
              <div className="border-t border-border pt-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">
                  Enrollment Status
                </p>
                <p className="font-medium mt-1">Active</p>
              </div>
              <div className="border-t border-border pt-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">
                  Year
                </p>
                <p className="font-medium mt-1">Second Year</p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Biometric Settings Status */}
      <div className="bg-card rounded-xl p-6 border border-border mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">Biometric Settings</h2>
          <Settings size={20} className="text-muted-foreground" />
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm">Fingerprint Status</span>
            <span className={`text-sm font-medium ${biometricStatus.has_fingerprint_registered ? 'text-emerald-500' : 'text-muted-foreground'}`}>
              {biometricStatus.has_fingerprint_registered ? '✓ Enrolled' : 'Not Enrolled'}
            </span>
          </div>
          <div className="border-t border-border pt-3"></div>
          <div className="flex items-center justify-between">
            <span className="text-sm">Face Recognition</span>
            <span className={`text-sm font-medium ${biometricStatus.has_face_registered ? 'text-emerald-500' : 'text-muted-foreground'}`}>
              {biometricStatus.has_face_registered ? '✓ Enrolled' : 'Not Enrolled'}
            </span>
          </div>
          <div className="border-t border-border pt-3"></div>
          <div className="flex items-center justify-between">
            <span className="text-sm">Last Sync</span>
            <span className="text-sm text-muted-foreground">Just now</span>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="space-y-3">
        <button className="w-full py-3 bg-muted hover:bg-slate-700 text-foreground rounded-lg font-medium transition-all flex items-center justify-center gap-2">
          <Settings size={18} />
          Update Biometric Data
        </button>
        <button
          onClick={logout}
          className="w-full py-3 bg-red-600/20 hover:bg-red-600/30 text-red-400 hover:text-red-300 rounded-lg font-medium transition-all flex items-center justify-center gap-2 border border-red-500/30"
        >
          <LogOut size={18} />
          Logout
        </button>
      </div>

      {/* Face Registration Modal */}
      <FaceRegistration
        isOpen={isFaceRegOpen}
        onClose={() => setIsFaceRegOpen(false)}
        onSuccess={() => {
          // Refresh logic if needed or just let the toast handle it
        }}
      />
    </div>
  );
}
