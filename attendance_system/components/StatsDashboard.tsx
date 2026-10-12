'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiRequest, endpoints, getSocketUrl } from '@/lib/api';
import { toast } from 'sonner';
import { Download, Users, CheckCircle2, Clock, AlertCircle, FileText, Wifi } from 'lucide-react';

interface Student {
    student_id: number;
    username: string;
    first_name?: string;
    last_name?: string;
    timestamp?: string;
    verification_method?: string;
    has_signature?: boolean;
    total_duration?: number;
}

interface StatsData {
    session_id: number;
    course_code: string;
    course_name: string;
    is_active: boolean;
    counts: {
        enrolled: number;
        verified: number;
        pending: number;
        absent: number;
        attendance_rate: number;
    };
    scanned_pending: Student[];
    fully_verified: Student[];
    absent: Student[];
}

interface StatsDashboardProps {
    sessionId: number;
}

export default function StatsDashboard({ sessionId }: StatsDashboardProps) {
    const [stats, setStats] = useState<StatsData>({
        session_id: sessionId,
        course_code: '',
        course_name: '',
        is_active: true,
        counts: { enrolled: 0, verified: 0, pending: 0, absent: 0, attendance_rate: 0 },
        scanned_pending: [],
        fully_verified: [],
        absent: []
    });
    const [loading, setLoading] = useState(true);
    const [wsConnected, setWsConnected] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const socketRef = useRef<WebSocket | null>(null);

    const fetchStats = async () => {
        try {
            const data = await apiRequest<StatsData>(endpoints.getStats(sessionId));
            setStats(data);
        } catch (error) {
            console.error('Failed to fetch session stats:', error);
        } finally {
            setLoading(false);
        }
    };

    // 1. Initial fetch & WebSockets real-time subscription
    useEffect(() => {
        fetchStats();

        // Connect to WebSocket for instant real-time live feed updates
        try {
            const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : '';
            const wsUrl = getSocketUrl(`/ws/attendance/?session_id=${sessionId}&token=${token}`);
            const socket = new WebSocket(wsUrl);
            socketRef.current = socket;

            socket.onopen = () => {
                setWsConnected(true);
                // Also send subscription action
                socket.send(JSON.stringify({ action: 'join_dashboard', session_id: sessionId }));
            };

            socket.onmessage = (event) => {
                try {
                    const message = JSON.parse(event.data);
                    if (message.type === 'ATTENDANCE_UPDATE') {
                        // Immediately refresh session metrics
                        fetchStats();
                    }
                } catch (e) {
                    console.error('WS parse error:', e);
                }
            };

            socket.onclose = () => {
                setWsConnected(false);
            };

            socket.onerror = () => {
                setWsConnected(false);
            };
        } catch (err) {
            console.warn('WebSocket connection fallback to polling:', err);
        }

        // Periodic fallback poll every 8 seconds
        const interval = setInterval(fetchStats, 8000);

        return () => {
            clearInterval(interval);
            if (socketRef.current) {
                socketRef.current.close();
            }
        };
    }, [sessionId]);

    const handleExportPDF = async () => {
        try {
            setIsExporting(true);
            const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : '';
            const res = await fetch(`http://localhost:8000${endpoints.exportPDF(sessionId)}`, {
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {})
                }
            });

            if (!res.ok) {
                throw new Error('Failed to download PDF');
            }

            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Attendance_Report_${stats.course_code || 'Session'}_${sessionId}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            toast.success('Official Attendance PDF downloaded!');
        } catch (error: any) {
            toast.error(error.message || 'Error downloading PDF');
        } finally {
            setIsExporting(false);
        }
    };

    const allLiveItems = [
        ...stats.scanned_pending.map(s => ({ ...s, status: 'pending' as const })),
        ...stats.fully_verified.map(s => ({ ...s, status: 'verified' as const }))
    ];

    return (
        <div className="h-full flex flex-col space-y-4">
            {/* Header Metrics */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Card className="border bg-card shadow-sm">
                    <CardHeader className="p-3 pb-1">
                        <CardTitle className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                            <span>Enrolled</span>
                            <Users className="h-3.5 w-3.5 text-blue-500" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-3 pt-0">
                        <div className="text-xl font-bold">{stats.counts.enrolled}</div>
                        <div className="text-[10px] text-muted-foreground">Class roster</div>
                    </CardContent>
                </Card>

                <Card className="border bg-card shadow-sm">
                    <CardHeader className="p-3 pb-1">
                        <CardTitle className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                            <span>Verified</span>
                            <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-3 pt-0">
                        <div className="text-xl font-bold text-green-600 dark:text-green-400">
                            {stats.counts.verified}
                        </div>
                        <div className="text-[10px] text-green-600 font-medium">
                            {stats.counts.attendance_rate}% compliance
                        </div>
                    </CardContent>
                </Card>

                <Card className="border bg-card shadow-sm">
                    <CardHeader className="p-3 pb-1">
                        <CardTitle className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                            <span>Pending Bio</span>
                            <Clock className="h-3.5 w-3.5 text-yellow-500" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-3 pt-0">
                        <div className="text-xl font-bold text-yellow-600">
                            {stats.counts.pending}
                        </div>
                        <div className="text-[10px] text-muted-foreground">Awaiting face/finger</div>
                    </CardContent>
                </Card>

                <Card className="border bg-card shadow-sm">
                    <CardHeader className="p-3 pb-1">
                        <CardTitle className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                            <span>Absent</span>
                            <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-3 pt-0">
                        <div className="text-xl font-bold text-red-600">
                            {stats.counts.absent}
                        </div>
                        <div className="text-[10px] text-muted-foreground">No scan yet</div>
                    </CardContent>
                </Card>
            </div>

            {/* Action Bar */}
            <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                    <Badge variant={wsConnected ? 'default' : 'secondary'} className={`text-[10px] flex items-center gap-1 ${wsConnected ? 'bg-green-600 text-white' : ''}`}>
                        <Wifi className="h-2.5 w-2.5" />
                        {wsConnected ? 'Live Real-Time' : 'Polling Sync'}
                    </Badge>
                </div>

                <Button
                    size="sm"
                    variant="outline"
                    onClick={handleExportPDF}
                    disabled={isExporting}
                    className="h-8 text-xs flex items-center gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-slate-100"
                >
                    <Download className="h-3.5 w-3.5 text-primary" />
                    {isExporting ? 'Generating...' : 'Export Official PDF'}
                </Button>
            </div>

            {/* Tabbed Feed & Roster */}
            <Tabs defaultValue="live" className="flex-1 flex flex-col min-h-0">
                <TabsList className="grid grid-cols-2 h-8 text-xs">
                    <TabsTrigger value="live" className="text-xs">Live Feed ({allLiveItems.length})</TabsTrigger>
                    <TabsTrigger value="absent" className="text-xs">Absent Cohort ({stats.absent.length})</TabsTrigger>
                </TabsList>

                <TabsContent value="live" className="flex-1 mt-2 min-h-0">
                    <ScrollArea className="h-[280px] rounded-md border p-3">
                        <div className="space-y-2">
                            {allLiveItems.length === 0 ? (
                                <p className="text-xs text-muted-foreground text-center py-8">
                                    Waiting for students to present dynamic QR codes...
                                </p>
                            ) : (
                                allLiveItems.map((student, idx) => (
                                    <div key={`${student.student_id}-${idx}`} className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-900 border rounded-lg">
                                        <div className="flex flex-col">
                                            <span className="text-xs font-semibold">
                                                {student.first_name && student.last_name
                                                    ? `${student.first_name} ${student.last_name}`
                                                    : student.username}
                                            </span>
                                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                                <span>ID: {student.username}</span>
                                                {student.verification_method && (
                                                    <span>• Method: {student.verification_method}</span>
                                                )}
                                                {student.has_signature && (
                                                    <span className="text-green-600 font-medium">• Signed</span>
                                                )}
                                            </div>
                                        </div>
                                        <Badge
                                            className={student.status === 'verified'
                                                ? 'bg-green-600 text-white text-[10px] h-5'
                                                : 'bg-yellow-500 text-white text-[10px] h-5'}
                                        >
                                            {student.status === 'verified' ? 'Verified' : 'Pending Bio'}
                                        </Badge>
                                    </div>
                                ))
                            )}
                        </div>
                    </ScrollArea>
                </TabsContent>

                <TabsContent value="absent" className="flex-1 mt-2 min-h-0">
                    <ScrollArea className="h-[280px] rounded-md border p-3">
                        <div className="space-y-2">
                            {stats.absent.length === 0 ? (
                                <p className="text-xs text-green-600 text-center py-8 font-medium">
                                    Full attendance achieved! No absent students.
                                </p>
                            ) : (
                                stats.absent.map((student, idx) => (
                                    <div key={`${student.student_id}-${idx}`} className="flex items-center justify-between p-2.5 bg-red-50/50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 rounded-lg">
                                        <div className="flex flex-col">
                                            <span className="text-xs font-medium">
                                                {student.first_name && student.last_name
                                                    ? `${student.first_name} ${student.last_name}`
                                                    : student.username}
                                            </span>
                                            <span className="text-[10px] text-muted-foreground">ID: {student.username}</span>
                                        </div>
                                        <Badge variant="outline" className="text-red-600 border-red-300 text-[10px] h-5">
                                            Absent
                                        </Badge>
                                    </div>
                                ))
                            )}
                        </div>
                    </ScrollArea>
                </TabsContent>
            </Tabs>
        </div>
    );
}
