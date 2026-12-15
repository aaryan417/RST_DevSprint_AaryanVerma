import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Camera,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileQuestion,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import Navbar from '../components/Navbar';
import StatCard from '../components/StatCard';
import { useAuth } from '../context/AuthContext';

function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function StaffDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'Admin';

  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Subject form
  const [editingSubjectId, setEditingSubjectId] = useState(null);
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subDesc, setSubDesc] = useState('');

  // Question form
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [qSubjectId, setQSubjectId] = useState('');
  const [qFilterSubject, setQFilterSubject] = useState('');
  const [qText, setQText] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qCorrect, setQCorrect] = useState('A');
  const [qMarks, setQMarks] = useState(2);
  const [qDifficulty, setQDifficulty] = useState('Medium');

  // Exam form
  const [editingExamId, setEditingExamId] = useState(null);
  const [exTitle, setExTitle] = useState('');
  const [exDesc, setExDesc] = useState('');
  const [exSubjectId, setExSubjectId] = useState('');
  const [exDuration, setExDuration] = useState(30);
  const [exStart, setExStart] = useState(() => toLocalInputValue(new Date()));
  const [exEnd, setExEnd] = useState(() => toLocalInputValue(new Date(Date.now() + 7 * 86400000)));
  const [exPassing, setExPassing] = useState(4);

  // User form (Admin)
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState('Examiner');

  // Modals: manage exam questions/students or monitor
  const [activeExam, setActiveExam] = useState(null);
  const [modalMode, setModalMode] = useState(''); // 'questions' | 'students' | 'monitor'
  const [selectedQuestionIds, setSelectedQuestionIds] = useState([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [monitorAttempts, setMonitorAttempts] = useState([]);
  const [selectedAttemptLogs, setSelectedAttemptLogs] = useState(null);
  const [proctoringExamId, setProctoringExamId] = useState('');
  const [proctoringAttempts, setProctoringAttempts] = useState([]);
  const [reviewDrafts, setReviewDrafts] = useState({});

  const fetchDashboardData = useCallback(async () => {
    const reqs = [
      api.get('/stats'),
      api.get('/subjects'),
      api.get('/questions'),
      api.get('/exams'),
      api.get('/auth/students'),
    ];
    if (isAdmin) reqs.push(api.get('/auth/users'));
    return Promise.all(reqs);
  }, [isAdmin]);

  const applyDashboardData = useCallback(([st, sub, qs, ex, stud, usrs]) => {
    setStats(st);
    setSubjects(sub);
    setQuestions(qs);
    setExams(ex);
    setStudents(stud);
    if (usrs) setAllUsers(usrs);
    if (sub.length > 0) {
      setQSubjectId((prev) => prev || String(sub[0].id));
      setExSubjectId((prev) => prev || String(sub[0].id));
    }
    setLoading(false);
  }, []);

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const data = await fetchDashboardData();
      applyDashboardData(data);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }, [fetchDashboardData, applyDashboardData]);

  useEffect(() => {
    let active = true;
    fetchDashboardData()
      .then((data) => {
        if (active) applyDashboardData(data);
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [fetchDashboardData, applyDashboardData]);

  const showNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const handleSaveSubject = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = { name: subName, code: subCode, description: subDesc };
      if (editingSubjectId) {
        await api.put(`/subjects/${editingSubjectId}`, payload);
        showNotice('Subject updated.');
      } else {
        await api.post('/subjects', payload);
        showNotice('Subject created.');
      }
      setEditingSubjectId(null);
      setSubName('');
      setSubCode('');
      setSubDesc('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEditSubject = (s) => {
    setEditingSubjectId(s.id);
    setSubName(s.name);
    setSubCode(s.code);
    setSubDesc(s.description || '');
  };

  const cancelEditSubject = () => {
    setEditingSubjectId(null);
    setSubName('');
    setSubCode('');
    setSubDesc('');
  };

  const handleDeleteSubject = async (id) => {
    setError('');
    try {
      await api.del(`/subjects/${id}`);
      showNotice('Subject deleted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        subjectId: Number(qSubjectId),
        text: qText,
        optionA: qOptA,
        optionB: qOptB,
        optionC: qOptC,
        optionD: qOptD,
        correctOption: qCorrect,
        marks: Number(qMarks),
        difficulty: qDifficulty,
      };
      if (editingQuestionId) {
        await api.put(`/questions/${editingQuestionId}`, payload);
        showNotice('Question updated.');
      } else {
        await api.post('/questions', payload);
        showNotice('Question added to bank.');
      }
      setEditingQuestionId(null);
      setQText('');
      setQOptA('');
      setQOptB('');
      setQOptC('');
      setQOptD('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEditQuestion = (q) => {
    setEditingQuestionId(q.id);
    setQSubjectId(String(q.subjectId));
    setQText(q.text);
    setQOptA(q.optionA);
    setQOptB(q.optionB);
    setQOptC(q.optionC);
    setQOptD(q.optionD);
    setQCorrect(q.correctOption);
    setQMarks(q.marks);
    setQDifficulty(q.difficulty || 'Medium');
  };

  const cancelEditQuestion = () => {
    setEditingQuestionId(null);
    setQText('');
    setQOptA('');
    setQOptB('');
    setQOptC('');
    setQOptD('');
    setQCorrect('A');
    setQMarks(2);
    setQDifficulty('Medium');
  };

  const handleDeleteQuestion = async (id) => {
    setError('');
    try {
      await api.del(`/questions/${id}`);
      showNotice('Question deleted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        title: exTitle,
        description: exDesc,
        subjectId: Number(exSubjectId),
        durationMinutes: Number(exDuration),
        startTimeUtc: new Date(exStart).toISOString(),
        endTimeUtc: new Date(exEnd).toISOString(),
        passingMarks: Number(exPassing),
      };
      if (editingExamId) {
        await api.put(`/exams/${editingExamId}`, payload);
        showNotice('Exam updated.');
      } else {
        await api.post('/exams', payload);
        showNotice('Exam created. Assign questions & students, then publish.');
      }
      setEditingExamId(null);
      setExTitle('');
      setExDesc('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEditExam = (exam) => {
    setEditingExamId(exam.id);
    setExTitle(exam.title);
    setExDesc(exam.description || '');
    setExSubjectId(String(exam.subjectId));
    setExDuration(exam.durationMinutes);
    setExStart(toLocalInputValue(new Date(exam.startTimeUtc)));
    setExEnd(toLocalInputValue(new Date(exam.endTimeUtc)));
    setExPassing(exam.passingMarks);
  };

  const cancelEditExam = () => {
    setEditingExamId(null);
    setExTitle('');
    setExDesc('');
    setExDuration(30);
    setExPassing(4);
  };

  const handleDeleteExam = async (id) => {
    setError('');
    try {
      await api.del(`/exams/${id}`);
      showNotice('Exam deleted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const openExamModal = async (examId, mode) => {
    setError('');
    try {
      const detail = await api.get(`/exams/${examId}`);
      setActiveExam(detail);
      setModalMode(mode);
      setSelectedAttemptLogs(null);
      if (mode === 'questions') {
        setSelectedQuestionIds(detail.questions.map((q) => q.id));
      } else if (mode === 'students') {
        setSelectedStudentIds(detail.assignedStudents.map((s) => s.id));
      } else if (mode === 'monitor') {
        const attempts = await api.get(`/attempts/exam/${examId}/monitor`);
        setMonitorAttempts(attempts);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const saveAssignedQuestions = async () => {
    try {
      await api.put(`/exams/${activeExam.id}/questions`, { questionIds: selectedQuestionIds });
      setModalMode('');
      showNotice('Exam questions updated.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const saveAssignedStudents = async () => {
    try {
      await api.put(`/exams/${activeExam.id}/students`, { studentIds: selectedStudentIds });
      setModalMode('');
      showNotice('Assigned students updated.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const togglePublishExam = async (exam) => {
    setError('');
    try {
      await api.post(`/exams/${exam.id}/publish?publish=${!exam.isPublished}`);
      showNotice(exam.isPublished ? 'Exam unpublished.' : 'Exam published to assigned students.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const togglePublishResults = async (exam) => {
    setError('');
    try {
      await api.post(`/exams/${exam.id}/publish-results?publish=${!exam.resultsPublished}`);
      showNotice(exam.resultsPublished ? 'Results hidden.' : 'Results published to students.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const loadActivityLogs = async (attemptId) => {
    try {
      const logs = await api.get(`/attempts/${attemptId}/activities`);
      setSelectedAttemptLogs({ attemptId, logs });
    } catch (err) {
      setError(err.message);
    }
  };

  const loadProctoringForExam = async (examId) => {
    setProctoringExamId(examId);
    setSelectedAttemptLogs(null);
    if (!examId) {
      setProctoringAttempts([]);
      return;
    }
    try {
      const attempts = await api.get(`/attempts/exam/${examId}/monitor`);
      setProctoringAttempts(attempts);
      const drafts = {};
      for (const a of attempts) {
        drafts[a.attemptId] = {
          reviewStatus: a.proctoringReviewStatus || 'Pending',
          notes: a.proctoringReviewNotes || '',
        };
      }
      setReviewDrafts(drafts);
    } catch (err) {
      setError(err.message);
    }
  };

  const saveProctoringReview = async (attemptId) => {
    const draft = reviewDrafts[attemptId];
    if (!draft) return;
    setError('');
    try {
      await api.put(`/attempts/${attemptId}/proctoring-review`, {
        reviewStatus: draft.reviewStatus,
        notes: draft.notes,
      });
      showNotice(`Saved proctoring review for attempt #${attemptId}.`);
      if (proctoringExamId) await loadProctoringForExam(proctoringExamId);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/auth/users', { fullName: uName, email: uEmail, password: uPassword, role: uRole });
      setUName('');
      setUEmail('');
      setUPassword('');
      showNotice('User created.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdateUserRole = async (targetUser, newRole) => {
    setError('');
    try {
      await api.put(`/auth/users/${targetUser.id}`, {
        fullName: targetUser.fullName,
        role: newRole,
      });
      showNotice(`Updated ${targetUser.fullName} to ${newRole}.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteUser = async (id) => {
    setError('');
    try {
      await api.del(`/auth/users/${id}`);
      showNotice('User deleted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredQuestions = qFilterSubject
    ? questions.filter((q) => String(q.subjectId) === qFilterSubject)
    : questions;

  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'subjects', label: 'Subjects', icon: BookOpen },
    { id: 'questions', label: 'Question Bank', icon: FileQuestion },
    { id: 'exams', label: 'Exams & Monitor', icon: ClipboardList },
    { id: 'proctoring', label: 'Proctoring', icon: Camera },
    ...(isAdmin ? [{ id: 'users', label: 'Users', icon: Users }] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {isAdmin ? 'Admin Dashboard' : 'Examiner Dashboard'}
            </h1>
            <p className="text-sm text-slate-500">
              {isAdmin
                ? 'Manage users, subjects, question bank, exams, and platform analytics.'
                : 'Manage subjects, question bank, exams, and monitor student attempts.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Refresh
          </button>
        </div>

        <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  if (t.id === 'proctoring' && !proctoringExamId && exams.length > 0) {
                    loadProctoringForExam(String(exams[0].id));
                  }
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {notice}
          </div>
        )}

        {loading && (
          <div className="mb-4 rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading dashboard data...
          </div>
        )}

        {tab === 'overview' && stats && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {isAdmin ? (
              <>
                <StatCard label="Total Users" value={stats.totalUsers} subtext={`${stats.totalExaminers} examiners • ${stats.totalStudents} students`} icon={Users} accent="indigo" />
                <StatCard label="Total Exams" value={stats.totalExams} subtext={`${stats.publishedExams} published`} icon={ClipboardList} accent="indigo" />
                <StatCard label="Question Bank" value={stats.totalQuestions} subtext={`Across ${stats.totalSubjects} subjects`} icon={FileQuestion} accent="emerald" />
                <StatCard label="Student Attempts" value={stats.totalAttempts} subtext={`${stats.completedAttempts} completed • ${stats.passedAttempts} passed`} icon={CheckCircle2} accent="amber" />
                <StatCard label="Avg Score / Alerts" value={`${stats.avgPercentage}%`} subtext={`${stats.flaggedAttempts} flagged for tab switch`} icon={Activity} accent="rose" />
              </>
            ) : (
              <>
                <StatCard label="My Created Exams" value={stats.myCreatedExams} subtext={`${stats.publishedExams} published platform-wide`} icon={ClipboardList} accent="indigo" />
                <StatCard label="Assigned Students" value={stats.myAssignedStudents} subtext="Unique students in my exams" icon={Users} accent="emerald" />
                <StatCard label="My Exam Attempts" value={stats.myExamAttempts} subtext={`${stats.myCompletedAttempts} completed`} icon={CheckCircle2} accent="amber" />
                <StatCard label="Avg Score / Alerts" value={`${stats.avgPercentage}%`} subtext={`${stats.flaggedAttempts} flagged for tab switch`} icon={Activity} accent="rose" />
              </>
            )}
          </div>
        )}

        {tab === 'subjects' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <form onSubmit={handleSaveSubject} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 h-fit">
              <h2 className="text-base font-bold text-slate-900">
                {editingSubjectId ? 'Edit Subject' : 'Add Subject'}
              </h2>
              <input required value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Subject Name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="Code (e.g. CS201)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <textarea value={subDesc} onChange={(e) => setSubDesc(e.target.value)} placeholder="Description" rows={3} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <div className="flex gap-2">
                <button type="submit" className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
                  <Plus className="h-4 w-4" />
                  <span>{editingSubjectId ? 'Update Subject' : 'Create Subject'}</span>
                </button>
                {editingSubjectId && (
                  <button type="button" onClick={cancelEditSubject} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {subjects.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div>
                    <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700">{s.code}</span>
                    <h3 className="mt-1 font-bold text-slate-900">{s.name}</h3>
                    {s.description && <p className="text-sm text-slate-500">{s.description}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => startEditSubject(s)} className="rounded-lg p-2 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600" title="Edit subject">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => handleDeleteSubject(s.id)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Delete subject">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'questions' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <form onSubmit={handleSaveQuestion} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 h-fit">
              <h2 className="text-base font-bold text-slate-900">
                {editingQuestionId ? 'Edit MCQ Question' : 'Add MCQ Question'}
              </h2>
              <select required value={qSubjectId} onChange={(e) => setQSubjectId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select Subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                ))}
              </select>
              <textarea required value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Question text" rows={3} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required value={qOptA} onChange={(e) => setQOptA(e.target.value)} placeholder="Option A" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required value={qOptB} onChange={(e) => setQOptB(e.target.value)} placeholder="Option B" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required value={qOptC} onChange={(e) => setQOptC(e.target.value)} placeholder="Option C" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required value={qOptD} onChange={(e) => setQOptD(e.target.value)} placeholder="Option D" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs text-slate-500">Correct</label>
                  <select value={qCorrect} onChange={(e) => setQCorrect(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500">Marks</label>
                  <input type="number" min={1} max={100} value={qMarks} onChange={(e) => setQMarks(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Difficulty</label>
                  <select value={qDifficulty} onChange={(e) => setQDifficulty(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-2">
                <button type="submit" className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
                  <Plus className="h-4 w-4" />
                  <span>{editingQuestionId ? 'Update Question' : 'Add Question'}</span>
                </button>
                {editingQuestionId && (
                  <button type="button" onClick={cancelEditQuestion} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800">Questions ({filteredQuestions.length})</h3>
                <select value={qFilterSubject} onChange={(e) => setQFilterSubject(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
                  <option value="">All Subjects</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              {filteredQuestions.map((q) => (
                <div key={q.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-indigo-600">{q.subjectName} • {q.marks}m • {q.difficulty}</span>
                      <p className="mt-1 font-medium text-slate-900">{q.text}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => startEditQuestion(q)} className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600" title="Edit question">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => handleDeleteQuestion(q.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Delete question">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs text-slate-600">
                    {['A', 'B', 'C', 'D'].map((opt) => (
                      <div key={opt} className={`rounded px-2 py-1 ${q.correctOption === opt ? 'bg-emerald-50 font-semibold text-emerald-700' : 'bg-slate-50'}`}>
                        {opt}. {q[`option${opt}`]}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'exams' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <form onSubmit={handleSaveExam} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 h-fit">
              <h2 className="text-base font-bold text-slate-900">
                {editingExamId ? 'Edit Exam' : 'Create Exam'}
              </h2>
              <input required value={exTitle} onChange={(e) => setExTitle(e.target.value)} placeholder="Exam Title" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <select required value={exSubjectId} onChange={(e) => setExSubjectId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select Subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <textarea value={exDesc} onChange={(e) => setExDesc(e.target.value)} placeholder="Description" rows={2} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-slate-500">Duration (mins)</label>
                  <input type="number" min={1} value={exDuration} onChange={(e) => setExDuration(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Passing Marks</label>
                  <input type="number" min={0} value={exPassing} onChange={(e) => setExPassing(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-500">Start Window</label>
                <input type="datetime-local" required value={exStart} onChange={(e) => setExStart(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
              </div>
              <div>
                <label className="text-xs text-slate-500">End Window</label>
                <input type="datetime-local" required value={exEnd} onChange={(e) => setExEnd(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
              </div>
              <div className="flex gap-2">
                <button type="submit" className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
                  <Plus className="h-4 w-4" />
                  <span>{editingExamId ? 'Update Exam' : 'Create Exam'}</span>
                </button>
                {editingExamId && (
                  <button type="button" onClick={cancelEditExam} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-2 space-y-4">
              {exams.map((exam) => (
                <div key={exam.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-indigo-600">{exam.subjectName}</span>
                      <h3 className="text-lg font-bold text-slate-900">{exam.title}</h3>
                      <p className="text-xs text-slate-500">
                        {exam.durationMinutes} mins • {exam.questionCount} Qs ({exam.totalMarks} marks) • {exam.assignedStudentCount} students • {exam.attemptCount} attempts
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${exam.isPublished ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {exam.isPublished ? 'Published' : 'Draft'}
                      </span>
                      {exam.resultsPublished && (
                        <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                          Results Live
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <button type="button" onClick={() => startEditExam(exam)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      Edit
                    </button>
                    <button type="button" onClick={() => openExamModal(exam.id, 'questions')} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      Assign Questions
                    </button>
                    <button type="button" onClick={() => openExamModal(exam.id, 'students')} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      Assign Students
                    </button>
                    <button type="button" onClick={() => togglePublishExam(exam)} className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
                      {exam.isPublished ? 'Unpublish Exam' : 'Publish Exam'}
                    </button>
                    <button type="button" onClick={() => togglePublishResults(exam)} className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                      {exam.resultsPublished ? 'Hide Results' : 'Publish Results'}
                    </button>
                    <button type="button" onClick={() => openExamModal(exam.id, 'monitor')} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
                      <Eye className="h-3.5 w-3.5" />
                      <span>Monitor & Results</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('proctoring');
                        loadProctoringForExam(String(exam.id));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Proctoring</span>
                    </button>
                    {exam.attemptCount === 0 && (
                      <button type="button" onClick={() => handleDeleteExam(exam.id)} className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50">
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'proctoring' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div>
                <h2 className="text-base font-bold text-slate-900">Camera & Activity Proctoring Monitoring</h2>
                <p className="text-xs text-slate-500">
                  Review camera readiness, face-detection warnings, tab switches, and mark manual review decisions.
                </p>
              </div>
              <select
                value={proctoringExamId}
                onChange={(e) => loadProctoringForExam(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select an Exam to Monitor</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title} ({ex.attemptCount} attempts)
                  </option>
                ))}
              </select>
            </div>

            {proctoringExamId && proctoringAttempts.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No exam sessions recorded for this exam yet.
              </div>
            )}

            {proctoringAttempts.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Session</th>
                      <th className="px-4 py-3">Camera Status</th>
                      <th className="px-4 py-3">Warnings</th>
                      <th className="px-4 py-3">Manual Review</th>
                      <th className="px-4 py-3 text-right">Events</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {proctoringAttempts.map((a) => {
                      const draft = reviewDrafts[a.attemptId] || {
                        reviewStatus: a.proctoringReviewStatus || 'Pending',
                        notes: a.proctoringReviewNotes || '',
                      };
                      return (
                        <tr key={a.attemptId}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{a.studentName}</p>
                            <p className="text-xs text-slate-500">{a.studentEmail}</p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-semibold">{a.status}</p>
                            {a.submissionReason && (
                              <span className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${a.submissionReason === 'TabSwitchLimitExceeded' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                                {a.submissionReason}
                              </span>
                            )}
                            {a.submittedAtUtc && (
                              <p className="mt-0.5 text-[10px] text-slate-400">
                                {new Date(a.submittedAtUtc).toLocaleString()}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                a.cameraStatus === 'Ready'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : a.cameraStatus === 'Disconnected' || a.cameraStatus === 'Denied'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {a.cameraStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className="font-semibold text-amber-700">{a.proctoringWarningCount} camera</span>
                            {' • '}
                            <span className="text-slate-600">{a.tabSwitchCount} tab</span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                value={draft.reviewStatus}
                                onChange={(e) =>
                                  setReviewDrafts((p) => ({
                                    ...p,
                                    [a.attemptId]: { ...draft, reviewStatus: e.target.value },
                                  }))
                                }
                                className="rounded border border-slate-200 px-2 py-1 text-xs font-semibold"
                              >
                                <option value="Pending">Pending</option>
                                <option value="Cleared">Cleared</option>
                                <option value="Flagged">Flagged</option>
                              </select>
                              <input
                                type="text"
                                value={draft.notes}
                                onChange={(e) =>
                                  setReviewDrafts((p) => ({
                                    ...p,
                                    [a.attemptId]: { ...draft, notes: e.target.value },
                                  }))
                                }
                                placeholder="Reviewer notes"
                                className="w-36 rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => saveProctoringReview(a.attemptId)}
                                className="rounded bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                              >
                                Save
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => loadActivityLogs(a.attemptId)}
                              className="text-xs font-semibold text-indigo-600 hover:underline"
                            >
                              Logs ({a.activityCount})
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {selectedAttemptLogs && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <h4 className="mb-2 text-xs font-bold uppercase text-slate-600">
                  Proctoring Event History (Attempt #{selectedAttemptLogs.attemptId})
                </h4>
                {selectedAttemptLogs.logs.length === 0 ? (
                  <p className="text-xs text-slate-500">No proctoring events logged.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {selectedAttemptLogs.logs.map((l) => (
                      <li key={l.id} className="flex items-center justify-between border-b border-slate-100 pb-1">
                        <span>
                          <span className={`font-semibold ${l.severity === 'Warning' ? 'text-rose-700' : 'text-indigo-700'}`}>
                            [{l.eventType}]
                          </span>{' '}
                          {l.details}
                        </span>
                        <span className="text-slate-400">{new Date(l.timestampUtc).toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'users' && isAdmin && (
          <div className="grid gap-6 lg:grid-cols-3">
            <form onSubmit={handleCreateUser} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 h-fit">
              <h2 className="text-base font-bold text-slate-900">Create User</h2>
              <input required value={uName} onChange={(e) => setUName(e.target.value)} placeholder="Full Name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required type="email" value={uEmail} onChange={(e) => setUEmail(e.target.value)} placeholder="Email" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required type="password" minLength={6} value={uPassword} onChange={(e) => setUPassword(e.target.value)} placeholder="Password (min 6 chars)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <select value={uRole} onChange={(e) => setURole(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="Examiner">Examiner</option>
                <option value="Student">Student</option>
                <option value="Admin">Admin</option>
              </select>
              <button type="submit" className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
                <UserPlus className="h-4 w-4" />
                <span>Create Account</span>
              </button>
            </form>

            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{u.fullName}</td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role}
                          disabled={u.id === user.id}
                          onChange={(e) => handleUpdateUserRole(u, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 disabled:opacity-60"
                        >
                          <option value="Admin">Admin</option>
                          <option value="Examiner">Examiner</option>
                          <option value="Student">Student</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.id !== user.id && (
                          <button type="button" onClick={() => handleDeleteUser(u.id)} className="text-rose-600 hover:underline text-xs font-semibold">
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {modalMode && activeExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {activeExam.title} — {modalMode === 'questions' ? 'Assign Questions' : modalMode === 'students' ? 'Assign Students' : 'Live Monitor & Results'}
              </h3>
              <button type="button" onClick={() => setModalMode('')} className="text-sm font-medium text-slate-500 hover:text-slate-800">
                Close
              </button>
            </div>

            {modalMode === 'questions' && (
              <>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {questions.map((q) => {
                    const checked = selectedQuestionIds.includes(q.id);
                    return (
                      <label key={q.id} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedQuestionIds((p) => [...p, q.id]);
                            else setSelectedQuestionIds((p) => p.filter((id) => id !== q.id));
                          }}
                          className="mt-1"
                        />
                        <div className="text-sm">
                          <span className="text-xs font-semibold text-indigo-600">{q.subjectName} • {q.marks}m</span>
                          <p className="text-slate-800">{q.text}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <button type="button" onClick={saveAssignedQuestions} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
                    Save Questions ({selectedQuestionIds.length})
                  </button>
                </div>
              </>
            )}

            {modalMode === 'students' && (
              <>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {students.map((s) => {
                    const checked = selectedStudentIds.includes(s.id);
                    return (
                      <label key={s.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedStudentIds((p) => [...p, s.id]);
                            else setSelectedStudentIds((p) => p.filter((id) => id !== s.id));
                          }}
                        />
                        <div className="text-sm">
                          <p className="font-medium text-slate-900">{s.fullName}</p>
                          <p className="text-xs text-slate-500">{s.email}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <button type="button" onClick={saveAssignedStudents} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
                    Save Students ({selectedStudentIds.length})
                  </button>
                </div>
              </>
            )}

            {modalMode === 'monitor' && (
              <div className="space-y-4">
                {monitorAttempts.length === 0 ? (
                  <p className="text-sm text-slate-500">No student attempts recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                        <tr>
                          <th className="px-3 py-2">Student</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Score</th>
                          <th className="px-3 py-2">Camera / Alerts</th>
                          <th className="px-3 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {monitorAttempts.map((a) => (
                          <tr key={a.attemptId}>
                            <td className="px-3 py-2">
                              <p className="font-medium text-slate-900">{a.studentName}</p>
                              <p className="text-xs text-slate-500">{a.studentEmail}</p>
                            </td>
                            <td className="px-3 py-2 text-xs">
                              <span className="font-semibold">{a.status}</span>
                              {a.submissionReason && (
                                <p className={`text-[10px] font-semibold ${a.submissionReason === 'TabSwitchLimitExceeded' ? 'text-rose-600' : 'text-slate-500'}`}>
                                  {a.submissionReason}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              {a.status === 'InProgress' ? '—' : `${a.score}/${a.totalMarks} (${a.percentage}%)`}
                            </td>
                            <td className="px-3 py-2 space-x-1">
                              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.cameraStatus === 'Ready' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                {a.cameraStatus}
                              </span>
                              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.tabSwitchCount + a.proctoringWarningCount > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                                {a.tabSwitchCount} tab / {a.proctoringWarningCount} cam
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right space-x-2">
                              <button type="button" onClick={() => loadActivityLogs(a.attemptId)} className="text-xs font-semibold text-indigo-600 hover:underline">
                                Logs ({a.activityCount})
                              </button>
                              {a.status !== 'InProgress' && (
                                <button type="button" onClick={() => navigate(`/results/${a.attemptId}`)} className="text-xs font-semibold text-emerald-600 hover:underline">
                                  Review
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {selectedAttemptLogs && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <h4 className="mb-2 text-xs font-bold uppercase text-slate-600">
                      Activity Logs (Attempt #{selectedAttemptLogs.attemptId})
                    </h4>
                    {selectedAttemptLogs.logs.length === 0 ? (
                      <p className="text-xs text-slate-500">No suspicious activity logged.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-slate-700">
                        {selectedAttemptLogs.logs.map((l) => (
                          <li key={l.id} className="flex items-center justify-between gap-2">
                            <span>
                              <span className={`font-semibold ${l.severity === 'Warning' ? 'text-rose-700' : 'text-amber-700'}`}>
                                [{l.eventType}]
                              </span>{' '}
                              {l.details}
                            </span>
                            <span className="shrink-0 text-slate-400">{new Date(l.timestampUtc).toLocaleString()}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
