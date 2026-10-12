'use client';

import React, { useState } from 'react';
import LecturerSession from '@/components/LecturerSession';
import StudentAttendance from '@/components/StudentAttendance';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import ProtectedRoute from '@/components/ProtectedRoute';

export default function AttendancePage() {
    const [role, setRole] = useState<'lecturer' | 'student' | null>(null);

    return (
        <ProtectedRoute>
            <div className="container mx-auto py-10 px-4">
                <h1 className="text-3xl font-bold text-center mb-8">Biometric Attendance System</h1>

                {!role ? (
                    <Card className="max-w-md mx-auto">
                        <CardContent className="pt-6 space-y-4">
                            <h2 className="text-xl font-semibold text-center mb-4">Select Your Role</h2>
                            <div className="grid grid-cols-2 gap-4">
                                <Button
                                    onClick={() => setRole('lecturer')}
                                    className="h-24 text-lg bg-indigo-600 hover:bg-indigo-700"
                                >
                                    Lecturer
                                </Button>
                                <Button
                                    onClick={() => setRole('student')}
                                    className="h-24 text-lg bg-teal-600 hover:bg-teal-700"
                                >
                                    Student
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                ) : (
                    <div>
                        <div className="mb-4 text-center">
                            <Button variant="ghost" onClick={() => setRole(null)}>
                                ← Back to Role Selection
                            </Button>
                        </div>

                        {role === 'lecturer' ? <LecturerSession /> : <StudentAttendance />}
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
