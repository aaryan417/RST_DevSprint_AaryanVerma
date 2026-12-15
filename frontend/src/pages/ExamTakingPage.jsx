import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bookmark, Camera, CheckCircle2, ChevronLeft, ChevronRight, Clock, Send, VideoOff } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import {
  analyzeFaceDetections,
  analyzeObjectDetections,
  drawDetectionBoxes,
  getFaceDetector,
  getObjectDetector,
  mapCameraError,
  stopMediaStream,
} from '../utils/cameraProctoring';

function formatCountdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function ExamTakingPage() {
  const { examId } = useParams();
  const navigate = useNavigate();

  const [session, setSession] = useState(null);
  const [answers, setAnswers] = useState({});
  const [markedForReview, setMarkedForReview] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [saveState, setSaveState] = useState('Saved');
  const [tabWarnings, setTabWarnings] = useState(0);
  const [cameraWarnings, setCameraWarnings] = useState(0);
  const [cameraStatus, setCameraStatus] = useState('idle'); // idle | active | disconnected | error | unverified
  const [cameraBanner, setCameraBanner] = useState('');
  const [warningBanner, setWarningBanner] = useState('');
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const deadlineMsRef = useRef(null);
  const autoSubmittedRef = useRef(false);
  const submittingRef = useRef(false);
  const pendingSavesRef = useRef({});
  const cameraVideoRef = useRef(null);
  const cameraCanvasRef = useRef(null);
  const cameraStreamRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function initAttempt() {
      try {
        const data = await api.post(`/attempts/start/${examId}`);
        if (!active) return;

        const initialAnswers = {};
        for (const q of data.questions) {
          if (q.selectedOption) {
            initialAnswers[q.questionId] = q.selectedOption;
          }
        }

        try {
          const savedReview = localStorage.getItem(`examsphere_review_${data.attemptId}`);
          if (savedReview) setMarkedForReview(JSON.parse(savedReview));
          const savedPending = localStorage.getItem(`examsphere_pending_${data.attemptId}`);
          if (savedPending) {
            const parsedPending = JSON.parse(savedPending);
            pendingSavesRef.current = parsedPending;
            Object.assign(initialAnswers, parsedPending);
          }
        } catch {
          // Ignore storage read errors
        }

        const serverOffset = new Date(data.serverNowUtc).getTime() - Date.now();
        const deadlineMs = new Date(data.deadlineUtc).getTime() - serverOffset;
        deadlineMsRef.current = deadlineMs;

        setSession(data);
        setAnswers(initialAnswers);
        setTabWarnings(data.tabSwitchCount || 0);
        setRemainingSeconds(Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000)));
      } catch (err) {
        if (active) setError(err.message || 'Unable to start exam.');
      }
    }
    initAttempt();
    return () => {
      active = false;
    };
  }, [examId]);

  const handleSubmit = useCallback(async () => {
    if (!session || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await api.post(`/attempts/${session.attemptId}/submit`);
      stopMediaStream(cameraStreamRef.current);
      cameraStreamRef.current = null;
      if (document.fullscreenElement && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore fullscreen exit errors
        }
      }
      navigate(`/results/${session.attemptId}`, { replace: true });
    } catch (err) {
      submittingRef.current = false;
      setError(err.message);
      setSubmitting(false);
    }
  }, [session, navigate]);

  useEffect(() => {
    if (!session) return undefined;
    const timer = setInterval(() => {
      const diff = Math.max(0, Math.floor((deadlineMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(diff);
      if (diff <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleSubmit();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [session, handleSubmit]);

  useEffect(() => {
    if (!session) return undefined;
    const attemptId = session.attemptId;

    const reportActivity = async (eventType, details) => {
      try {
        const res = await api.post(`/attempts/${attemptId}/activity`, { eventType, details });
        const count = typeof res?.tabSwitchCount === 'number' ? res.tabSwitchCount : null;
        if (count !== null) {
          setTabWarnings(count);
        }

        if (res?.autoSubmitted) {
          submittingRef.current = true;
          stopMediaStream(cameraStreamRef.current);
          cameraStreamRef.current = null;
          setWarningBanner('Tab switch limit exceeded (6/5). Exam automatically submitted.');
          if (document.fullscreenElement && document.exitFullscreen) {
            await document.exitFullscreen().catch(() => {});
          }
          navigate(`/results/${attemptId}`, { replace: true });
          return;
        }

        if (eventType === 'TabSwitch' && count !== null) {
          if (count >= 5) {
            setWarningBanner(
              `FINAL WARNING: ${count}/5 tab switches used. One more tab switch will automatically submit your exam!`
            );
          } else {
            setWarningBanner(
              `Warning: Tab switch detected (${count}/5 allowed). Exceeding 5 tab switches will auto-submit your exam.`
            );
          }
        } else {
          setWarningBanner(`Proctoring notice: ${eventType} detected and logged.`);
        }
      } catch {
        // Ignore network glitches during proctoring log
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        reportActivity('TabSwitch', 'Student switched browser tab or minimized window.');
      }
    };
    const onBlur = () => {
      reportActivity('WindowBlur', 'Exam window lost focus.');
    };
    const onFocus = () => {
      reportActivity('WindowFocus', 'Exam window regained focus.');
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && !submittingRef.current) {
        reportActivity('FullscreenExit', 'Student exited fullscreen mode.');
      }
    };
    const onCopy = (e) => {
      e.preventDefault();
      reportActivity('CopyAttempt', 'Clipboard copy blocked during exam.');
    };
    const onPaste = (e) => {
      e.preventDefault();
      reportActivity('PasteAttempt', 'Clipboard paste blocked during exam.');
    };
    const onContextMenu = (e) => {
      e.preventDefault();
      reportActivity('ContextMenu', 'Right-click context menu blocked during exam.');
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onPaste);
    document.addEventListener('contextmenu', onContextMenu);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('contextmenu', onContextMenu);
    };
  }, [session, navigate]);

  useEffect(() => {
    if (!session) return undefined;

    let hasConsent = false;
    try {
      hasConsent = sessionStorage.getItem(`examsphere_cam_consent_${examId}`) === 'true';
    } catch {
      hasConsent = false;
    }

    if (!hasConsent || !navigator.mediaDevices?.getUserMedia) {
      const t = setTimeout(() => {
        setCameraStatus(hasConsent ? 'error' : 'unverified');
      }, 0);
      return () => clearTimeout(t);
    }

    let cancelled = false;
    let detectTimer = null;
    let noFaceStreak = 0;
    let lookAwayStreak = 0;
    const lastSentAt = {};

    const reportCameraEvent = async (eventType, details, cooldownMs = 15000) => {
      const now = Date.now();
      if (lastSentAt[eventType] && now - lastSentAt[eventType] < cooldownMs) return;
      lastSentAt[eventType] = now;
      try {
        const res = await api.post(`/attempts/${session.attemptId}/activity`, { eventType, details });
        if (!cancelled && typeof res?.proctoringWarningCount === 'number') {
          setCameraWarnings(res.proctoringWarningCount);
        }
      } catch (err) {
        console.error('[CameraProctoring] Failed to record event:', eventType, err);
        lastSentAt[eventType] = 0; // Allow retry on next interval
        if (!cancelled) {
          setCameraBanner(`Camera notice: Unable to record ${eventType} (${err?.message || 'network error'}).`);
        }
      }
    };

    async function startMonitoring() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false,
        });
        if (cancelled) {
          stopMediaStream(stream);
          return;
        }

        cameraStreamRef.current = stream;
        const [videoTrack] = stream.getVideoTracks();
        if (videoTrack) {
          videoTrack.onended = () => {
            if (cancelled || submittingRef.current) return;
            setCameraStatus('disconnected');
            setCameraBanner('Camera disconnected. Please reconnect your webcam.');
            api.put(`/attempts/${session.attemptId}/camera-status`, {
              cameraStatus: 'Disconnected',
              cameraConsentGiven: true,
            }).catch(() => {});
            reportCameraEvent('CameraDisconnected', 'Student webcam track ended during exam.', 5000);
          };
        }

        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          await cameraVideoRef.current.play().catch(() => {});
        }

        setCameraStatus('active');
        api.put(`/attempts/${session.attemptId}/camera-status`, {
          cameraStatus: 'Ready',
          cameraConsentGiven: true,
        }).catch(() => {});

        const detector = await getFaceDetector();
        const objectDetector = await getObjectDetector().catch(() => null);
        if (cancelled) return;

        const objectStreaks = {};

        detectTimer = setInterval(() => {
          const video = cameraVideoRef.current;
          if (!video || video.readyState < 2 || submittingRef.current) return;
          try {
            const nowMs = performance.now();
            const res = detector.detectForVideo(video, nowMs);
            const analysis = analyzeFaceDetections(res?.detections || [], video.videoWidth || 320);

            let objectWarningMsg = '';
            if (objectDetector) {
              const objRes = objectDetector.detectForVideo(video, nowMs);
              const prohibited = analyzeObjectDetections(objRes?.detections || [], 0.5);
              drawDetectionBoxes(cameraCanvasRef.current, video, prohibited);

              const activeTypes = new Set(prohibited.map((p) => p.eventType));
              for (const key of Object.keys(objectStreaks)) {
                if (!activeTypes.has(key)) objectStreaks[key] = 0;
              }

              for (const item of prohibited) {
                objectStreaks[item.eventType] = (objectStreaks[item.eventType] || 0) + 1;
                if (objectStreaks[item.eventType] >= 2) {
                  const pct = Math.round(item.score * 100);
                  objectWarningMsg = `Prohibited object detected: ${item.category} (${pct}%).`;
                  reportCameraEvent(
                    item.eventType,
                    `Detected ${item.category} with ${pct}% confidence.`,
                    20000
                  );
                }
              }
            }

            if (objectWarningMsg) {
              setCameraBanner(objectWarningMsg);
            } else if (analysis.status === 'no_face') {
              noFaceStreak++;
              lookAwayStreak = 0;
              if (noFaceStreak >= 2) {
                setCameraBanner('Camera notice: No face detected. Keep your face visible.');
                reportCameraEvent('NoFaceDetected', 'No face visible in webcam frame.');
              }
            } else if (analysis.status === 'multiple_faces') {
              noFaceStreak = 0;
              lookAwayStreak = 0;
              setCameraBanner(`Camera notice: ${analysis.faceCount} faces detected. Only 1 person allowed.`);
              reportCameraEvent('MultipleFacesDetected', `Detected ${analysis.faceCount} faces in frame.`);
            } else if (analysis.status === 'looking_away') {
              noFaceStreak = 0;
              lookAwayStreak++;
              if (lookAwayStreak >= 2) {
                setCameraBanner('Camera notice: Please keep your attention on the exam screen.');
                reportCameraEvent('LookingAway', 'Face repeatedly off-center / looking away.', 15000);
              }
            } else {
              noFaceStreak = 0;
              lookAwayStreak = 0;
              setCameraBanner('');
            }
          } catch (err) {
            console.error('[CameraProctoring] Frame detection error:', err);
          }
        }, 1500);
      } catch (err) {
        if (!cancelled) {
          const mapped = mapCameraError(err);
          setCameraStatus('error');
          setCameraBanner(mapped.message);
          api.put(`/attempts/${session.attemptId}/camera-status`, {
            cameraStatus: mapped.code === 'permission_denied' ? 'Denied' : 'Unavailable',
            cameraConsentGiven: true,
          }).catch(() => {});
        }
      }
    }

    startMonitoring();

    return () => {
      cancelled = true;
      if (detectTimer) clearInterval(detectTimer);
      stopMediaStream(cameraStreamRef.current);
      cameraStreamRef.current = null;
    };
  }, [session, examId]);

  const flushPendingSaves = useCallback(async () => {
    if (!session) return;
    const entries = Object.entries(pendingSavesRef.current);
    if (entries.length === 0) return;

    setSaveState('Syncing...');
    for (const [qIdStr, option] of entries) {
      const questionId = Number(qIdStr);
      try {
        await api.put(`/attempts/${session.attemptId}/answer`, {
          questionId,
          selectedOption: option,
        });
        delete pendingSavesRef.current[qIdStr];
      } catch (err) {
        if (err.data?.autoSubmitted) {
          navigate(`/results/${session.attemptId}`, { replace: true });
          return;
        }
        setSaveState('Offline — will retry');
        return;
      }
    }

    try {
      localStorage.removeItem(`examsphere_pending_${session.attemptId}`);
    } catch {
      // Ignore storage errors
    }
    setSaveState('Saved');
  }, [session, navigate]);

  useEffect(() => {
    if (!session) return undefined;
    const initialFlush = setTimeout(() => {
      flushPendingSaves();
    }, 0);
    const onOnline = () => flushPendingSaves();
    const retryTimer = setInterval(() => {
      if (Object.keys(pendingSavesRef.current).length > 0) {
        flushPendingSaves();
      }
    }, 5000);
    window.addEventListener('online', onOnline);
    return () => {
      clearTimeout(initialFlush);
      clearInterval(retryTimer);
      window.removeEventListener('online', onOnline);
    };
  }, [session, flushPendingSaves]);

  const handleSelectOption = async (questionId, option) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
    setSaveState('Saving...');
    try {
      await api.put(`/attempts/${session.attemptId}/answer`, {
        questionId,
        selectedOption: option,
      });
      delete pendingSavesRef.current[String(questionId)];
      try {
        if (Object.keys(pendingSavesRef.current).length === 0) {
          localStorage.removeItem(`examsphere_pending_${session.attemptId}`);
        } else {
          localStorage.setItem(`examsphere_pending_${session.attemptId}`, JSON.stringify(pendingSavesRef.current));
        }
      } catch {
        // Ignore storage errors
      }
      setSaveState('Saved');
    } catch (err) {
      if (err.data?.autoSubmitted) {
        navigate(`/results/${session.attemptId}`, { replace: true });
      } else {
        pendingSavesRef.current[String(questionId)] = option;
        try {
          localStorage.setItem(`examsphere_pending_${session.attemptId}`, JSON.stringify(pendingSavesRef.current));
        } catch {
          // Ignore storage errors
        }
        setSaveState('Offline — will retry');
      }
    }
  };

  const toggleMarkForReview = (questionId) => {
    setMarkedForReview((prev) => {
      const next = { ...prev };
      if (next[questionId]) delete next[questionId];
      else next[questionId] = true;
      try {
        localStorage.setItem(`examsphere_review_${session.attemptId}`, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-rose-500" />
          <h2 className="text-lg font-bold text-slate-900">Cannot Open Exam</h2>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Initializing examination session...
      </div>
    );
  }

  const questions = session.questions;
  if (!questions || questions.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-sm text-slate-600">
        This exam has no questions assigned.
      </div>
    );
  }
  const currentQ = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const isUrgent = remainingSeconds !== null && remainingSeconds <= 120;

  return (
    <div className="min-h-screen bg-slate-100 select-none">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div>
            <h1 className="text-lg font-bold text-slate-900">{session.examTitle}</h1>
            <p className="text-xs text-slate-500">
              Answered {answeredCount} of {questions.length} • Autosave: <span className="font-semibold text-indigo-600">{saveState}</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            {tabWarnings > 0 && (
              <div className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${tabWarnings >= 5 ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Tab Alerts: {tabWarnings}/5</span>
              </div>
            )}

            <div
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-bold ${
                isUrgent ? 'bg-rose-100 text-rose-700' : 'bg-slate-900 text-white'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatCountdown(remainingSeconds ?? 0)}</span>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmit(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Send className="h-4 w-4" />
              <span>Submit</span>
            </button>
          </div>
        </div>
      </header>

      {(warningBanner || cameraBanner) && (
        <div className="mx-auto mt-4 max-w-7xl space-y-2 px-4 sm:px-6">
          {warningBanner && (
            <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900">
              <span>{warningBanner}</span>
              <button type="button" onClick={() => setWarningBanner('')} className="underline">
                Dismiss
              </button>
            </div>
          )}
          {cameraBanner && (
            <div className="flex items-center justify-between rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-900">
              <span>{cameraBanner}</span>
              <button type="button" onClick={() => setCameraBanner('')} className="underline">
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-4">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-3">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="text-sm font-semibold text-indigo-600">
              Question {currentIndex + 1} of {questions.length}
            </span>
            <span className="rounded bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {currentQ.marks} {currentQ.marks === 1 ? 'Mark' : 'Marks'}
            </span>
          </div>

          <p className="text-base font-medium leading-relaxed text-slate-900">{currentQ.text}</p>

          <div className="mt-6 space-y-3">
            {[
              { key: 'A', text: currentQ.optionA },
              { key: 'B', text: currentQ.optionB },
              { key: 'C', text: currentQ.optionC },
              { key: 'D', text: currentQ.optionD },
            ].map((opt) => {
              const selected = answers[currentQ.questionId] === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectOption(currentQ.questionId, opt.key)}
                  className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {opt.key}
                  </span>
                  <span className="text-sm text-slate-800">{opt.text}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Previous</span>
            </button>

            <button
              type="button"
              onClick={() => toggleMarkForReview(currentQ.questionId)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-medium transition ${
                markedForReview[currentQ.questionId]
                  ? 'border-amber-400 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="h-4 w-4" />
              <span>{markedForReview[currentQ.questionId] ? 'Marked for Review' : 'Mark for Review'}</span>
            </button>

            <button
              type="button"
              disabled={currentIndex === questions.length - 1}
              onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-800">Question Palette</h2>
          <p className="mt-1 text-xs text-slate-500">Click any number to jump</p>
          <div className="mt-4 grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const isAnswered = Boolean(answers[q.questionId]);
              const isMarked = Boolean(markedForReview[q.questionId]);
              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={q.questionId}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`flex h-9 w-full items-center justify-center rounded-lg text-xs font-bold transition ${
                    isCurrent
                      ? 'bg-indigo-600 text-white ring-2 ring-indigo-300'
                      : isMarked
                        ? 'bg-amber-100 text-amber-900 border border-amber-400 hover:bg-amber-200'
                        : isAnswered
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <div className="mt-5 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-emerald-100 border border-emerald-300" />
              <span>Answered ({answeredCount})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-amber-100 border border-amber-400" />
              <span>Marked for Review ({Object.keys(markedForReview).length})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-slate-100 border border-slate-300" />
              <span>Unanswered ({questions.length - answeredCount})</span>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Camera className="h-3.5 w-3.5 text-indigo-600" />
                <span>Camera Monitor</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  cameraStatus === 'active'
                    ? 'bg-emerald-100 text-emerald-700'
                    : cameraStatus === 'disconnected' || cameraStatus === 'error'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {cameraStatus === 'active'
                  ? 'Active'
                  : cameraStatus === 'disconnected'
                    ? 'Disconnected'
                    : cameraStatus === 'error'
                      ? 'Unavailable'
                      : cameraStatus === 'unverified'
                        ? 'Not Verified'
                        : 'Starting'}
              </span>
            </div>
            <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
              <video
                ref={cameraVideoRef}
                muted
                playsInline
                className={`h-full w-full object-cover ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
              />
              <canvas
                ref={cameraCanvasRef}
                className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
              />
              {cameraStatus !== 'active' && <VideoOff className="h-5 w-5 text-slate-400" />}
            </div>
            {cameraWarnings > 0 && (
              <p className="mt-1.5 text-[11px] font-medium text-amber-700">
                Camera warnings logged: {cameraWarnings}
              </p>
            )}
          </div>
        </aside>
      </main>

      {confirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center gap-2 text-slate-900">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              <h3 className="text-lg font-bold">Submit Examination?</h3>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              You have answered <strong>{answeredCount}</strong> out of <strong>{questions.length}</strong> questions.
              Once submitted, you cannot change your answers.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Continue Exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Confirm Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
