'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { apiRequest, endpoints } from '@/lib/api';
import { toast } from 'sonner';
import { ShieldAlert, Smartphone, UserX, XCircle, RotateCcw, AlertTriangle } from 'lucide-react';

interface SecurityMetric {
  device_binding_mismatches: number;
  unverified_abandonments: number;
  biometric_failures: number;
  invalid_token_attempts: number;
  total_security_events: number;
}

interface Incident {
  id: number;
  incident_type: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  description: string;
  timestamp: string;
  user?: {
    id: number;
    username: string;
    name?: string;
  };
  session?: {
    id: number;
    course_code: string;
  };
}

interface SecurityData {
  metrics: SecurityMetric;
  incidents: Incident[];
}

export default function SecurityAudit() {
  const [data, setData] = useState<SecurityData | null>(null);
  const [loading, setLoading] = useState(true);
  const [resettingId, setResettingId] = useState<number | null>(null);

  const fetchSecurity = () => {
    setLoading(true);
    apiRequest<SecurityData>(endpoints.adminSecurity)
      .then(res => setData(res))
      .catch(err => console.error('Failed to load security audit data:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchSecurity();
  }, []);

  const handleResetDevice = async (studentId: number, username: string) => {
    try {
      setResettingId(studentId);
      await apiRequest(endpoints.adminResetDevice, {
        method: 'POST',
        body: JSON.stringify({ student_id: studentId })
      });
      toast.success(`Hardware binding reset for student ${username}.`);
      fetchSecurity();
    } catch (err: any) {
      toast.error(err.message || 'Failed to reset device binding');
    } finally {
      setResettingId(null);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-muted-foreground animate-pulse">Querying verification integrity ledger...</div>;
  }

  if (!data) {
    return <div className="p-8 text-center text-sm text-red-500">Failed to load security audit data.</div>;
  }

  return (
    <div className="space-y-6">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center justify-between">
              <span>Device Mismatches</span>
              <Smartphone className="h-4 w-4 text-red-600" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-black text-red-600">
              {data.metrics.device_binding_mismatches}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Hardware ID collisions blocked</p>
          </CardContent>
        </Card>

        <Card className="border shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center justify-between">
              <span>Unverified Scans</span>
              <UserX className="h-4 w-4 text-amber-600" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-black text-amber-600">
              {data.metrics.unverified_abandonments}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Scanned but biometrics abandoned</p>
          </CardContent>
        </Card>

        <Card className="border shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center justify-between">
              <span>Biometric Failures</span>
              <AlertTriangle className="h-4 w-4 text-orange-600" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-black text-orange-600">
              {data.metrics.biometric_failures}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Face distance or passkey mismatches</p>
          </CardContent>
        </Card>

        <Card className="border shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center justify-between">
              <span>Invalid Tokens</span>
              <XCircle className="h-4 w-4 text-slate-600" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-black text-slate-700 dark:text-slate-300">
              {data.metrics.invalid_token_attempts}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Expired or corrupted QR attempts</p>
          </CardContent>
        </Card>
      </div>

      {/* Incidents Audit Log */}
      <Card className="border shadow-sm">
        <CardHeader className="p-4 pb-2 border-b">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-primary" />
                Real-Time Incident Audit Log
              </CardTitle>
              <CardDescription className="text-xs">
                Tamper-evident feed of authentication collisions and verification anomalies
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={fetchSecurity} className="text-xs h-8">
              Refresh Feed
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-900/50">
                <TableRow>
                  <TableHead className="text-xs font-bold">Timestamp</TableHead>
                  <TableHead className="text-xs font-bold">Severity</TableHead>
                  <TableHead className="text-xs font-bold">Event Type</TableHead>
                  <TableHead className="text-xs font-bold">Target User</TableHead>
                  <TableHead className="text-xs font-bold">Session</TableHead>
                  <TableHead className="text-xs font-bold">Description</TableHead>
                  <TableHead className="text-xs font-bold text-right">Remediation</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.incidents.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                      No security incidents logged. Platform integrity is nominal.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.incidents.map(inc => (
                    <TableRow key={inc.id}>
                      <TableCell className="text-xs font-mono text-muted-foreground">
                        {new Date(inc.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge
                          className={`text-[10px] ${
                            inc.severity === 'HIGH'
                              ? 'bg-red-600 text-white'
                              : inc.severity === 'MEDIUM'
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-500 text-white'
                          }`}
                        >
                          {inc.severity}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-semibold">
                        {inc.incident_type.replace('_', ' ')}
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        {inc.user ? inc.user.username : <span className="text-muted-foreground italic">Anonymous</span>}
                      </TableCell>
                      <TableCell className="text-xs">
                        {inc.session ? inc.session.course_code : 'N/A'}
                      </TableCell>
                      <TableCell className="text-xs max-w-xs truncate text-muted-foreground">
                        {inc.description}
                      </TableCell>
                      <TableCell className="text-xs text-right">
                        {inc.user && (inc.incident_type === 'DEVICE_MISMATCH' || inc.incident_type === 'BIOMETRIC_FAILED') && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={resettingId === inc.user.id}
                            onClick={() => inc.user && handleResetDevice(inc.user.id, inc.user.username)}
                            className="text-[11px] h-7 flex items-center gap-1 border-slate-300"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Reset Binding
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
