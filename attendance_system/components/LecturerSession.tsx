'use client';

import React, { useState } from 'react';
import { apiRequest, endpoints } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import LecturerScanner from '@/components/LecturerScanner';
import StatsDashboard from '@/components/StatsDashboard';
import { Power } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogFooter,
} from "@/components/ui/dialog"

export default function LecturerSession() {
    const [sessionId, setSessionId] = useState<number | null>(null);
    const [courseCode, setCourseCode] = useState('');
    const [loading, setLoading] = useState(false);
    const [isScannerOpen, setIsScannerOpen] = useState(true);

    const startSession = async () => {
        if (!courseCode) {
            toast.error('Please enter a course code');
            return;
        }

        setLoading(true);
        try {
            if ('geolocation' in navigator) {
                navigator.geolocation.getCurrentPosition(async (position) => {
                    try {
                        const payload = {
                            course_code: courseCode,
                            latitude: position.coords.latitude,
                            longitude: position.coords.longitude,
                        };

                        const response = await apiRequest<{ id: number; message?: string }>(endpoints.startSession, {
                            method: 'POST',
                            body: JSON.stringify(payload),
                        });

                        setSessionId(response.id);
                        toast.success('Session started successfully!');
                    } catch (error: any) {
                        toast.error(error.message || 'Failed to start session');
                    } finally {
                        setLoading(false);
                    }
                }, (error) => {
                    toast.error('Geolocation access denied or failed: ' + error.message);
                    setLoading(false);
                });
            } else {
                toast.error('Geolocation is not supported by this browser.');
                setLoading(false);
            }
        } catch (error: any) {
            toast.error('An unexpected error occurred');
            setLoading(false);
        }
    };

    const endSession = async () => {
        if (!sessionId) return;

        if (!confirm('Are you sure you want to end this session?')) return;

        setLoading(true);
        try {
            await apiRequest(endpoints.endSession, {
                method: 'POST',
                body: JSON.stringify({ session_id: sessionId }),
            });
            toast.success('Session ended.');
            setSessionId(null);
            setCourseCode('');
        } catch (error: any) {
            toast.error('Failed to end session: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const [manualOpen, setManualOpen] = useState(false);
    const [manualStudentId, setManualStudentId] = useState('');
    const [manualLoading, setManualLoading] = useState(false);

    const handleManualVerify = async () => {
        if (!manualStudentId) return;
        setManualLoading(true);

        try {
            // Get location if possible, else send without (backend might require it depends on session)
            // For manual entry, maybe we skip strict location or try to get it
            let lat, lon;
            try {
                if ('geolocation' in navigator) {
                    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
                        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
                    });
                    lat = pos.coords.latitude;
                    lon = pos.coords.longitude;
                }
            } catch (e) {
                console.warn('Location failed for manual entry, proceeding without');
            }

            const payload = {
                student_id: manualStudentId,
                session_id: sessionId,
                lecturer_latitude: lat,
                lecturer_longitude: lon,
            };

            const response = await apiRequest<{ status: string; student: string; message: string }>(endpoints.scanStudent, {
                method: 'POST',
                body: JSON.stringify(payload),
            });

            if (navigator.vibrate) navigator.vibrate(200);

            toast.success(`${response.student}: ${response.message || 'Verified manually'}`);
            setManualStudentId('');
            setManualOpen(false);

        } catch (error: any) {
            toast.error(error.message || 'Manual verification failed');
        } finally {
            setManualLoading(false);
        }
    };

    if (sessionId) {
        return (
            <div className="flex flex-col h-screen max-h-screen overflow-hidden bg-background">
                {/* Header / Controls */}
                <div className="flex items-center justify-between p-2 border-b bg-card z-10">
                    <div className="font-semibold px-2">
                        Class: {courseCode} <span className="text-muted-foreground text-sm">#{sessionId}</span>
                    </div>
                    <div className="flex gap-2">
                        <Dialog open={manualOpen} onOpenChange={setManualOpen}>
                            <DialogTrigger asChild>
                                <Button variant="outline" size="sm">
                                    Manual Entry
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Manual Student Entry</DialogTitle>
                                    <DialogDescription>
                                        Enter the Student ID / Admission Number manually if scanning fails.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="py-4">
                                    <Input
                                        placeholder="Student ID / Reg No"
                                        value={manualStudentId}
                                        onChange={(e) => setManualStudentId(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleManualVerify()}
                                    />
                                </div>
                                <DialogFooter>
                                    <Button onClick={handleManualVerify} disabled={manualLoading}>
                                        {manualLoading ? 'Verifying...' : 'Verify Student'}
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>

                        <Button variant="outline" size="sm" onClick={() => setIsScannerOpen(true)}>
                            Open Scanner
                        </Button>
                        <Button variant="destructive" size="sm" onClick={endSession} disabled={loading}>
                            <Power className="w-4 h-4 mr-2" />
                            End Session
                        </Button>
                    </div>
                </div>

                {/* Top Half: Scanner */}
                <div className="flex-1 min-h-0 bg-black relative">
                    {isScannerOpen ? (
                        <LecturerScanner
                            sessionId={sessionId}
                            onClose={() => setIsScannerOpen(false)}
                            onScanSuccess={() => {
                                // Optional: Could trigger an immediate stats refresh here if we lifted state up,
                                // but the Dashboard polls anyway, so it should be fine.
                            }}
                        />
                    ) : (
                        <div className="flex flex-col items-center justify-center p-8 h-full space-y-4">
                            <p className="text-muted-foreground">Scanner is closed</p>
                            <Button onClick={() => setIsScannerOpen(true)}>
                                Re-open Scanner
                            </Button>
                        </div>
                    )}
                </div>

                {/* Bottom Half: Stats */}
                <div className="flex-1 min-h-0 border-t">
                    <StatsDashboard sessionId={sessionId} />
                </div>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-center min-h-[80vh] p-4">
            <Card className="w-full max-w-md">
                <CardHeader>
                    <CardTitle className="text-center">Start Attendance Session</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Input
                            placeholder="Course Code (e.g., CS101)"
                            value={courseCode}
                            onChange={(e) => setCourseCode(e.target.value)}
                            className="text-lg py-6"
                        />
                        <Button
                            onClick={startSession}
                            disabled={loading}
                            className="w-full text-lg py-6"
                        >
                            {loading ? 'Starting...' : 'Start Session'}
                        </Button>
                        <p className="text-xs text-center text-muted-foreground pt-2">
                            Location access is required to verify your presence in the classroom.
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
