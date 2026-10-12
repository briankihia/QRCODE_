'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, endpoints } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { BookOpen, UserCheck, Loader2 } from 'lucide-react';

interface CourseOption {
    id: number;
    name: string;
    years: number;
}

interface UnitOption {
    id: number;
    code: string;
    name: string;
    course_name: string;
    year: number;
}

export default function OnboardingOverlay() {
    const { user, fetchProfile } = useAuth();
    const [courses, setCourses] = useState<CourseOption[]>([]);
    const [units, setUnits] = useState<UnitOption[]>([]);
    const [loadingCourses, setLoadingCourses] = useState(false);
    const [loadingUnits, setLoadingUnits] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Student state
    const [selectedCourseId, setSelectedCourseId] = useState<string>('');
    const [selectedYear, setSelectedYear] = useState<string>('');

    // Lecturer state
    const [selectedUnitIds, setSelectedUnitIds] = useState<number[]>([]);

    // Lecturer onboarding filters
    const [filterYear, setFilterYear] = useState('');
    const [filterCourseId, setFilterCourseId] = useState('');

    useEffect(() => {
        if (!user || !user.is_first_login) return;

        if (user.role === 'student') {
            setLoadingCourses(true);
            apiRequest<CourseOption[]>(endpoints.coursesList)
                .then(data => setCourses(data))
                .catch(err => toast.error('Failed to load courses: ' + err.message))
                .finally(() => setLoadingCourses(false));
        } else if (user.role === 'lecturer') {
            setLoadingUnits(true);
            Promise.all([
                apiRequest<CourseOption[]>(endpoints.coursesList),
                apiRequest<UnitOption[]>(endpoints.unitsList)
            ])
                .then(([coursesData, unitsData]) => {
                    setCourses(coursesData);
                    setUnits(unitsData);
                })
                .catch(err => toast.error('Failed to load onboarding options: ' + err.message))
                .finally(() => setLoadingUnits(false));
        }
    }, [user]);

    if (!user || !user.is_first_login) return null;

    const selectedCourse = courses.find(c => c.id === parseInt(selectedCourseId));
    const yearOptions = selectedCourse
        ? Array.from({ length: selectedCourse.years }, (_, i) => i + 1)
        : [];

    const handleStudentSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedCourseId || !selectedYear) {
            toast.error('Please select both a course and a year of study');
            return;
        }

        setSubmitting(true);
        try {
            await apiRequest(endpoints.onboardingStudent, {
                method: 'POST',
                body: JSON.stringify({
                    course_id: parseInt(selectedCourseId),
                    year: parseInt(selectedYear),
                }),
            });
            toast.success('Course details saved!');
            await fetchProfile();
        } catch (error: any) {
            toast.error(error.message || 'Onboarding failed');
        } finally {
            setSubmitting(false);
        }
    };

    const handleLecturerSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedUnitIds.length === 0) {
            toast.error('Please select at least one unit you teach');
            return;
        }

        setSubmitting(true);
        try {
            await apiRequest(endpoints.onboardingLecturer, {
                method: 'POST',
                body: JSON.stringify({
                    unit_ids: selectedUnitIds,
                }),
            });
            toast.success('Teaching assignments registered!');
            await fetchProfile();
        } catch (error: any) {
            toast.error(error.message || 'Onboarding failed');
        } finally {
            setSubmitting(false);
        }
    };

    const toggleUnitSelection = (unitId: number) => {
        setSelectedUnitIds(prev =>
            prev.includes(unitId) ? prev.filter(id => id !== unitId) : [...prev, unitId]
        );
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <Card className="w-full max-w-lg shadow-2xl border border-gray-200">
                <CardHeader className="text-center">
                    <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
                        <BookOpen size={24} />
                    </div>
                    <CardTitle className="text-2xl font-bold">First Time Onboarding</CardTitle>
                    <CardDescription>
                        {user.role === 'student'
                            ? 'Please choose your course and current year of study to get assigned to your units.'
                            : 'Select the courses/units you teach in this university. You can select multiple units across different years.'}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {user.role === 'student' ? (
                        <form onSubmit={handleStudentSubmit} className="space-y-6">
                            <div className="space-y-2">
                                <Label htmlFor="course">Course of Study</Label>
                                {loadingCourses ? (
                                    <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                                        <Loader2 className="animate-spin h-4 w-4" /> Loading courses...
                                    </div>
                                ) : (
                                    <select
                                        id="course"
                                        value={selectedCourseId}
                                        onChange={(e) => {
                                            setSelectedCourseId(e.target.value);
                                            setSelectedYear(''); // reset year
                                        }}
                                        required
                                        className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                    >
                                        <option value="">-- Choose Course --</option>
                                        {courses.map(course => (
                                            <option key={course.id} value={course.id}>{course.name} ({course.years} Years)</option>
                                        ))}
                                    </select>
                                )}
                            </div>

                            {selectedCourseId && (
                                <div className="space-y-2">
                                    <Label htmlFor="year">Current Year of Study</Label>
                                    <select
                                        id="year"
                                        value={selectedYear}
                                        onChange={(e) => setSelectedYear(e.target.value)}
                                        required
                                        className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                    >
                                        <option value="">-- Choose Year of Study --</option>
                                        {yearOptions.map(y => (
                                            <option key={y} value={y}>Year {y}</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <Button
                                type="submit"
                                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 rounded-lg mt-4 transition-all"
                                disabled={submitting || !selectedCourseId || !selectedYear}
                            >
                                {submitting ? 'Setting up...' : 'Complete Account Setup'}
                            </Button>
                        </form>
                    ) : (
                        <form onSubmit={handleLecturerSubmit} className="space-y-6">
                            <div className="space-y-4">
                                <Label className="text-base font-semibold block">Select Your Registered Units</Label>
                                {loadingUnits ? (
                                    <div className="flex items-center gap-2 text-sm text-gray-500 py-4 justify-center">
                                        <Loader2 className="animate-spin h-5 w-5" /> Loading units list...
                                    </div>
                                ) : units.length === 0 ? (
                                    <p className="text-sm text-gray-500 text-center py-4">No units available. Please contact admin.</p>
                                ) : (
                                    <div className="space-y-4">
                                        {/* Step 1: Select Year */}
                                        <div className="space-y-1.5">
                                            <Label htmlFor="lecOnboardYear" className="text-xs text-gray-600">1. Select Study Year</Label>
                                            <select
                                                id="lecOnboardYear"
                                                value={filterYear}
                                                onChange={e => {
                                                    setFilterYear(e.target.value);
                                                    setFilterCourseId(''); // Reset course filter
                                                }}
                                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                            >
                                                <option value="">-- Select Year --</option>
                                                <option value="1">Year 1</option>
                                                <option value="2">Year 2</option>
                                                <option value="3">Year 3</option>
                                                <option value="4">Year 4</option>
                                                <option value="5">Year 5</option>
                                            </select>
                                        </div>

                                        {/* Step 2: Select Course */}
                                        {filterYear && (
                                            <div className="space-y-1.5">
                                                <Label htmlFor="lecOnboardCourse" className="text-xs text-gray-600">2. Select Course</Label>
                                                <select
                                                    id="lecOnboardCourse"
                                                    value={filterCourseId}
                                                    onChange={e => setFilterCourseId(e.target.value)}
                                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                                >
                                                    <option value="">-- Select Course --</option>
                                                    {courses
                                                        .filter(c => c.years >= parseInt(filterYear))
                                                        .map(c => (
                                                            <option key={c.id} value={c.id}>{c.name}</option>
                                                        ))}
                                                </select>
                                            </div>
                                        )}

                                        {/* Step 3: Select Units */}
                                        {filterYear && filterCourseId && (
                                            <div className="space-y-2">
                                                <Label className="text-xs text-gray-600 block">3. Select Units to Assign</Label>
                                                <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-2 space-y-1.5 bg-gray-50">
                                                    {units.filter(u => u.year === parseInt(filterYear) && u.course_name === courses.find(c => c.id === parseInt(filterCourseId))?.name).length === 0 ? (
                                                        <p className="text-xs text-gray-400 text-center py-4">No units registered for this course & year.</p>
                                                    ) : units
                                                        .filter(u => u.year === parseInt(filterYear) && u.course_name === courses.find(c => c.id === parseInt(filterCourseId))?.name)
                                                        .map(unit => {
                                                            const isSelected = selectedUnitIds.includes(unit.id);
                                                            return (
                                                                <div
                                                                    key={unit.id}
                                                                    onClick={() => toggleUnitSelection(unit.id)}
                                                                    className={`p-2 rounded border text-xs cursor-pointer flex items-center justify-between transition-all ${isSelected
                                                                            ? 'bg-blue-50 border-blue-400 text-blue-900 font-semibold'
                                                                            : 'bg-white border-gray-100 hover:bg-gray-50 text-gray-600'
                                                                        }`}
                                                                >
                                                                    <div className="text-left">
                                                                        <p className="font-bold text-[11px]">{unit.code}</p>
                                                                        <p className="text-[10px] text-gray-500">{unit.name}</p>
                                                                    </div>
                                                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${isSelected ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-400'
                                                                        }`}>
                                                                        {isSelected ? 'Assigned ✓' : 'Assign'}
                                                                    </span>
                                                                </div>
                                                            );
                                                        })}
                                                </div>
                                            </div>
                                        )}

                                        {/* Selected Units Summary */}
                                        {selectedUnitIds.length > 0 && (
                                            <div className="pt-2 border-t border-gray-100">
                                                <p className="text-[11px] font-semibold text-gray-500">Currently Selected ({selectedUnitIds.length}):</p>
                                                <div className="flex flex-wrap gap-1 mt-1 max-h-24 overflow-y-auto p-1 bg-zinc-50 border rounded border-zinc-100">
                                                    {units
                                                        .filter(u => selectedUnitIds.includes(u.id))
                                                        .map(u => (
                                                            <span
                                                                key={u.id}
                                                                onClick={() => setSelectedUnitIds(prev => prev.filter(id => id !== u.id))}
                                                                className="bg-zinc-200 text-zinc-800 text-[9px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 cursor-pointer hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-all"
                                                                title="Click to remove"
                                                            >
                                                                {u.code} <span className="text-[8px] text-gray-400">×</span>
                                                            </span>
                                                        ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <Button
                                type="submit"
                                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 rounded-lg mt-4 transition-all"
                                disabled={submitting || selectedUnitIds.length === 0}
                            >
                                {submitting ? 'Registering...' : 'Save & Continue to Dashboard'}
                            </Button>
                        </form>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
