'use client';

import { useState, useEffect } from 'react';
import { Camera, AlertCircle, Settings, LogOut, MapPin, BookOpen, Users, CheckCircle2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { apiRequest, endpoints } from '@/lib/api';
import LecturerScanner from './LecturerScanner';
import { useAuth } from '@/context/AuthContext';

interface VerifiedStudent {
  student_id: string;
  username: string;
  name?: string; // Optional if backend sends it
  timestamp?: string; // We'll add this locally if missing
}

interface SessionDetails {
  id: number;
  unit: string;
  location: string;
}

export default function LecturerView() {
  const { user } = useAuth();
  // Session State
  const [sessionDetails, setSessionDetails] = useState<SessionDetails | null>(null);
  const [sessionActive, setSessionActive] = useState(false);

  // Form State
  const [unitName, setUnitName] = useState('');
  const [locationName, setLocationName] = useState('');
  const [loading, setLoading] = useState(false);

  // Scanning State
  const [showCamera, setShowCamera] = useState(false);
  const [scannedCount, setScannedCount] = useState(0);
  const [verifiedCount, setVerifiedCount] = useState(0);
  const [verifiedStudents, setVerifiedStudents] = useState<VerifiedStudent[]>([]);
  const [recentScans, setRecentScans] = useState<any[]>([]); // For "Scanned" history

  // Check for existing active session on mount
  useEffect(() => {
    const checkActiveSession = async () => {
      try {
        setLoading(true);
        const sessions = await apiRequest<any[]>(endpoints.lecturerSessions);
        const active = sessions.find(s => s.is_active);
        if (active) {
          setSessionDetails({
            id: active.id,
            unit: active.course_code,
            location: active.venue || active.course_name || 'Unknown'
          });
          setSessionActive(true);
          toast.success('Restored active session!');
        }
      } catch (e) {
        console.error("Failed to check active session", e);
      } finally {
        setLoading(false);
      }
    };

    if (user?.role === 'lecturer') {
      checkActiveSession();
    }
  }, [user]);

  const handleStartSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitName) {
      toast.error('Please enter a unit name');
      return;
    }

    setLoading(true);
    try {
      // Get location if possible, else default
      let lat = 0;
      let long = 0;
      if ('geolocation' in navigator) {
        try {
          const position = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 });
          });
          lat = position.coords.latitude;
          long = position.coords.longitude;
        } catch (e) {
          console.log("Location failed, proceeding without high accuracy");
        }
      }

      const data = await apiRequest<any>(endpoints.startSession, {
        method: 'POST',
        body: JSON.stringify({
          course_code: unitName, // Mapping unitName to course_code
          location_name: locationName || 'Unknown',
          venue: locationName || 'Unknown',
          latitude: lat,
          longitude: long
        })
      });

      setSessionDetails({
        id: data.id,
        unit: data.course_code,
        location: data.venue || data.location_name || 'Unknown'
      });
      setSessionActive(true);
      toast.success('Session started! Ready to scan.');

    } catch (error: any) {
      toast.error(error.message || 'Failed to start session');
    } finally {
      setLoading(false);
    }
  };

  const handleEndSession = async () => {
    if (!sessionDetails) return;

    try {
      await apiRequest(endpoints.endSession, {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionDetails.id })
      });
      toast.info('Session ended successfully');
    } catch (e) {
      console.error(e);
      toast.error('Session ended (locally), but failed to sync.');
    }

    setSessionActive(false);
    setSessionDetails(null);
    setVerifiedStudents([]);
    setRecentScans([]);
    setVerifiedCount(0);
    setScannedCount(0);
    setUnitName('');
    setLocationName('');
  };

  // Polling for live stats (Verified count)
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (sessionActive && sessionDetails) {
      const fetchStats = async () => {
        try {
          const stats = await apiRequest<any>(endpoints.getStats(sessionDetails.id));
          setVerifiedCount(stats.fully_verified.length);
          setVerifiedStudents(stats.fully_verified);
          // Restore scanned count from current statistics
          setScannedCount(stats.scanned_pending.length + stats.fully_verified.length);
        } catch (e) {
          console.error("Stats poll failed", e);
        }
      };

      fetchStats(); // Initial
      interval = setInterval(fetchStats, 5000); // Poll every 5s
    }
    return () => clearInterval(interval);
  }, [sessionActive, sessionDetails]);


  const onScanSuccess = (data: any) => {
    // Called when the scanner successfully posts to /api/attendance/scan/
    setScannedCount(prev => prev + 1);
    const studentName = data.student_name || 'Unknown Student';

    // Add to recent scans feed (local only until next poll updates global lists)
    setRecentScans(prev => [
      { name: studentName, status: 'Verifying...', timestamp: new Date().toLocaleTimeString() },
      ...prev.slice(0, 4)
    ]);
  };

  if (!sessionDetails || !sessionActive) {
    return (
      <div className="min-h-screen bg-background text-foreground p-4 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-2xl font-bold text-center">Start Class Session</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleStartSession} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="unit">Course Code / Unit</Label>
                <div className="relative">
                  <BookOpen className="absolute left-3 top-2.5 h-5 w-5 text-muted-foreground z-10" />
                  <select
                    id="unit"
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    required
                    className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background pl-10 pr-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                  >
                    <option value="">-- Choose Assigned Unit --</option>
                    {user?.assigned_units?.map(u => (
                      <option key={u.id} value={u.code}>
                        {u.code} - {u.name} (Yr {u.year})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="location">Room / Location</Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-2.5 h-5 w-5 text-muted-foreground" />
                  <Input
                    id="location"
                    placeholder="e.g. JKUAT Hall 4"
                    className="pl-10"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                  />
                </div>
              </div>

              <Button type="submit" className="w-full h-12 text-lg" disabled={loading}>
                {loading ? 'Starting...' : 'Start Session'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground p-4 pb-24">
      {/* Header */}
      <div className="mb-6 flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold">{sessionDetails.unit}</h1>
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <MapPin size={14} />
            {sessionDetails.location || 'No Location'}
          </p>
        </div>
        <div className="animate-pulse flex items-center gap-2 px-3 py-1 bg-emerald-500/10 text-emerald-500 rounded-full text-xs font-bold border border-emerald-500/20">
          <span className="w-2 h-2 bg-emerald-500 rounded-full"></span>
          LIVE
        </div>
      </div>

      {/* Main Stats Grid */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-card p-4 rounded-xl border border-border">
          <p className="text-muted-foreground text-xs uppercase font-medium">Scanned</p>
          <p className="text-3xl font-bold">{scannedCount}</p>
        </div>
        <div className="bg-card p-4 rounded-xl border border-border">
          <p className="text-muted-foreground text-xs uppercase font-medium">Verified</p>
          <p className="text-3xl font-bold text-emerald-500">{verifiedCount}</p>
        </div>
      </div>

      {/* Camera Trigger */}
      <button
        onClick={() => setShowCamera(true)}
        className="w-full mb-8 py-6 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-lg transition-all shadow-lg hover:shadow-blue-600/25 flex flex-col items-center justify-center gap-2 active:scale-95"
      >
        <Camera size={32} />
        Open Scanner
      </button>

      {/* Recent Activity Feed */}
      <div className="mb-8">
        <h2 className="text-sm font-bold text-muted-foreground uppercase mb-4 tracking-wider">Recent Activity</h2>

        <div className="space-y-3">
          {/* Show verified students from poll */}
          {verifiedStudents.slice(0, 3).map((student, idx) => (
            <div key={`ver-${idx}`} className="flex items-center justify-between p-3 bg-secondary/30 rounded-lg border border-border/50">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-500">
                  <CheckCircle2 size={16} />
                </div>
                <div>
                  <p className="font-medium text-sm">{student.username}</p>
                  <p className="text-xs text-muted-foreground">Student ID: {student.student_id?.toString().slice(0, 5)}...</p>
                </div>
              </div>
              <span className="text-xs font-mono text-emerald-500">VERIFIED</span>
            </div>
          ))}

          {recentScans.map((scan, idx) => (
            <div key={`scan-${idx}`} className="flex items-center justify-between p-3 bg-secondary/30 rounded-lg border border-border/50 opacity-70">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-yellow-500/20 flex items-center justify-center text-yellow-500">
                  <Users size={16} />
                </div>
                <div>
                  <p className="font-medium text-sm">{scan.name}</p>
                  <p className="text-xs text-muted-foreground">{scan.timestamp}</p>
                </div>
              </div>
              <span className="text-xs font-mono text-yellow-500">...WAITING</span>
            </div>
          ))}

          {verifiedStudents.length === 0 && recentScans.length === 0 && (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No activity yet
            </div>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-3 mt-auto">
        <Button variant="outline" className="h-12 border-border bg-background">
          <Settings size={18} className="mr-2" />
          Settings
        </Button>
        <Button
          variant="destructive"
          className="h-12 bg-red-600/10 text-red-500 hover:bg-red-600/20 border border-red-500/20"
          onClick={handleEndSession}
        >
          <LogOut size={18} className="mr-2" />
          End
        </Button>
      </div>

      {/* Camera Modal */}
      {showCamera && (
        <LecturerScanner
          sessionId={sessionDetails.id}
          onClose={() => setShowCamera(false)}
          onScanSuccess={onScanSuccess}
        />
      )}
    </div>
  );
}
