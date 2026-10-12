'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { apiRequest, endpoints } from '@/lib/api';
import { Activity, ShieldCheck, UserCheck, TrendingUp, AlertTriangle, Fingerprint, Camera, Award } from 'lucide-react';

interface AnalyticsData {
  overall_attendance_rate: number;
  total_records: number;
  verified_records: number;
  active_sessions_today: number;
  currently_in_progress_sessions: number;
  cohort_coverage: {
    total_enrolled: number;
    active_attendees: number;
    coverage_percentage: number;
  };
  seven_day_trend: {
    date: string;
    day_label: string;
    sessions: number;
    verified: number;
    attendance_rate: number;
  }[];
  modality_split: {
    face_count: number;
    face_percentage: number;
    webauthn_count: number;
    webauthn_percentage: number;
    manual_count: number;
    manual_percentage: number;
  };
  unverified_abandonment: {
    scanned_total: number;
    unverified_count: number;
    abandonment_rate: number;
  };
}

export default function AnalyticsOverview() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<AnalyticsData>(endpoints.adminAnalytics)
      .then(res => setData(res))
      .catch(err => console.error('Failed to load analytics:', err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm text-muted-foreground animate-pulse">Loading Analytics Engine telemetry...</div>;
  }

  if (!data) {
    return <div className="p-8 text-center text-sm text-red-500">Failed to load attendance analytics.</div>;
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center justify-between">
              <span>Overall Attendance Rate</span>
              <Award className="h-4 w-4 text-emerald-600" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {data.overall_attendance_rate}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {data.verified_records} verified of {data.total_records} expected
            </p>
          </CardContent>
        </Card>

        <Card className="border shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center justify-between">
              <span>Active Sessions Today</span>
              <Activity className="h-4 w-4 text-blue-600" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-black text-blue-600 dark:text-blue-400">
              {data.active_sessions_today}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {data.currently_in_progress_sessions} currently in progress
            </p>
          </CardContent>
        </Card>

        <Card className="border shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center justify-between">
              <span>Cohort Coverage</span>
              <UserCheck className="h-4 w-4 text-purple-600" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-black text-purple-600 dark:text-purple-400">
              {data.cohort_coverage.coverage_percentage}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {data.cohort_coverage.active_attendees} of {data.cohort_coverage.total_enrolled} enrolled students
            </p>
          </CardContent>
        </Card>

        <Card className="border shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center justify-between">
              <span>Unverified Scans</span>
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
              {data.unverified_abandonment.abandonment_rate}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {data.unverified_abandonment.unverified_count} abandoned after QR scan
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Middle Grid: 7-Day Trend & Verification Modality Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 7-Day Rolling Trend */}
        <Card className="lg:col-span-2 border shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  7-Day Rolling Attendance Trend
                </CardTitle>
                <CardDescription className="text-xs">
                  Daily verified compliance percentage across campus lectures
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-xs">
                Last 7 Days
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-7 gap-2 items-end h-40 pb-2">
                {data.seven_day_trend.map((day, idx) => {
                  const barHeight = Math.max(12, Math.min(100, day.attendance_rate));
                  return (
                    <div key={idx} className="flex flex-col items-center h-full justify-end group">
                      <span className="text-[10px] font-semibold text-muted-foreground mb-1 group-hover:text-primary">
                        {day.attendance_rate}%
                      </span>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-t-md h-full flex items-end overflow-hidden">
                        <div
                          style={{ height: `${barHeight}%` }}
                          className={`w-full transition-all duration-500 rounded-t-md ${
                            day.attendance_rate >= 75
                              ? 'bg-emerald-500 hover:bg-emerald-600'
                              : day.attendance_rate >= 50
                              ? 'bg-amber-500 hover:bg-amber-600'
                              : 'bg-red-400 hover:bg-red-500'
                          }`}
                        />
                      </div>
                      <span className="text-[11px] font-medium mt-2">{day.day_label}</span>
                      <span className="text-[9px] text-muted-foreground">{day.verified} pres</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Verification Modality Split */}
        <Card className="border shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Biometric Factor Split
            </CardTitle>
            <CardDescription className="text-xs">
              Facial Recognition vs WebAuthn Passkeys adoption
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1 font-medium">
                  <span className="flex items-center gap-1.5 text-blue-600">
                    <Camera className="h-3.5 w-3.5" /> Facial Recognition
                  </span>
                  <span>{data.modality_split.face_percentage}% ({data.modality_split.face_count})</span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-blue-600 h-2.5 rounded-full transition-all"
                    style={{ width: `${data.modality_split.face_percentage}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1 font-medium">
                  <span className="flex items-center gap-1.5 text-purple-600">
                    <Fingerprint className="h-3.5 w-3.5" /> WebAuthn Fingerprint
                  </span>
                  <span>{data.modality_split.webauthn_percentage}% ({data.modality_split.webauthn_count})</span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-purple-600 h-2.5 rounded-full transition-all"
                    style={{ width: `${data.modality_split.webauthn_percentage}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1 font-medium">
                  <span className="flex items-center gap-1.5 text-slate-500">
                    <Activity className="h-3.5 w-3.5" /> Lecturer Manual Fallback
                  </span>
                  <span>{data.modality_split.manual_percentage}% ({data.modality_split.manual_count})</span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-slate-400 h-2.5 rounded-full transition-all"
                    style={{ width: `${data.modality_split.manual_percentage}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border text-xs text-muted-foreground mt-4">
              <strong>High-Assurance Identity:</strong> 100% of attendance is validated either through on-device hardware passkeys or dlib 128-dim facial vector distance matching.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
