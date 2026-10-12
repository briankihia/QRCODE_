import React, { useState, useEffect } from 'react';
import { 
  GraduationCap, BookOpen, Layers, Users, Briefcase, Plus, 
  Trash2, RefreshCw, CheckCircle, AlertCircle, ArrowRight 
} from 'lucide-react';
import { adminFetch } from '../lib/api';

export default function Academic() {
  const [subTab, setSubTab] = useState<'programs' | 'units' | 'mappings' | 'cohort' | 'allocations'>('programs');
  const [courses, setCourses] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [lecturers, setLecturers] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Forms
  const [programName, setProgramName] = useState('');
  const [programYears, setProgramYears] = useState('4');

  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [unitCourseId, setUnitCourseId] = useState('');
  const [unitYear, setUnitYear] = useState('1');

  // Cohort Enrollment
  const [cohortCourseId, setCohortCourseId] = useState('');
  const [cohortYear, setCohortYear] = useState('1');
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);

  // Lecturer Allocation
  const [selectedLecturerId, setSelectedLecturerId] = useState<string>('');
  const [selectedUnitCodes, setSelectedUnitCodes] = useState<string[]>([]);

  const fetchAcademicData = async () => {
    try {
      setLoading(true);
      const res = await adminFetch('/admin/academic/');
      if (res.ok) {
        const data = await res.json();
        setCourses(data.courses || []);
        setUnits(data.units || []);
        setLecturers(data.lecturers || []);
      }

      const uRes = await adminFetch('/admin/users/');
      if (uRes.ok) {
        const uData = await uRes.json();
        setStudents(uData.students || []);
      }
    } catch (e) {
      console.error('Failed to load academic data', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAcademicData();
  }, []);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminFetch('/admin/academic/', {
        method: 'POST',
        body: JSON.stringify({ action: 'create_course', name: programName, years: parseInt(programYears) })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ text: data.message, type: 'success' });
        setProgramName('');
        fetchAcademicData();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch (e: any) {
      setMessage({ text: e.message, type: 'error' });
    }
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminFetch('/admin/academic/', {
        method: 'POST',
        body: JSON.stringify({
          action: 'create_unit',
          code: unitCode,
          name: unitName,
          course_id: unitCourseId,
          year: parseInt(unitYear)
        })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ text: data.message, type: 'success' });
        setUnitCode('');
        setUnitName('');
        fetchAcademicData();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch (e: any) {
      setMessage({ text: e.message, type: 'error' });
    }
  };

  const handleCohortEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohortCourseId || selectedStudentIds.length === 0) {
      setMessage({ text: 'Please select a program and at least one student', type: 'error' });
      return;
    }

    try {
      const res = await adminFetch('/admin/academic/', {
        method: 'POST',
        body: JSON.stringify({
          action: 'enroll_cohort',
          course_id: cohortCourseId,
          year: parseInt(cohortYear),
          student_ids: selectedStudentIds
        })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ text: data.message, type: 'success' });
        setSelectedStudentIds([]);
        fetchAcademicData();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch (e: any) {
      setMessage({ text: e.message, type: 'error' });
    }
  };

  const handleLecturerAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLecturerId) {
      setMessage({ text: 'Please select a lecturer', type: 'error' });
      return;
    }

    // Map unit codes to unit IDs
    const unitIds = units.filter(u => selectedUnitCodes.includes(u.code)).map(u => u.id);

    try {
      const res = await adminFetch('/admin/academic/', {
        method: 'POST',
        body: JSON.stringify({
          action: 'allocate_lecturer',
          lecturer_id: parseInt(selectedLecturerId),
          unit_ids: unitIds
        })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ text: data.message, type: 'success' });
        fetchAcademicData();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch (e: any) {
      setMessage({ text: e.message, type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 border border-slate-800 p-6 rounded-2xl backdrop-blur-md">
        <div>
          <h2 className="text-xl font-bold text-slate-100">Academic Structure & Curriculum Hub</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Degree programs, module syllabi, curriculum timeline mappings, and faculty allocations
          </p>
        </div>

        {/* Sub tabs */}
        <div className="flex items-center gap-1 bg-slate-950 p-1.5 rounded-xl border border-slate-800 overflow-x-auto">
          {[
            { id: 'programs', label: 'Programs Catalog', icon: GraduationCap },
            { id: 'units', label: 'Units Catalog', icon: BookOpen },
            { id: 'mappings', label: 'Curriculum Grid', icon: Layers },
            { id: 'cohort', label: 'Cohort Enrollment', icon: Users },
            { id: 'allocations', label: 'Faculty Allocations', icon: Briefcase },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setSubTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  subTab === tab.id ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {message && (
        <div className={`p-4 rounded-xl border text-xs flex items-center gap-3 ${
          message.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        }`}>
          {message.type === 'success' ? <CheckCircle className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <div>{message.text}</div>
        </div>
      )}

      {/* 1. Programs / Courses Catalog */}
      {subTab === 'programs' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-100 mb-1 flex items-center gap-2">
              <Plus className="h-4 w-4 text-indigo-400" /> Create Degree Program
            </h3>
            <p className="text-xs text-slate-400 mb-6">Define degree or diploma curriculum</p>

            <form onSubmit={handleCreateCourse} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Program Name</label>
                <input
                  type="text"
                  value={programName}
                  onChange={(e) => setProgramName(e.target.value)}
                  required
                  placeholder="e.g. BSc Computer Science"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Duration (Years)</label>
                <select
                  value={programYears}
                  onChange={(e) => setProgramYears(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="1">1 Year</option>
                  <option value="2">2 Years</option>
                  <option value="3">3 Years</option>
                  <option value="4">4 Years</option>
                  <option value="5">5 Years</option>
                  <option value="6">6 Years (Medicine/Surgery)</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-2 rounded-xl text-xs cursor-pointer shadow-lg shadow-indigo-600/20"
              >
                Create Program
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-100 mb-4">Degree Programs Catalog</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Program Code</th>
                    <th className="py-2.5 px-3">Degree Title</th>
                    <th className="py-2.5 px-3">Duration</th>
                    <th className="py-2.5 px-3">Units Mapped</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-medium">
                  {courses.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-3 font-mono text-indigo-400">PRG-{c.id}</td>
                      <td className="py-2.5 px-3 text-slate-100 font-semibold">{c.name}</td>
                      <td className="py-2.5 px-3 text-slate-300">{c.years} Years</td>
                      <td className="py-2.5 px-3 font-mono text-slate-300">{c.units_count} units</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. Units Catalog */}
      {subTab === 'units' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-100 mb-1 flex items-center gap-2">
              <Plus className="h-4 w-4 text-indigo-400" /> Create Unit / Module
            </h3>
            <p className="text-xs text-slate-400 mb-6">Catalog instructional subject</p>

            <form onSubmit={handleCreateUnit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Unit Code</label>
                <input
                  type="text"
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value.toUpperCase())}
                  required
                  placeholder="e.g. ICS 2201"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Unit Title</label>
                <input
                  type="text"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  required
                  placeholder="Data Structures & Algorithms"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Parent Degree Program</label>
                <select
                  value={unitCourseId}
                  onChange={(e) => setUnitCourseId(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Select Course</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Target Year of Study</label>
                <select
                  value={unitYear}
                  onChange={(e) => setUnitYear(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="1">Year 1</option>
                  <option value="2">Year 2</option>
                  <option value="3">Year 3</option>
                  <option value="4">Year 4</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-2 rounded-xl text-xs cursor-pointer shadow-lg shadow-indigo-600/20"
              >
                Create Unit
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-100 mb-4">Units & Modules Catalog</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Unit Code</th>
                    <th className="py-2.5 px-3">Unit Name</th>
                    <th className="py-2.5 px-3">Degree Program</th>
                    <th className="py-2.5 px-3">Year</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-medium">
                  {units.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-3 font-mono text-indigo-400 font-semibold">{u.code}</td>
                      <td className="py-2.5 px-3 text-slate-100">{u.name}</td>
                      <td className="py-2.5 px-3 text-slate-300">{u.course_name}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-400">Yr {u.year}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. Curriculum Mappings */}
      {subTab === 'mappings' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="text-sm font-bold text-slate-100 mb-2">Curriculum Academic Timeline Matrix</h3>
          <p className="text-xs text-slate-400 mb-6">Modules mapped across degree programs and study years</p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((yr) => (
              <div key={yr} className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
                  <span className="font-bold text-slate-200 text-xs">Year {yr} Modules</span>
                  <span className="text-[10px] font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded">
                    {units.filter((u) => u.year === yr).length} units
                  </span>
                </div>
                <div className="space-y-2">
                  {units.filter((u) => u.year === yr).length === 0 ? (
                    <div className="text-[11px] text-slate-600 italic py-2">No units mapped for Year {yr}</div>
                  ) : (
                    units.filter((u) => u.year === yr).map((u) => (
                      <div key={u.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800/60 text-xs">
                        <div className="font-mono text-indigo-400 font-semibold">{u.code}</div>
                        <div className="text-slate-300 text-[11px] mt-0.5">{u.name}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Cohort Enrollment */}
      {subTab === 'cohort' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="text-sm font-bold text-slate-100 mb-1">Batch Cohort Enrollment Tool</h3>
          <p className="text-xs text-slate-400 mb-6">Bulk assign students into academic degree programs and study years</p>

          <form onSubmit={handleCohortEnrollment} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Target Degree Program</label>
                <select
                  value={cohortCourseId}
                  onChange={(e) => setCohortCourseId(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Select Degree</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Target Year of Study</label>
                <select
                  value={cohortYear}
                  onChange={(e) => setCohortYear(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="1">Year 1</option>
                  <option value="2">Year 2</option>
                  <option value="3">Year 3</option>
                  <option value="4">Year 4</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Select Students to Enroll ({selectedStudentIds.length} selected)
              </label>
              <div className="max-h-60 overflow-y-auto bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                {students.map((s) => (
                  <label key={s.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-900 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={selectedStudentIds.includes(s.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedStudentIds([...selectedStudentIds, s.id]);
                        } else {
                          setSelectedStudentIds(selectedStudentIds.filter(id => id !== s.id));
                        }
                      }}
                      className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <span className="font-mono text-indigo-400 font-semibold">{s.username}</span>
                    <span className="text-slate-300">{s.name}</span>
                    <span className="text-slate-500 ml-auto">Current: {s.course} (Yr {s.year})</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-6 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-lg shadow-indigo-600/20"
              >
                Enroll Selected Cohort
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 5. Lecturer Allocations */}
      {subTab === 'allocations' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="text-sm font-bold text-slate-100 mb-1">Faculty Instructional Allocations</h3>
          <p className="text-xs text-slate-400 mb-6">
            Assign units from the catalog to determine which courses appear in the lecturer's mobile app
          </p>

          <form onSubmit={handleLecturerAllocation} className="space-y-6">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Select Lecturer</label>
              <select
                value={selectedLecturerId}
                onChange={(e) => {
                  setSelectedLecturerId(e.target.value);
                  const lec = lecturers.find(l => String(l.id) === e.target.value);
                  setSelectedUnitCodes(lec ? lec.assigned_units.map((u: any) => u.code) : []);
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              >
                <option value="">Select Lecturer</option>
                {lecturers.map((l) => (
                  <option key={l.id} value={l.id}>{l.name} ({l.username})</option>
                ))}
              </select>
            </div>

            {selectedLecturerId && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Check Units to Allocate to this Lecturer
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-950 border border-slate-800 rounded-xl p-4 max-h-72 overflow-y-auto">
                  {units.map((u) => (
                    <label key={u.id} className="flex items-center gap-2 p-2 rounded-lg hover:bg-slate-900 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={selectedUnitCodes.includes(u.code)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedUnitCodes([...selectedUnitCodes, u.code]);
                          } else {
                            setSelectedUnitCodes(selectedUnitCodes.filter(c => c !== u.code));
                          }
                        }}
                        className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                      />
                      <span className="font-mono text-indigo-400 font-semibold">{u.code}</span>
                      <span className="text-slate-300 truncate">{u.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!selectedLecturerId}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium px-6 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-lg shadow-indigo-600/20"
              >
                Save Faculty Allocations
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
