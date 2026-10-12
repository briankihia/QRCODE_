'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { apiRequest, endpoints } from '@/lib/api';
import { AlertCircle, ArrowUpRight, ArrowDownRight, Minus, Eye, EyeOff, Search, CheckCircle } from 'lucide-react';

interface RiskStudent {
  student_id: number;
  username: string;
  masked_username: string;
  name: string;
  course: string;
  year: number | null;
  sessions_held: number;
  sessions_attended: number;
  missed_sessions: number;
  attendance_percentage: number;
  is_at_risk: boolean;
  trend: 'improving' | 'declining' | 'steady';
}

interface RiskData {
  statutory_threshold: number;
  total_students: number;
  at_risk_count: number;
  students: RiskStudent[];
}

export default function StudentsRisk() {
  const [data, setData] = useState<RiskData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterAtRiskOnly, setFilterAtRiskOnly] = useState(true);
  const [privacyMaskEnabled, setPrivacyMaskEnabled] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    apiRequest<RiskData>(endpoints.adminRisk)
      .then(res => setData(res))
      .catch(err => console.error('Failed to load risk registry:', err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm text-muted-foreground animate-pulse">Auditing academic compliance thresholds...</div>;
  }

  if (!data) {
    return <div className="p-8 text-center text-sm text-red-500">Failed to load academic risk registry.</div>;
  }

  const filteredStudents = data.students.filter(student => {
    const matchesRisk = filterAtRiskOnly ? student.is_at_risk : true;
    const matchesSearch =
      student.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.course.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesRisk && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner Alert */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-500/20 rounded-lg text-amber-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
              Statutory Attendance Minimum: {data.statutory_threshold}%
            </h3>
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {data.at_risk_count} of {data.total_students} students currently fall below the required attendance threshold.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPrivacyMaskEnabled(!privacyMaskEnabled)}
            className="text-xs flex items-center gap-1.5 h-8 border-amber-300"
          >
            {privacyMaskEnabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {privacyMaskEnabled ? 'Reveal IDs' : 'Mask IDs (Privacy)'}
          </Button>

          <Button
            size="sm"
            variant={filterAtRiskOnly ? 'default' : 'outline'}
            onClick={() => setFilterAtRiskOnly(!filterAtRiskOnly)}
            className={`text-xs h-8 ${filterAtRiskOnly ? 'bg-amber-600 hover:bg-amber-700 text-white' : ''}`}
          >
            {filterAtRiskOnly ? 'Showing At-Risk Only' : 'Show All Students'}
          </Button>
        </div>
      </div>

      {/* Main Table Card */}
      <Card className="border shadow-sm">
        <CardHeader className="p-4 pb-2 border-b">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold">Academic Compliance Ledger</CardTitle>
              <CardDescription className="text-xs">
                Audited student presence, missed lectures, and trajectory indicators
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Search name, ID or course..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-900/50">
                <TableRow>
                  <TableHead className="text-xs font-bold">Registration / ID</TableHead>
                  <TableHead className="text-xs font-bold">Student Name</TableHead>
                  <TableHead className="text-xs font-bold">Course / Year</TableHead>
                  <TableHead className="text-xs font-bold text-center">Sessions Held</TableHead>
                  <TableHead className="text-xs font-bold text-center">Attended</TableHead>
                  <TableHead className="text-xs font-bold text-center">Missed</TableHead>
                  <TableHead className="text-xs font-bold text-center">Attendance %</TableHead>
                  <TableHead className="text-xs font-bold text-center">Trend</TableHead>
                  <TableHead className="text-xs font-bold text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStudents.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-xs text-muted-foreground">
                      No students found matching current filter criteria.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredStudents.map(student => (
                    <TableRow key={student.student_id} className={student.is_at_risk ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}>
                      <TableCell className="text-xs font-mono font-medium">
                        {privacyMaskEnabled ? student.masked_username : student.username}
                      </TableCell>
                      <TableCell className="text-xs font-semibold">
                        {student.name}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {student.course} {student.year ? `(Yr ${student.year})` : ''}
                      </TableCell>
                      <TableCell className="text-xs text-center">{student.sessions_held}</TableCell>
                      <TableCell className="text-xs text-center font-medium text-emerald-600">
                        {student.sessions_attended}
                      </TableCell>
                      <TableCell className="text-xs text-center font-medium text-red-600">
                        {student.missed_sessions}
                      </TableCell>
                      <TableCell className="text-xs text-center">
                        <span className={`font-bold ${student.is_at_risk ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {student.attendance_percentage}%
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-center">
                        {student.trend === 'improving' && (
                          <span className="inline-flex items-center gap-0.5 text-emerald-600 font-bold" title="Improving">
                            <ArrowUpRight className="h-3.5 w-3.5" /> ↑
                          </span>
                        )}
                        {student.trend === 'declining' && (
                          <span className="inline-flex items-center gap-0.5 text-red-600 font-bold" title="Declining">
                            <ArrowDownRight className="h-3.5 w-3.5" /> ↓
                          </span>
                        )}
                        {student.trend === 'steady' && (
                          <span className="inline-flex items-center gap-0.5 text-slate-500 font-bold" title="Steady">
                            <Minus className="h-3.5 w-3.5" /> →
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-right">
                        {student.is_at_risk ? (
                          <Badge className="bg-red-600 hover:bg-red-700 text-white text-[10px]">
                            Disqualification Risk
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-emerald-600 border-emerald-300 text-[10px]">
                            Compliant
                          </Badge>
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
