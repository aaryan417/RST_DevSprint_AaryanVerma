import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Camera, CheckCircle2, ShieldAlert, VideoOff } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import {
  analyzeFaceDetections,
  getFaceDetector,
  mapCameraError,
  stopMediaStream,
} from '../utils/cameraProctoring';

export default function CameraVerificationPage() {
  const { examId } = useParams();
  const navigate = useNavigate();

  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [consentGiven, setConsentGiven] = useState(false);
  const [cameraState, setCameraState] = useState('idle'); // idle | starting | active | disconnected | error
  const [faceStatus, setFaceStatus] = useState('waiting'); // waiting | ok | no_face | multiple_faces | looking_away
  const [faceCount, setFaceCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [detectorReady, setDetectorReady] = useState(false);

  useEffect(() => {
    return () => {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (cameraState !== 'active') return undefined;

    let cancelled = false;
    let timer = null;

    async function startDetectionLoop() {
      try {
        const detector = await getFaceDetector();
        if (cancelled) return;
        setDetectorReady(true);

        timer = setInterval(() => {
          const video = videoRef.current;
          if (!video || video.readyState < 2) return;
          try {
            const res = detector.detectForVideo(video, performance.now());
            const analysis = analyzeFaceDetections(res?.detections || [], video.videoWidth || 640);
            if (!cancelled) {
              setFaceCount(analysis.faceCount);
              setFaceStatus(analysis.status);
            }
          } catch {
            // Ignore transient frame errors
          }
        }, 700);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err?.message || 'Face detection model failed to load.');
          setCameraState('error');
        }
      }
    }

    startDetectionLoop();

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [cameraState]);

  const handleEnableCamera = async () => {
    if (!consentGiven) return;
    setErrorMsg('');
    setCameraState('starting');

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Camera API (getUserMedia) is not supported in this browser.');
      setCameraState('error');
      return;
    }

    stopMediaStream(streamRef.current);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });

      streamRef.current = stream;
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => {
          setCameraState('disconnected');
          setFaceStatus('waiting');
          setFaceCount(0);
          setErrorMsg('Camera was disconnected. Please reconnect and verify again.');
        };
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      setCameraState('active');
    } catch (err) {
      const mapped = mapCameraError(err);
      setErrorMsg(mapped.message);
      setCameraState('error');
    }
  };

  const isVerified = consentGiven && cameraState === 'active' && detectorReady && faceCount === 1;

  const handleProceedToExam = async () => {
    if (!isVerified) return;
    try {
      sessionStorage.setItem(`examsphere_cam_consent_${examId}`, 'true');
    } catch {
      // Ignore storage errors
    }

    stopMediaStream(streamRef.current);
    streamRef.current = null;

    if (document.documentElement?.requestFullscreen && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // Proceed even if browser blocks fullscreen
      }
    }

    navigate(`/exam/${examId}`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link to="/student" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Examinations</span>
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Pre-Exam Camera Verification</h1>
              <p className="text-sm text-slate-500">
                Verify your webcam and ensure only one face is clearly visible before starting.
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs leading-relaxed text-indigo-950">
            <p className="font-semibold">Camera Privacy Disclosure</p>
            <p className="mt-1">
              ExamSphere runs face-presence detection locally in your browser during this exam.
              <strong> No video or images are recorded, stored, or streamed.</strong> Only proctoring
              status and timestamped warnings (such as no face, multiple faces, or camera disconnection)
              are logged for your examiner.
            </p>
          </div>

          <label className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            <span>I consent to local camera proctoring for this examination session.</span>
          </label>

          {errorMsg && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
              <video
                ref={videoRef}
                muted
                playsInline
                className={`h-full w-full object-cover ${cameraState === 'active' ? 'block' : 'hidden'}`}
              />
              {cameraState !== 'active' && (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <VideoOff className="h-8 w-8" />
                  <span className="text-xs">Camera preview inactive</span>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-slate-800">Readiness Checklist</h2>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2">
                    {consentGiven ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-slate-400" />
                    )}
                    <span>Privacy consent granted</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {cameraState === 'active' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-slate-400" />
                    )}
                    <span>Camera stream active</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {faceCount === 1 && detectorReady ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                    )}
                    <span>
                      {cameraState !== 'active'
                        ? 'Waiting for camera'
                        : !detectorReady
                          ? 'Loading face detector...'
                          : faceStatus === 'no_face'
                            ? 'No face detected — look at the camera'
                            : faceStatus === 'multiple_faces'
                              ? `Multiple faces detected (${faceCount}) — only 1 allowed`
                              : faceStatus === 'looking_away'
                                ? 'Center your face in the frame'
                                : 'Single face verified'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  disabled={!consentGiven || cameraState === 'starting'}
                  onClick={handleEnableCamera}
                  className="w-full rounded-lg border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                >
                  {cameraState === 'starting'
                    ? 'Requesting Camera...'
                    : cameraState === 'active'
                      ? 'Restart Camera'
                      : 'Enable Camera & Verify'}
                </button>

                <button
                  type="button"
                  disabled={!isVerified}
                  onClick={handleProceedToExam}
                  className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Start Exam
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
