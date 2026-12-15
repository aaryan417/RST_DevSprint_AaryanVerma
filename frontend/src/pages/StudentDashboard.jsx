import { useCallback, useEffect, useState } from 'react';
import { Award, CalendarClock, CheckCircle2, Clock, PlayCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import Navbar from '../components/Navbar';

function getExamBadge(exam, now) {
  if (exam.attemptStatus === 'Submitted' || exam.attemptStatus === 'AutoSubmitted') {
    return { label: exam.attemptStatus === 'AutoSubmitted' ? 'Auto-Submitted' : 'Submitted', cls: 'bg-emerald-100 text-emerald-700' };
  }
  if (exam.attemptStatus === 'InProgress') {
    return { label: 'In Progress', cls: 'bg-amber-100 text-amber-700' };
  }
  const start = new Date(exam.startTimeUtc).getTime();
  const end = new Date(exam.endTimeUtc).getTime();
  if (now < start) return { label: 'Upcoming', cls: 'bg-slate-100 text-slate-700' };
  if (now >= end) return { label: 'Window Closed', cls: 'bg-rose-100 text-rose-700' };
  return { label: 'Available', cls: 'bg-indigo-100 text-indigo-700' };
}

export default function StudentDashboard() {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const navigate = useNavigate();

  const loadExams = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get('/attempts/my-exams');
      setExams(data);
      setNow(Date.now());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/attempts/my-exams')
      .then((data) => {
        if (!active) return;
        setExams(data);
        setNow(Date.now());
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleStart = (examId) => {
    navigate(`/exam/${examId}`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">My Examinations</h1>
            <p className="mt-1 text-sm text-slate-500">
              View scheduled exams, resume active attempts, and check published results.
            </p>
          </div>
          <button
            type="button"
            onClick={loadExams}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Refresh
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!loading && exams.length > 0 && (
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Assigned Exams</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{exams.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Completed Exams</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {exams.filter((e) => e.attemptStatus === 'Submitted' || e.attemptStatus === 'AutoSubmitted').length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Published Results</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">
                {exams.filter((e) => e.resultsPublished && (e.attemptStatus === 'Submitted' || e.attemptStatus === 'AutoSubmitted')).length}
              </p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading assigned examinations...
          </div>
        ) : exams.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-base font-medium text-slate-700">No exams assigned yet.</p>
            <p className="mt-1 text-sm text-slate-500">Check back once your examiner publishes and assigns an exam.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {exams.map((exam) => {
              const badge = getExamBadge(exam, now);
              const isOpen = now >= new Date(exam.startTimeUtc).getTime() && now < new Date(exam.endTimeUtc).getTime();
              const isCompleted = exam.attemptStatus === 'Submitted' || exam.attemptStatus === 'AutoSubmitted';
              const canStart = !isCompleted && (isOpen || exam.attemptStatus === 'InProgress');

              return (
                <div key={exam.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-semibold tracking-wide text-indigo-600 uppercase">
                          {exam.subjectName}
                        </span>
                        <h2 className="mt-0.5 text-lg font-bold text-slate-900">{exam.title}</h2>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>

                    {exam.description && (
                      <p className="mt-2 text-sm text-slate-600">{exam.description}</p>
                    )}

                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-4 w-4 text-slate-400" />
                        <span>{exam.durationMinutes} mins • {exam.questionCount} Qs</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Award className="h-4 w-4 text-slate-400" />
                        <span>Total: {exam.totalMarks} (Pass: {exam.passingMarks})</span>
                      </div>
                      <div className="col-span-2 flex items-center gap-1.5">
                        <CalendarClock className="h-4 w-4 text-slate-400" />
                        <span>
                          {new Date(exam.startTimeUtc).toLocaleString()} — {new Date(exam.endTimeUtc).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                    {isCompleted ? (
                      <>
                        <div className="text-sm">
                          {exam.resultsPublished ? (
                            <span className={`font-semibold ${exam.isPassed ? 'text-emerald-600' : 'text-rose-600'}`}>
                              Score: {exam.score}/{exam.totalMarks} ({exam.percentage}%) • {exam.isPassed ? 'Passed' : 'Failed'}
                            </span>
                          ) : (
                            <span className="text-slate-500">Results pending publication</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(`/results/${exam.attemptId}`)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>View Result</span>
                        </button>
                      </>
                    ) : canStart ? (
                      <button
                        type="button"
                        onClick={() => handleStart(exam.id)}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
                      >
                        <PlayCircle className="h-4 w-4" />
                        <span>{exam.attemptStatus === 'InProgress' ? 'Resume Exam' : 'Start Exam'}</span>
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">
                        {now < new Date(exam.startTimeUtc).getTime() ? 'Not yet open' : 'Exam window ended'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
