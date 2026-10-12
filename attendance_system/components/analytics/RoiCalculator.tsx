'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { apiRequest, endpoints } from '@/lib/api';
import { Calculator, DollarSign, Clock, Calendar, CheckCircle2 } from 'lucide-react';

interface RoiData {
  parameters: {
    hourly_faculty_wage: number;
    roll_call_minutes_per_class: number;
    weeks_per_semester: number;
    enrolled_students: number;
    weekly_lectures: number;
    total_sessions_held: number;
  };
  results: {
    teaching_hours_recovered: number;
    equivalent_faculty_days_saved: number;
    cost_recovery_amount: number;
    currency: string;
  };
}

export default function RoiCalculator() {
  const [wage, setWage] = useState(35);
  const [minutes, setMinutes] = useState(10);
  const [data, setData] = useState<RoiData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchRoi = (w: number, m: number) => {
    apiRequest<RoiData>(endpoints.adminROI(w, m))
      .then(res => setData(res))
      .catch(err => console.error('Failed to load ROI metrics:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchRoi(wage, minutes);
  }, [wage, minutes]);

  if (loading && !data) {
    return <div className="p-8 text-center text-sm text-muted-foreground animate-pulse">Computing institutional cost recovery metrics...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sliders & Configuration (1/3) */}
        <Card className="border shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Calculator className="h-4 w-4 text-primary" />
              ROI Parameters
            </CardTitle>
            <CardDescription className="text-xs">
              Tune institutional assumptions to calculate teaching hours recovered
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-semibold">
                <Label htmlFor="wage">Average Faculty Hourly Wage ($/hr)</Label>
                <span className="text-primary font-bold">${wage}/hr</span>
              </div>
              <Input
                id="wage"
                type="number"
                min={10}
                max={200}
                value={wage}
                onChange={e => setWage(Number(e.target.value) || 35)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-semibold">
                <Label htmlFor="minutes">Manual Roll-Call Time Per Lecture</Label>
                <span className="text-primary font-bold">{minutes} mins</span>
              </div>
              <Slider
                id="minutes"
                min={5}
                max={25}
                step={1}
                value={[minutes]}
                onValueChange={vals => setMinutes(vals[0])}
                className="py-2"
              />
              <p className="text-[11px] text-muted-foreground">
                Typical manual roll calls consume between 8 to 15 minutes of instructional time.
              </p>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border text-xs space-y-1">
              <div className="font-semibold text-slate-700 dark:text-slate-300">Audited Baseline:</div>
              <div className="text-muted-foreground">
                • Active Campus Cohort: {data?.parameters.enrolled_students || 0} students
              </div>
              <div className="text-muted-foreground">
                • Estimated Weekly Lectures: {data?.parameters.weekly_lectures || 10} sessions
              </div>
              <div className="text-muted-foreground">
                • Semester Length: {data?.parameters.weeks_per_semester || 15} academic weeks
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Results Overview (2/3) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border shadow-sm bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 uppercase flex items-center justify-between">
                  <span>Instructional Hours Saved</span>
                  <Clock className="h-4 w-4 text-emerald-600" />
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400">
                  {data?.results.teaching_hours_recovered || 0} hrs
                </div>
                <p className="text-xs text-emerald-700/80 mt-1">Returned directly to curriculum</p>
              </CardContent>
            </Card>

            <Card className="border shadow-sm bg-blue-50/40 dark:bg-blue-950/20 border-blue-200">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-xs font-semibold text-blue-800 dark:text-blue-300 uppercase flex items-center justify-between">
                  <span>Equivalent Faculty Days</span>
                  <Calendar className="h-4 w-4 text-blue-600" />
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="text-3xl font-black text-blue-600 dark:text-blue-400">
                  {data?.results.equivalent_faculty_days_saved || 0} days
                </div>
                <p className="text-xs text-blue-700/80 mt-1">Based on standard 8-hour days</p>
              </CardContent>
            </Card>

            <Card className="border shadow-sm bg-purple-50/40 dark:bg-purple-950/20 border-purple-200">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-xs font-semibold text-purple-800 dark:text-purple-300 uppercase flex items-center justify-between">
                  <span>Financial Cost Recovery</span>
                  <DollarSign className="h-4 w-4 text-purple-600" />
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="text-3xl font-black text-purple-600 dark:text-purple-400">
                  ${(data?.results.cost_recovery_amount || 0).toLocaleString()}
                </div>
                <p className="text-xs text-purple-700/80 mt-1">Direct faculty staff time saved</p>
              </CardContent>
            </Card>
          </div>

          <Card className="border shadow-sm">
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Academic Value Breakdown
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-2 space-y-3 text-xs leading-relaxed text-muted-foreground">
              <p>
                In high-enrollment lecture halls, paper sign-in sheets and manual roll-calls introduce substantial administrative latency, buddy-signing, and syllabus compression.
              </p>
              <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border font-mono text-[11px] text-slate-800 dark:text-slate-200">
                Formula: (Weekly Lectures × Roll-Call Minutes × 15 Weeks) ÷ 60 = Total Teaching Hours Recovered
              </div>
              <p>
                By shifting to dynamic 60-second encrypted QR codes with on-device biometrics, lecture check-ins conclude in seconds at the hall entrance, safeguarding statutory teaching hours.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
