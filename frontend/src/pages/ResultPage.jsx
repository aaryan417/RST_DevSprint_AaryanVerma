import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import Navbar from '../components/Navbar';

export default function ResultPage() {
  const { attemptId } = useParams();
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get(`/attempts/${attemptId}/result`)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [attemptId]);

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </Link>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
        )}

        {!result && !error && (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading result...
          </div>
        )}

        {result && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">{result.examTitle}</h1>
                  <p className="mt-1 text-sm text-slate-500">
                    {result.studentName} ({result.studentEmail}) • Status: <span className="font-semibold">{result.status}</span>
                    {result.submissionReason && (
                      <>
                        {' '}• Reason: <span className={`font-semibold ${result.submissionReason === 'TabSwitchLimitExceeded' ? 'text-rose-600' : 'text-slate-700'}`}>{result.submissionReason}</span>
                      </>
                    )}
                  </p>
                </div>
                {result.questions ? (
                  <span
                    className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                      result.isPassed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {result.isPassed ? 'PASSED' : 'FAILED'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                    <Clock className="h-3.5 w-3.5" />
                    Results Pending Publication
                  </span>
                )}
              </div>

              {result.questions ? (
                <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Score</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{result.score} / {result.totalMarks}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Percentage</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{result.percentage}%</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Passing Marks</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{result.passingMarks}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Tab Alerts</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{result.tabSwitchCount}</p>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-600">
                  Your submission has been recorded. Detailed scores and answer key will appear here once the examiner publishes the results.
                </p>
              )}
            </div>

            {result.questions && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Question Review</h2>
                {result.questions.map((q, idx) => (
                  <div key={q.questionId} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium text-slate-900">
                        {idx + 1}. {q.text}
                      </p>
                      {q.isCorrect ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                      )}
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {[
                        { k: 'A', v: q.optionA },
                        { k: 'B', v: q.optionB },
                        { k: 'C', v: q.optionC },
                        { k: 'D', v: q.optionD },
                      ].map((opt) => {
                        const isCorrectOpt = q.correctOption === opt.k;
                        const isSelectedOpt = q.selectedOption === opt.k;
                        let cls = 'border-slate-200 bg-slate-50 text-slate-700';
                        if (isCorrectOpt) cls = 'border-emerald-400 bg-emerald-50 text-emerald-900 font-medium';
                        else if (isSelectedOpt) cls = 'border-rose-400 bg-rose-50 text-rose-900';

                        return (
                          <div key={opt.k} className={`rounded-lg border px-3 py-2 text-sm ${cls}`}>
                            <span className="font-bold">{opt.k}.</span> {opt.v}
                            {isSelectedOpt && <span className="ml-2 text-xs">(Your choice)</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
