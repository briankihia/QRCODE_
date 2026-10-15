'use client';

import React, { useState, useEffect } from 'react';
import { apiRequest, endpoints } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { GraduationCap, BookOpen, Users, UserCog, LogOut, Plus, RefreshCw, Calendar, FileText, Pencil, Menu, Activity, BarChart3, AlertOctagon, Shield, Calculator, MessageSquare, Download } from 'lucide-react';
import { downloadAttendancePDF } from '@/lib/downloadPdf';
import AnalyticsOverview from './analytics/AnalyticsOverview';
import StudentsRisk from './analytics/StudentsRisk';
import SecurityAudit from './analytics/SecurityAudit';
import RoiCalculator from './analytics/RoiCalculator';
import AskTheData from './analytics/AskTheData';

interface Course {
    id: number;
    name: string;
    years: number;
    units: {
        id: number;
        code: string;
        name: string;
        year: number;
    }[];
}

interface Unit {
    id: number;
    code: string;
    name: string;
    course_id: number;
    course_name: string;
    year: number;
}

interface Student {
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    course: string | null;
    year: number | null;
}

interface Lecturer {
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    units: {
        code: string;
        name: string;
    }[];
}

export type AdminSection = 'courses' | 'units' | 'students' | 'lecturers' | 'sessions' | 'analytics' | 'risk' | 'security' | 'roi' | 'ask';

export default function AdminView() {
    const { logout, user } = useAuth();
    const [activeSection, setActiveSection] = useState<AdminSection>('courses');


    // Lists
    const [courses, setCourses] = useState<Course[]>([]);
    const [units, setUnits] = useState<Unit[]>([]);
    const [students, setStudents] = useState<Student[]>([]);
    const [lecturers, setLecturers] = useState<Lecturer[]>([]);
    const [sessions, setSessions] = useState<any[]>([]);

    // Loading states
    const [loading, setLoading] = useState(false);

    // Editing Item State
    const [editingItem, setEditingItem] = useState<any | null>(null);

    // Form inputs: Course
    const [newCourseName, setNewCourseName] = useState('');
    const [newCourseYears, setNewCourseYears] = useState('4');

    // Form inputs: Unit
    const [newUnitCode, setNewUnitCode] = useState('');
    const [newUnitName, setNewUnitName] = useState('');
    const [newUnitCourseId, setNewUnitCourseId] = useState('');
    const [newUnitYear, setNewUnitYear] = useState('1');

    // Form inputs: Users (Student / Lecturer)
    const [newUserUsername, setNewUserUsername] = useState('');
    const [newUserPassword, setNewUserPassword] = useState('');
    const [newUserEmail, setNewUserEmail] = useState('');
    const [newUserFirstName, setNewUserFirstName] = useState('');
    const [newUserLastName, setNewUserLastName] = useState('');

    // Specific edit states
    const [editStudentCourseId, setEditStudentCourseId] = useState('');
    const [editStudentYear, setEditStudentYear] = useState('');
    const [editLecturerUnitIds, setEditLecturerUnitIds] = useState<number[]>([]);

    // Lecturer edit filters
    const [filterYear, setFilterYear] = useState('');
    const [filterCourseId, setFilterCourseId] = useState('');

    // Mobile form collapsing state
    const [isFormExpanded, setIsFormExpanded] = useState(false);

    // Mobile sidebar collapsing drawer state
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    const fetchData = async () => {
        setLoading(true);
        try {
            if (activeSection === 'courses') {
                const data = await apiRequest<Course[]>(endpoints.adminCourses);
                setCourses(data);
            } else if (activeSection === 'units') {
                const [unitsData, coursesData] = await Promise.all([
                    apiRequest<Unit[]>(endpoints.adminUnits),
                    apiRequest<Course[]>(endpoints.adminCourses)
                ]);
                setUnits(unitsData);
                setCourses(coursesData);
            } else if (activeSection === 'students') {
                const [studentsData, coursesData] = await Promise.all([
                    apiRequest<Student[]>(endpoints.adminStudents),
                    apiRequest<Course[]>(endpoints.adminCourses)
                ]);
                setStudents(studentsData);
                setCourses(coursesData);
            } else if (activeSection === 'lecturers') {
                const [lecturersData, unitsData] = await Promise.all([
                    apiRequest<Lecturer[]>(endpoints.adminLecturers),
                    apiRequest<Unit[]>(endpoints.adminUnits)
                ]);
                setLecturers(lecturersData);
                setUnits(unitsData);
            } else if (activeSection === 'sessions') {
                const sessionsData = await apiRequest<any[]>(endpoints.adminSessions);
                setSessions(sessionsData);
            }
        } catch (error: any) {
            toast.error('Failed to load data: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const cancelEditing = () => {
        setEditingItem(null);
        // Clear all form inputs
        setNewCourseName('');
        setNewCourseYears('4');
        setNewUnitCode('');
        setNewUnitName('');
        setNewUnitCourseId('');
        setNewUnitYear('1');
        setNewUserUsername('');
        setNewUserPassword('');
        setNewUserEmail('');
        setNewUserFirstName('');
        setNewUserLastName('');
        setEditStudentCourseId('');
        setEditStudentYear('');
        setEditLecturerUnitIds([]);
        setFilterYear('');
        setFilterCourseId('');
        setIsFormExpanded(false);
    };

    useEffect(() => {
        cancelEditing();
        fetchData();
    }, [activeSection]);

    // Populate fields when clicking edit
    const startEditing = (item: any) => {
        setEditingItem(item);
        if (activeSection === 'courses') {
            setNewCourseName(item.name);
            setNewCourseYears(item.years.toString());
        } else if (activeSection === 'units') {
            setNewUnitCode(item.code);
            setNewUnitName(item.name);
            setNewUnitCourseId(item.course_id.toString());
            setNewUnitYear(item.year.toString());
        } else if (activeSection === 'students') {
            setNewUserUsername(item.username);
            setNewUserPassword('');
            setNewUserEmail(item.email || '');
            setNewUserFirstName(item.first_name || '');
            setNewUserLastName(item.last_name || '');

            const currentCourse = courses.find(c => c.name === item.course);
            setEditStudentCourseId(currentCourse ? currentCourse.id.toString() : '');
            setEditStudentYear(item.year ? item.year.toString() : '');
        } else if (activeSection === 'lecturers') {
            setNewUserUsername(item.username);
            setNewUserPassword('');
            setNewUserEmail(item.email || '');
            setNewUserFirstName(item.first_name || '');
            setNewUserLastName(item.last_name || '');

            const lecturerUnitCodes = item.units.map((u: any) => u.code);
            const matchingUnitIds = units
                .filter(u => lecturerUnitCodes.includes(u.code))
                .map(u => u.id);
            setEditLecturerUnitIds(matchingUnitIds);
        }
        setIsFormExpanded(true); // Auto expand on edit for immediate mobile visibility
    };

    // Handlers
    const handleCreateCourse = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCourseName) return;

        try {
            if (editingItem) {
                await apiRequest(endpoints.adminCourses, {
                    method: 'PUT',
                    body: JSON.stringify({
                        id: editingItem.id,
                        name: newCourseName,
                        years: parseInt(newCourseYears)
                    })
                });
                toast.success('Course updated successfully!');
            } else {
                await apiRequest(endpoints.adminCourses, {
                    method: 'POST',
                    body: JSON.stringify({
                        name: newCourseName,
                        years: parseInt(newCourseYears)
                    })
                });
                toast.success('Course created successfully!');
            }
            cancelEditing();
            fetchData();
        } catch (error: any) {
            toast.error(error.message || 'Failed to process course');
        }
    };

    const handleCreateUnit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newUnitCode || !newUnitName || !newUnitCourseId || !newUnitYear) {
            toast.error('Please fill in all fields');
            return;
        }

        try {
            if (editingItem) {
                await apiRequest(endpoints.adminUnits, {
                    method: 'PUT',
                    body: JSON.stringify({
                        id: editingItem.id,
                        code: newUnitCode,
                        name: newUnitName,
                        course_id: parseInt(newUnitCourseId),
                        year: parseInt(newUnitYear)
                    })
                });
                toast.success('Unit updated successfully!');
            } else {
                await apiRequest(endpoints.adminUnits, {
                    method: 'POST',
                    body: JSON.stringify({
                        code: newUnitCode,
                        name: newUnitName,
                        course_id: parseInt(newUnitCourseId),
                        year: parseInt(newUnitYear)
                    })
                });
                toast.success('Unit created successfully!');
            }
            cancelEditing();
            fetchData();
        } catch (error: any) {
            toast.error(error.message || 'Failed to process unit');
        }
    };

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newUserUsername) {
            toast.error('Username is required');
            return;
        }
        if (!editingItem && !newUserPassword) {
            toast.error('Password is required for new accounts');
            return;
        }

        const endpoint = activeSection === 'students' ? endpoints.adminStudents : endpoints.adminLecturers;
        const userLabel = activeSection === 'students' ? 'Student' : 'Lecturer';

        try {
            if (editingItem) {
                const body: any = {
                    id: editingItem.id,
                    username: newUserUsername,
                    email: newUserEmail,
                    first_name: newUserFirstName,
                    last_name: newUserLastName
                };
                if (newUserPassword) body.password = newUserPassword;

                if (activeSection === 'students') {
                    body.course_id = editStudentCourseId ? parseInt(editStudentCourseId) : '';
                    body.year = editStudentYear ? parseInt(editStudentYear) : '';
                } else {
                    body.unit_ids = editLecturerUnitIds;
                }

                await apiRequest(endpoint, {
                    method: 'PUT',
                    body: JSON.stringify(body)
                });
                toast.success(`${userLabel} details updated successfully!`);
            } else {
                await apiRequest(endpoint, {
                    method: 'POST',
                    body: JSON.stringify({
                        username: newUserUsername,
                        password: newUserPassword,
                        email: newUserEmail,
                        first_name: newUserFirstName,
                        last_name: newUserLastName
                    })
                });
                toast.success(`${userLabel} login credential created!`);
            }
            cancelEditing();
            fetchData();
        } catch (error: any) {
            toast.error(error.message || `Failed to process ${userLabel.toLowerCase()}`);
        }
    };

    return (
        <div className="min-h-screen bg-background flex flex-col">
            {/* Nav Header */}
            <header className="bg-white border-b border-gray-200 sticky top-0 z-40 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsSidebarOpen(true)}
                        className="md:hidden p-1.5 text-gray-600 hover:text-gray-900 border border-gray-200 rounded-md"
                        title="Open Navigation Menu"
                    >
                        <Menu size={20} />
                    </Button>
                    <div className="hidden sm:block p-2 bg-[#0F172A] text-[#D4AF37] rounded-lg">
                        <GraduationCap size={24} />
                    </div>
                    <div>
                        <h1 className="font-bold text-base sm:text-lg text-gray-900">Attendance Portal</h1>
                        <p className="text-[10px] sm:text-xs text-gray-500 font-semibold tracking-wider uppercase">System Administrator</p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="hidden md:block text-right">
                        <p className="text-sm font-semibold text-gray-700">{user?.first_name} {user?.last_name}</p>
                        <p className="text-xs text-gray-400">{user?.email}</p>
                    </div>
                    <Button
                        variant="outline"
                        onClick={logout}
                        className="flex items-center gap-2 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                    >
                        <LogOut size={16} /> Sign Out
                    </Button>
                </div>
            </header>

            <div className="flex-1 flex flex-col md:flex-row">
                {/* Sidebar Navigation */}
                {/* Backdrop Overlay for Mobile Drawer */}
                {isSidebarOpen && (
                    <div
                        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden"
                        onClick={() => setIsSidebarOpen(false)}
                    />
                )}

                <aside
                    className={`fixed top-0 left-0 bottom-0 z-50 w-64 bg-[#0F172A] border-r border-zinc-800/80 p-6 space-y-3 shrink-0 transition-transform duration-300 md:static md:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
                        }`}
                >
                    {/* Mobile Close Button & Header */}
                    <div className="flex items-center justify-between md:hidden pb-4 mb-4 border-b border-zinc-800">
                        <span className="font-bold text-sm text-white flex items-center gap-2">
                            <GraduationCap size={18} className="text-[#D4AF37]" /> Nav Directory
                        </span>
                        <button
                            onClick={() => setIsSidebarOpen(false)}
                            className="text-zinc-400 hover:text-white text-xl font-bold p-1"
                        >
                            ×
                        </button>
                    </div>

                    <button
                        onClick={() => {
                            setActiveSection('courses');
                            setIsSidebarOpen(false); // Close drawer on select
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'courses'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <GraduationCap size={18} /> Courses Management
                    </button>
                    <button
                        onClick={() => {
                            setActiveSection('units');
                            setIsSidebarOpen(false); // Close drawer on select
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'units'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <BookOpen size={18} /> Units Directory
                    </button>
                    <button
                        onClick={() => {
                            setActiveSection('students');
                            setIsSidebarOpen(false); // Close drawer on select
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'students'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <Users size={18} /> Student Registers
                    </button>
                    <button
                        onClick={() => {
                            setActiveSection('lecturers');
                            setIsSidebarOpen(false); // Close drawer on select
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'lecturers'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <UserCog size={18} /> Lecturer Register
                    </button>
                    <button
                        onClick={() => {
                            setActiveSection('sessions');
                            setIsSidebarOpen(false); // Close drawer on select
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'sessions'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <Activity size={18} /> Sessions Activity Log
                    </button>

                    {/* Analytics & Compliance Engine Navigation */}
                    <div className="pt-3 pb-1 border-t border-zinc-800/80 text-[10px] font-bold text-zinc-500 uppercase tracking-wider px-2">
                        Analytics Engine
                    </div>

                    <button
                        onClick={() => {
                            setActiveSection('analytics');
                            setIsSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'analytics'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <BarChart3 size={18} /> Analytics & KPIs
                    </button>

                    <button
                        onClick={() => {
                            setActiveSection('risk');
                            setIsSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'risk'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <AlertOctagon size={18} /> At-Risk Warnings (&lt;75%)
                    </button>

                    <button
                        onClick={() => {
                            setActiveSection('security');
                            setIsSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'security'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <Shield size={18} /> Security & Anti-Fraud
                    </button>

                    <button
                        onClick={() => {
                            setActiveSection('roi');
                            setIsSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'roi'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <Calculator size={18} /> Institutional ROI
                    </button>

                    <button
                        onClick={() => {
                            setActiveSection('ask');
                            setIsSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${activeSection === 'ask'
                                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                            }`}
                    >
                        <MessageSquare size={18} /> Ask The Data
                    </button>
                </aside>

                {/* Dashboard Panel */}
                <main className="flex-1 p-6 md:p-8 max-w-6xl mx-auto w-full">
                    {/* Top Section Actions */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                        <div>
                            <h2 className="text-2xl font-bold text-gray-900 capitalize">
                                {activeSection === 'analytics' ? 'Analytics & Compliance KPIs' :
                                 activeSection === 'risk' ? 'Academic Risk & Policy Warnings (< 75%)' :
                                 activeSection === 'security' ? 'Security & Anti-Fraud Center' :
                                 activeSection === 'roi' ? 'Institutional ROI & Hours Recovered' :
                                 activeSection === 'ask' ? 'Ask The Data (Conversational Telemetry)' :
                                 `${activeSection} Dashboard`}
                            </h2>
                            <p className="text-sm text-gray-500">
                                {activeSection === 'analytics' ? 'System-wide compliance, 7-day trend, and biometric adoption rates.' :
                                 activeSection === 'risk' ? 'Students below the statutory 75% threshold, missed sessions, and directional trajectories.' :
                                 activeSection === 'security' ? 'Hardware device binding collisions, unverified attempts, and real-time incident audit feed.' :
                                 activeSection === 'roi' ? 'Quantify faculty instructional hours and financial cost recovery from automated roll calls.' :
                                 activeSection === 'ask' ? 'Run conversational plain-English queries against live attendance telemetry.' :
                                 'Create, edit, and coordinate school curriculums.'}
                            </p>
                        </div>
                        {['courses', 'units', 'students', 'lecturers', 'sessions'].includes(activeSection) && (
                            <Button
                                variant="outline"
                                onClick={fetchData}
                                disabled={loading}
                                className="w-fit flex items-center gap-2 self-end"
                            >
                                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh Table
                            </Button>
                        )}
                    </div>

                    {/* Analytics Subsystem Screens */}
                    {activeSection === 'analytics' && <AnalyticsOverview />}
                    {activeSection === 'risk' && <StudentsRisk />}
                    {activeSection === 'security' && <SecurityAudit />}
                    {activeSection === 'roi' && <RoiCalculator />}
                    {activeSection === 'ask' && <AskTheData />}

                    {/* Active Management Screen Rendering */}
                    {['courses', 'units', 'students', 'lecturers', 'sessions'].includes(activeSection) && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                            {/* Forms Column (Left 1/3) */}
                            {activeSection !== 'sessions' && (
                                <div className="lg:col-span-1 space-y-6">
                                <Card className="shadow-sm border border-gray-200">
                                    <CardHeader

                                    className="cursor-pointer lg:cursor-default hover:bg-gray-50/50 lg:hover:bg-transparent transition-all"
                                    onClick={() => {
                                        if (window.innerWidth < 1024) {
                                            setIsFormExpanded(!isFormExpanded);
                                        }
                                    }}
                                >
                                    <div className="flex items-center justify-between">
                                        <CardTitle className="text-lg font-bold flex items-center gap-2">
                                            <Plus size={18} className={editingItem ? 'text-amber-500' : 'text-blue-500'} />
                                            {editingItem ? 'Edit Existing Record' : 'Add New Record'}
                                        </CardTitle>
                                        <div className="lg:hidden text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded transition-all bg-blue-50 text-blue-600 border border-blue-100">
                                            {isFormExpanded ? 'Collapse' : 'Tap to Expand Form'}
                                        </div>
                                    </div>
                                    <CardDescription>
                                        {editingItem
                                            ? 'Modify inputs to save and persist updates.'
                                            : 'Enter details to immediately persist a new entity.'}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className={isFormExpanded ? 'block' : 'hidden lg:block'}>
                                    {activeSection === 'courses' && (
                                        <form onSubmit={handleCreateCourse} className="space-y-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="courseName">Course Name</Label>
                                                <Input
                                                    id="courseName"
                                                    placeholder="e.g. Bachelor of Computer Science"
                                                    value={newCourseName}
                                                    onChange={e => setNewCourseName(e.target.value)}
                                                    required
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="courseYears">Course Duration (Years)</Label>
                                                <select
                                                    id="courseYears"
                                                    value={newCourseYears}
                                                    onChange={e => setNewCourseYears(e.target.value)}
                                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                                >
                                                    <option value="1">1 Year</option>
                                                    <option value="2">2 Years</option>
                                                    <option value="3">3 Years</option>
                                                    <option value="4">4 Years</option>
                                                    <option value="5">5 Years</option>
                                                    <option value="6">6 Years</option>
                                                </select>
                                            </div>
                                            <div className="space-y-2 pt-2">
                                                <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                                                    {editingItem ? 'Save Updates' : 'Create Course'}
                                                </Button>
                                                {editingItem && (
                                                    <Button type="button" variant="outline" onClick={cancelEditing} className="w-full mt-2">
                                                        Cancel Edit
                                                    </Button>
                                                )}
                                            </div>
                                        </form>
                                    )}

                                    {activeSection === 'units' && (
                                        <form onSubmit={handleCreateUnit} className="space-y-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="unitCode">Unit Code</Label>
                                                <Input
                                                    id="unitCode"
                                                    placeholder="e.g. COMP 401"
                                                    value={newUnitCode}
                                                    onChange={e => setNewUnitCode(e.target.value)}
                                                    required
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="unitName">Unit Name</Label>
                                                <Input
                                                    id="unitName"
                                                    placeholder="e.g. Distributed Systems"
                                                    value={newUnitName}
                                                    onChange={e => setNewUnitName(e.target.value)}
                                                    required
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="unitCourse">Belongs to Course</Label>
                                                <select
                                                    id="unitCourse"
                                                    value={newUnitCourseId}
                                                    onChange={e => setNewUnitCourseId(e.target.value)}
                                                    required
                                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                                >
                                                    <option value="">-- Select Course --</option>
                                                    {courses.map(c => (
                                                        <option key={c.id} value={c.id}>{c.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="unitYear">Year Offered</Label>
                                                <select
                                                    id="unitYear"
                                                    value={newUnitYear}
                                                    onChange={e => setNewUnitYear(e.target.value)}
                                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                                >
                                                    <option value="1">Year 1</option>
                                                    <option value="2">Year 2</option>
                                                    <option value="3">Year 3</option>
                                                    <option value="4">Year 4</option>
                                                    <option value="5">Year 5</option>
                                                </select>
                                            </div>
                                            <div className="space-y-2 pt-2">
                                                <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                                                    {editingItem ? 'Save Updates' : 'Create Unit'}
                                                </Button>
                                                {editingItem && (
                                                    <Button type="button" variant="outline" onClick={cancelEditing} className="w-full mt-2">
                                                        Cancel Edit
                                                    </Button>
                                                )}
                                            </div>
                                        </form>
                                    )}

                                    {(activeSection === 'students' || activeSection === 'lecturers') && (
                                        <form onSubmit={handleCreateUser} className="space-y-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="userUsername">
                                                    {activeSection === 'students' ? 'Reg Number / Username' : 'Username'}
                                                </Label>
                                                <Input
                                                    id="userUsername"
                                                    placeholder={activeSection === 'students' ? 'e.g. CCS/00142/19' : 'e.g. dr_brian'}
                                                    value={newUserUsername}
                                                    onChange={e => setNewUserUsername(e.target.value)}
                                                    required
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="userPassword">
                                                    {editingItem ? 'Change Password (Leave blank to keep current)' : 'Initial Password'}
                                                </Label>
                                                <Input
                                                    id="userPassword"
                                                    type="password"
                                                    placeholder="••••••••"
                                                    value={newUserPassword}
                                                    onChange={e => setNewUserPassword(e.target.value)}
                                                    required={!editingItem}
                                                />
                                            </div>
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-2">
                                                    <Label htmlFor="userFirstName">First Name</Label>
                                                    <Input
                                                        id="userFirstName"
                                                        placeholder="Jane"
                                                        value={newUserFirstName}
                                                        onChange={e => setNewUserFirstName(e.target.value)}
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="userLastName">Last Name</Label>
                                                    <Input
                                                        id="userLastName"
                                                        placeholder="Doe"
                                                        value={newUserLastName}
                                                        onChange={e => setNewUserLastName(e.target.value)}
                                                    />
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="userEmail">Email Address</Label>
                                                <Input
                                                    id="userEmail"
                                                    type="email"
                                                    placeholder="jane.doe@univ.ac.ke"
                                                    value={newUserEmail}
                                                    onChange={e => setNewUserEmail(e.target.value)}
                                                />
                                            </div>

                                            {/* Dynamic Student Course Re-assignment */}
                                            {activeSection === 'students' && editingItem && (
                                                <div className="space-y-4 pt-2 border-t border-gray-100">
                                                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Academic Reassignment</p>
                                                    <div className="space-y-2">
                                                        <Label htmlFor="editStudentCourse">Course of Study</Label>
                                                        <select
                                                            id="editStudentCourse"
                                                            value={editStudentCourseId}
                                                            onChange={e => {
                                                                setEditStudentCourseId(e.target.value);
                                                                setEditStudentYear(''); // reset year
                                                            }}
                                                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                                        >
                                                            <option value="">-- Choose Course --</option>
                                                            {courses.map(c => (
                                                                <option key={c.id} value={c.id}>{c.name}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    {editStudentCourseId && (
                                                        <div className="space-y-2">
                                                            <Label htmlFor="editStudentYear">Year of Study</Label>
                                                            <select
                                                                id="editStudentYear"
                                                                value={editStudentYear}
                                                                onChange={e => setEditStudentYear(e.target.value)}
                                                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                                            >
                                                                <option value="">-- Choose Year --</option>
                                                                {Array.from(
                                                                    { length: courses.find(c => c.id === parseInt(editStudentCourseId))?.years || 4 },
                                                                    (_, i) => i + 1
                                                                ).map(y => (
                                                                    <option key={y} value={y}>Year {y}</option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {/* Dynamic Lecturer Unit Assignment Checklist */}
                                            {activeSection === 'lecturers' && editingItem && (
                                                <div className="space-y-4 pt-2 border-t border-gray-100">
                                                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Assign Teaching Units</p>

                                                    {/* Step 1: Select Year */}
                                                    <div className="space-y-1.5">
                                                        <Label htmlFor="lecturerFilterYear" className="text-xs text-gray-600">1. Select Study Year</Label>
                                                        <select
                                                            id="lecturerFilterYear"
                                                            value={filterYear}
                                                            onChange={e => {
                                                                setFilterYear(e.target.value);
                                                                setFilterCourseId(''); // Reset course filter
                                                            }}
                                                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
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
                                                            <Label htmlFor="lecturerFilterCourse" className="text-xs text-gray-600">2. Select Course</Label>
                                                            <select
                                                                id="lecturerFilterCourse"
                                                                value={filterCourseId}
                                                                onChange={e => setFilterCourseId(e.target.value)}
                                                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                                            >
                                                                <option value="">-- Select Course --</option>
                                                                {courses
                                                                    .filter(c => c.years >= parseInt(filterYear)) // only show courses long enough for this year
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
                                                                {units.filter(u => u.course_id === parseInt(filterCourseId) && u.year === parseInt(filterYear)).length === 0 ? (
                                                                    <p className="text-[10px] text-gray-400 text-center py-4">No units registered for this course & year.</p>
                                                                ) : units
                                                                    .filter(u => u.course_id === parseInt(filterCourseId) && u.year === parseInt(filterYear))
                                                                    .map(unit => {
                                                                        const isSelected = editLecturerUnitIds.includes(unit.id);
                                                                        return (
                                                                            <div
                                                                                key={unit.id}
                                                                                onClick={() => {
                                                                                    setEditLecturerUnitIds(prev =>
                                                                                        prev.includes(unit.id) ? prev.filter(id => id !== unit.id) : [...prev, unit.id]
                                                                                    );
                                                                                }}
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
                                                    {editLecturerUnitIds.length > 0 && (
                                                        <div className="pt-2 border-t border-gray-100">
                                                            <p className="text-[11px] font-semibold text-gray-500">Currently Assigned ({editLecturerUnitIds.length}):</p>
                                                            <div className="flex flex-wrap gap-1 mt-1 max-h-24 overflow-y-auto p-1 bg-zinc-50 border rounded border-zinc-100">
                                                                {units
                                                                    .filter(u => editLecturerUnitIds.includes(u.id))
                                                                    .map(u => (
                                                                        <span
                                                                            key={u.id}
                                                                            onClick={() => setEditLecturerUnitIds(prev => prev.filter(id => id !== u.id))}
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

                                            <div className="space-y-2 pt-2">
                                                <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                                                    {editingItem ? 'Save Updates' : `Create ${activeSection === 'students' ? 'Student' : 'Lecturer'}`}
                                                </Button>
                                                {editingItem && (
                                                    <Button type="button" variant="outline" onClick={cancelEditing} className="w-full mt-2">
                                                        Cancel Edit
                                                    </Button>
                                                )}
                                            </div>
                                        </form>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                        )}

                        {/* List/Table Column (Right 2/3 / Full Width) */}
                        <div className={`${activeSection === 'sessions' ? 'lg:col-span-3' : 'lg:col-span-2'} space-y-6`}>
                            <Card className="shadow-sm border border-gray-200">
                                <CardHeader>
                                    <CardTitle className="text-lg font-bold">Registered List</CardTitle>
                                    <CardDescription>View current records persisted in the database.</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    {loading ? (
                                        <div className="text-center py-12 text-zinc-400 animate-pulse font-medium">
                                            Retrieving database records...
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto max-h-[64vh] overflow-y-auto pr-2 custom-scrollbar">
                                            {activeSection === 'courses' && (
                                                <div className="space-y-4">
                                                    {courses.length === 0 ? (
                                                        <p className="text-sm text-gray-500 py-6 text-center">No courses created yet.</p>
                                                    ) : courses.map(course => (
                                                        <div key={course.id} className="p-4 border border-gray-200 bg-white rounded-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
                                                            <div>
                                                                <h4 className="font-bold text-gray-900">{course.name}</h4>
                                                                <p className="text-xs font-medium text-blue-600 uppercase flex items-center gap-1 mt-1">
                                                                    <Calendar size={12} /> {course.years} Year Curriculum
                                                                </p>
                                                            </div>
                                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => startEditing(course)}
                                                                    className="text-xs h-8 border-gray-200 hover:bg-gray-50 text-gray-700"
                                                                >
                                                                    <Pencil size={12} className="mr-1.5" /> Edit
                                                                </Button>
                                                                <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full font-semibold border border-gray-200">
                                                                    {course.units.length} Units Registered
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {activeSection === 'units' && (
                                                <div className="space-y-3">
                                                    {units.length === 0 ? (
                                                        <p className="text-sm text-gray-500 py-6 text-center">No units created yet.</p>
                                                    ) : units.map(unit => (
                                                        <div key={unit.id} className="p-4 border border-gray-200 bg-white rounded-lg flex items-center justify-between gap-4">
                                                            <div className="text-left">
                                                                <div className="flex items-center gap-2 animate-fade-in">
                                                                    <span className="bg-zinc-100 text-zinc-950 font-bold text-xs px-2 py-0.5 rounded border">
                                                                        {unit.code}
                                                                    </span>
                                                                    <h4 className="font-bold text-gray-900">{unit.name}</h4>
                                                                </div>
                                                                <p className="text-xs text-gray-500 mt-1">
                                                                    {unit.course_name} • Year {unit.year}
                                                                </p>
                                                            </div>
                                                            <div className="flex items-center gap-2 shrink-0">
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => startEditing(unit)}
                                                                    className="text-xs h-8 border-gray-200 hover:bg-gray-50 text-gray-700"
                                                                >
                                                                    <Pencil size={12} className="mr-1.5" /> Edit
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {activeSection === 'students' && (
                                                <div className="space-y-3">
                                                    {students.length === 0 ? (
                                                        <p className="text-sm text-gray-500 py-6 text-center">No students created yet.</p>
                                                    ) : students.map(student => (
                                                        <div key={student.id} className="p-4 border border-gray-200 bg-white rounded-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <h4 className="font-bold text-gray-900">
                                                                        {student.first_name} {student.last_name || student.username}
                                                                    </h4>
                                                                    <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded border border-gray-100">
                                                                        {student.username}
                                                                    </span>
                                                                </div>
                                                                <p className="text-xs text-gray-500 mt-1">{student.email || 'No email saved'}</p>
                                                            </div>
                                                            <div className="text-right shrink-0 flex flex-col items-end gap-2">
                                                                {student.course ? (
                                                                    <div className="space-y-1">
                                                                        <span className="bg-blue-50 border border-blue-200 text-blue-700 text-xs px-2.5 py-1 rounded-full font-semibold">
                                                                            {student.course}
                                                                        </span>
                                                                        <p className="text-xs text-gray-400 mt-1">Year {student.year}</p>
                                                                    </div>
                                                                ) : (
                                                                    <span className="bg-amber-50 border border-amber-200 text-amber-700 text-xs px-2.5 py-1 rounded-full font-semibold">
                                                                        Awaiting Onboarding
                                                                    </span>
                                                                )}
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => startEditing(student)}
                                                                    className="text-xs h-7 border-gray-200 hover:bg-gray-50 text-gray-700 flex items-center"
                                                                >
                                                                    <Pencil size={11} className="mr-1" /> Edit Profile
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {activeSection === 'lecturers' && (
                                                <div className="space-y-3">
                                                    {lecturers.length === 0 ? (
                                                        <p className="text-sm text-gray-500 py-6 text-center">No lecturers created yet.</p>
                                                    ) : lecturers.map(lecturer => (
                                                        <div key={lecturer.id} className="p-4 border border-gray-200 bg-white rounded-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <h4 className="font-bold text-gray-900">
                                                                        {lecturer.first_name} {lecturer.last_name || lecturer.username}
                                                                    </h4>
                                                                    <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded border border-gray-100">
                                                                        {lecturer.username}
                                                                    </span>
                                                                </div>
                                                                <p className="text-xs text-gray-500 mt-1">{lecturer.email || 'No email saved'}</p>
                                                            </div>
                                                            <div className="text-left md:text-right max-w-xs flex flex-col items-start md:items-end gap-2 shrink-0">
                                                                {lecturer.units.length > 0 ? (
                                                                    <div className="flex flex-wrap gap-1 justify-start md:justify-end">
                                                                        {lecturer.units.map(u => (
                                                                            <span key={u.code} className="bg-zinc-100 text-zinc-800 text-[10px] px-2 py-0.5 rounded font-semibold border">
                                                                                {u.code}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                ) : (
                                                                    <span className="bg-amber-50 border border-amber-200 text-amber-700 text-xs px-2.5 py-1 rounded-full font-semibold">
                                                                        No units assigned yet
                                                                    </span>
                                                                )}
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => startEditing(lecturer)}
                                                                    className="text-xs h-7 border-gray-200 hover:bg-gray-50 text-gray-700 flex items-center"
                                                                >
                                                                    <Pencil size={11} className="mr-1" /> Edit Profile & Units
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {activeSection === 'sessions' && (
                                                <div className="space-y-4 animate-in fade-in duration-300">
                                                    {sessions.length === 0 ? (
                                                        <div className="text-center py-12 text-muted-foreground text-sm">
                                                            No started class sessions recorded yet.
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-4">
                                                            {sessions.map(s => (
                                                                <div 
                                                                    key={s.id} 
                                                                    className="p-5 border border-border bg-white rounded-xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all hover:shadow-sm"
                                                                >
                                                                    <div className="space-y-2">
                                                                        <div className="flex items-center gap-2">
                                                                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                                                                                s.is_active 
                                                                                    ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 animate-pulse' 
                                                                                    : 'bg-zinc-100 text-zinc-500 border border-zinc-200'
                                                                            }`}>
                                                                                {s.is_active ? '● Active Session' : 'Ended'}
                                                                            </span>
                                                                            <h4 className="font-bold text-[#0F172A] text-base">{s.course_code}</h4>
                                                                        </div>
                                                                        
                                                                        <h5 className="font-semibold text-sm text-[#0f172a]">{s.course_name}</h5>
                                                                        
                                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground pt-1">
                                                                            <p className="flex items-center gap-1.5">
                                                                                <span className="font-semibold text-zinc-500">Lecturer:</span> {s.lecturer_name} ({s.lecturer_email})
                                                                            </p>
                                                                            {s.venue && (
                                                                                <p className="flex items-center gap-1.5">
                                                                                    <span className="font-semibold text-zinc-500">Venue:</span> {s.venue}
                                                                                </p>
                                                                            )}
                                                                            <p className="flex items-center gap-1.5">
                                                                                <span className="font-semibold text-zinc-500">Started:</span> {new Date(s.start_time).toLocaleString()}
                                                                            </p>
                                                                            {s.end_time && (
                                                                                <p className="flex items-center gap-1.5">
                                                                                    <span className="font-semibold text-zinc-500">Ended:</span> {new Date(s.end_time).toLocaleString()}
                                                                                </p>
                                                                            )}
                                                                        </div>
                                                                    </div>

                                                                    <div className="flex flex-row md:flex-col items-start md:items-end justify-between md:justify-center border-t md:border-t-0 border-zinc-150 pt-3 md:pt-0 gap-2 shrink-0">
                                                                        <div className="text-left md:text-right">
                                                                            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Attendance Rate</p>
                                                                            <p className="text-xl font-extrabold text-[#0F172A]">
                                                                                {s.verified_students_count} <span className="text-xs font-normal text-zinc-400">/ {s.total_students_registered} verified</span>
                                                                            </p>
                                                                        </div>
                                                                        <div className="flex items-center gap-2 mt-1">
                                                                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                                                                                s.total_students_registered > 0 && (s.verified_students_count / s.total_students_registered) >= 0.75
                                                                                    ? 'bg-emerald-500/10 text-emerald-600'
                                                                                    : 'bg-zinc-100 text-zinc-600'
                                                                            }`}>
                                                                                {s.total_students_registered > 0 
                                                                                    ? `${Math.round((s.verified_students_count / s.total_students_registered) * 100)}% Present` 
                                                                                    : '0% Checked In'}
                                                                            </span>

                                                                            <Button
                                                                                size="sm"
                                                                                variant="outline"
                                                                                onClick={() => downloadAttendancePDF(s.id, s.course_code)}
                                                                                className="h-6 px-2 text-[10px] flex items-center gap-1 border-gray-200 hover:bg-gray-100 cursor-pointer"
                                                                                title="Download Signed PDF Audit Sheet"
                                                                            >
                                                                                <Download size={11} className="text-emerald-600" />
                                                                                <span>PDF</span>
                                                                            </Button>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                    )}
                </main>
            </div>
        </div>
    );
}

