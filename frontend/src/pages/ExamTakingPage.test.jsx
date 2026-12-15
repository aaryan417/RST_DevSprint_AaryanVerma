import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import * as cameraUtils from '../utils/cameraProctoring';
import ExamTakingPage from './ExamTakingPage';

vi.mock('../api/client', () => ({
  api: {
    post: vi.fn(),
    put: vi.fn(),
    get: vi.fn(),
  },
}));

describe('ExamTakingPage countdown auto-submit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('auto-submits when server-synced deadline expires', async () => {
    const serverNow = new Date('2026-12-15T10:00:00.000Z');
    const deadline = new Date('2026-12-15T10:00:02.000Z');
    vi.setSystemTime(serverNow);

    api.post.mockImplementation((url) => {
      if (url === '/attempts/start/1') {
        return Promise.resolve({
          attemptId: 42,
          examId: 1,
          examTitle: 'Scheduled Exam',
          startedAtUtc: serverNow.toISOString(),
          deadlineUtc: deadline.toISOString(),
          serverNowUtc: serverNow.toISOString(),
          status: 'InProgress',
          tabSwitchCount: 0,
          questions: [
            {
              questionId: 10,
              orderIndex: 1,
              text: 'Sample Question?',
              optionA: 'Opt A',
              optionB: 'Opt B',
              optionC: 'Opt C',
              optionD: 'Opt D',
              marks: 2,
              selectedOption: null,
            },
          ],
        });
      }
      return Promise.resolve({ attemptId: 42 });
    });

    render(
      <MemoryRouter initialEntries={['/exam/1']}>
        <Routes>
          <Route path="/exam/:examId" element={<ExamTakingPage />} />
          <Route path="/results/:attemptId" element={<div>Result Screen</div>} />
        </Routes>
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText('Scheduled Exam')).toBeTruthy();

    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
    });

    expect(api.post).toHaveBeenCalledWith('/attempts/42/submit');
  });

  it('logs FullscreenExit and shows warning without forcing fullscreen again, and exits fullscreen on submit', async () => {
    const serverNow = new Date('2026-12-15T10:00:00.000Z');
    const deadline = new Date('2026-12-15T10:30:00.000Z');
    vi.setSystemTime(serverNow);

    const requestFullscreenSpy = vi.fn();
    const exitFullscreenSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreenSpy,
    });
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exitFullscreenSpy,
    });
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => null,
    });

    api.post.mockImplementation((url) => {
      if (url === '/attempts/start/1') {
        return Promise.resolve({
          attemptId: 42,
          examId: 1,
          examTitle: 'Scheduled Exam',
          startedAtUtc: serverNow.toISOString(),
          deadlineUtc: deadline.toISOString(),
          serverNowUtc: serverNow.toISOString(),
          status: 'InProgress',
          tabSwitchCount: 0,
          questions: [
            {
              questionId: 10,
              orderIndex: 1,
              text: 'Sample Question?',
              optionA: 'Opt A',
              optionB: 'Opt B',
              optionC: 'Opt C',
              optionD: 'Opt D',
              marks: 2,
              selectedOption: null,
            },
          ],
        });
      }
      if (url === '/attempts/42/activity') {
        return Promise.resolve({ tabSwitchCount: 1 });
      }
      return Promise.resolve({ attemptId: 42 });
    });

    render(
      <MemoryRouter initialEntries={['/exam/1']}>
        <Routes>
          <Route path="/exam/:examId" element={<ExamTakingPage />} />
          <Route path="/results/:attemptId" element={<div>Result Screen</div>} />
        </Routes>
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      document.dispatchEvent(new Event('fullscreenchange'));
      await Promise.resolve();
    });

    expect(api.post).toHaveBeenCalledWith('/attempts/42/activity', {
      eventType: 'FullscreenExit',
      details: 'Student exited fullscreen mode.',
    });
    expect(screen.getByText(/FullscreenExit detected and logged/i)).toBeTruthy();
    expect(requestFullscreenSpy).not.toHaveBeenCalled();

    // Now simulate active fullscreen on manual submit
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => document.documentElement,
    });

    await act(async () => {
      screen.getByText('Submit').click();
      await Promise.resolve();
    });
    await act(async () => {
      screen.getByText('Confirm Submit').click();
      await Promise.resolve();
    });

    expect(exitFullscreenSpy).toHaveBeenCalled();
  });

  it('supports Mark for Review toggle and retries failed autosave on network recovery', async () => {
    const serverNow = new Date('2026-12-15T10:00:00.000Z');
    const deadline = new Date('2026-12-15T10:30:00.000Z');
    vi.setSystemTime(serverNow);
    localStorage.clear();

    api.post.mockResolvedValue({
      attemptId: 42,
      examId: 1,
      examTitle: 'Scheduled Exam',
      startedAtUtc: serverNow.toISOString(),
      deadlineUtc: deadline.toISOString(),
      serverNowUtc: serverNow.toISOString(),
      status: 'InProgress',
      tabSwitchCount: 0,
      questions: [
        {
          questionId: 10,
          orderIndex: 1,
          text: 'Sample Question?',
          optionA: 'Opt A',
          optionB: 'Opt B',
          optionC: 'Opt C',
          optionD: 'Opt D',
          marks: 2,
          selectedOption: null,
        },
      ],
    });

    api.put
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockResolvedValueOnce({ savedAtUtc: serverNow.toISOString() });

    render(
      <MemoryRouter initialEntries={['/exam/1']}>
        <Routes>
          <Route path="/exam/:examId" element={<ExamTakingPage />} />
        </Routes>
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });

    // Toggle Mark for Review
    await act(async () => {
      screen.getByText('Mark for Review').click();
      await Promise.resolve();
    });
    expect(screen.getByText('Marked for Review (1)')).toBeTruthy();

    // Select Option B while offline -> queued for retry
    await act(async () => {
      screen.getByText('Opt B').click();
      await Promise.resolve();
    });
    expect(screen.getByText('Offline — will retry')).toBeTruthy();

    // Simulate network coming back online -> flushes queued answer
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await Promise.resolve();
    });
    expect(api.put).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Saved')).toBeTruthy();
  });

  it('sends NoFaceDetected, MultipleFacesDetected, LookingAway, and CameraDisconnected events during exam', async () => {
    const serverNow = new Date('2026-12-15T10:00:00.000Z');
    const deadline = new Date('2026-12-15T10:30:00.000Z');
    vi.setSystemTime(serverNow);
    sessionStorage.setItem('examsphere_cam_consent_1', 'true');

    const mockTrack = { stop: vi.fn(), onended: null };
    const mockStream = { getTracks: () => [mockTrack], getVideoTracks: () => [mockTrack] };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(mockStream) },
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);

    const detectForVideo = vi
      .fn()
      .mockReturnValueOnce({ detections: [] }) // noFaceStreak=1
      .mockReturnValueOnce({ detections: [] }) // noFaceStreak=2 -> NoFaceDetected
      .mockReturnValueOnce({
        detections: [
          { boundingBox: { originX: 50, width: 100 } },
          { boundingBox: { originX: 200, width: 100 } },
        ],
      }) // -> MultipleFacesDetected
      .mockReturnValueOnce({ detections: [{ boundingBox: { originX: 280, width: 40 } }] }) // lookAwayStreak=1 (320 width -> center 300/320 = 0.93)
      .mockReturnValueOnce({ detections: [{ boundingBox: { originX: 280, width: 40 } }] }); // lookAwayStreak=2 -> LookingAway

    vi.spyOn(cameraUtils, 'getFaceDetector').mockResolvedValue({ detectForVideo });
    vi.spyOn(cameraUtils, 'getObjectDetector').mockResolvedValue(null);

    api.put.mockResolvedValue({ cameraStatus: 'Ready', cameraConsentGiven: true });
    api.post.mockImplementation((url) => {
      if (url === '/attempts/start/1') {
        return Promise.resolve({
          attemptId: 42,
          examId: 1,
          examTitle: 'Scheduled Exam',
          startedAtUtc: serverNow.toISOString(),
          deadlineUtc: deadline.toISOString(),
          serverNowUtc: serverNow.toISOString(),
          status: 'InProgress',
          tabSwitchCount: 0,
          questions: [
            {
              questionId: 10,
              orderIndex: 1,
              text: 'Sample Question?',
              optionA: 'Opt A',
              optionB: 'Opt B',
              optionC: 'Opt C',
              optionD: 'Opt D',
              marks: 2,
              selectedOption: null,
            },
          ],
        });
      }
      return Promise.resolve({ proctoringWarningCount: 1 });
    });

    render(
      <MemoryRouter initialEntries={['/exam/1']}>
        <Routes>
          <Route path="/exam/:examId" element={<ExamTakingPage />} />
        </Routes>
      </MemoryRouter>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    const videoEl = document.querySelector('video');
    Object.defineProperty(videoEl, 'readyState', { configurable: true, get: () => 2 });
    Object.defineProperty(videoEl, 'videoWidth', { configurable: true, get: () => 320 });

    for (let i = 0; i < 5; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
    }

    await act(async () => {
      mockTrack.onended();
      await Promise.resolve();
    });

    const postedEvents = api.post.mock.calls
      .filter(([url]) => url === '/attempts/42/activity')
      .map(([, body]) => body.eventType);

    expect(postedEvents).toContain('NoFaceDetected');
    expect(postedEvents).toContain('MultipleFacesDetected');
    expect(postedEvents).toContain('LookingAway');
    expect(postedEvents).toContain('CameraDisconnected');

    sessionStorage.clear();
  });

  it('requires consecutive frames for object detection warnings and auto-submits on 6th tab switch', async () => {
    const serverNow = new Date('2026-12-15T10:00:00.000Z');
    const deadline = new Date('2026-12-15T10:30:00.000Z');
    vi.setSystemTime(serverNow);
    sessionStorage.setItem('examsphere_cam_consent_1', 'true');

    const mockTrack = { stop: vi.fn(), onended: null };
    const mockStream = { getTracks: () => [mockTrack], getVideoTracks: () => [mockTrack] };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(mockStream) },
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);

    vi.spyOn(cameraUtils, 'getFaceDetector').mockResolvedValue({
      detectForVideo: () => ({ detections: [{ boundingBox: { originX: 110, width: 100 } }] }),
    });

    const objDetect = vi
      .fn()
      // Frame 1: single book blip (false positive check -> should NOT emit yet)
      .mockReturnValueOnce({
        detections: [{ categories: [{ categoryName: 'book', score: 0.7 }], boundingBox: { originX: 10, originY: 10, width: 40, height: 40 } }],
      })
      // Frame 2: no objects -> resets book streak
      .mockReturnValueOnce({ detections: [] })
      // Frame 3 & 4: cell phone twice -> emits PhoneDetected
      .mockReturnValueOnce({
        detections: [{ categories: [{ categoryName: 'cell phone', score: 0.85 }], boundingBox: { originX: 20, originY: 20, width: 30, height: 60 } }],
      })
      .mockReturnValueOnce({
        detections: [{ categories: [{ categoryName: 'cell phone', score: 0.88 }], boundingBox: { originX: 20, originY: 20, width: 30, height: 60 } }],
      });
    vi.spyOn(cameraUtils, 'getObjectDetector').mockResolvedValue({ detectForVideo: objDetect });

    api.put.mockResolvedValue({ cameraStatus: 'Ready', cameraConsentGiven: true });
    api.post.mockImplementation((url, body) => {
      if (url === '/attempts/start/1') {
        return Promise.resolve({
          attemptId: 42,
          examId: 1,
          examTitle: 'Scheduled Exam',
          startedAtUtc: serverNow.toISOString(),
          deadlineUtc: deadline.toISOString(),
          serverNowUtc: serverNow.toISOString(),
          status: 'InProgress',
          tabSwitchCount: 5,
          questions: [
            {
              questionId: 10,
              orderIndex: 1,
              text: 'Sample Question?',
              optionA: 'Opt A',
              optionB: 'Opt B',
              optionC: 'Opt C',
              optionD: 'Opt D',
              marks: 2,
              selectedOption: null,
            },
          ],
        });
      }
      if (body?.eventType === 'TabSwitch') {
        return Promise.resolve({ tabSwitchCount: 6, autoSubmitted: true, submissionReason: 'TabSwitchLimitExceeded' });
      }
      return Promise.resolve({ proctoringWarningCount: 1 });
    });

    render(
      <MemoryRouter initialEntries={['/exam/1']}>
        <Routes>
          <Route path="/exam/:examId" element={<ExamTakingPage />} />
          <Route path="/results/:attemptId" element={<div>Result Screen</div>} />
        </Routes>
      </MemoryRouter>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    const videoEl = document.querySelector('video');
    Object.defineProperty(videoEl, 'readyState', { configurable: true, get: () => 2 });
    Object.defineProperty(videoEl, 'videoWidth', { configurable: true, get: () => 320 });

    for (let i = 0; i < 4; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
    }

    const postedEvents = api.post.mock.calls
      .filter(([url]) => url === '/attempts/42/activity')
      .map(([, body]) => body.eventType);

    expect(postedEvents).toContain('PhoneDetected');
    expect(postedEvents).not.toContain('BookDetected');

    // Trigger 6th tab switch -> auto-submits and navigates to /results/42
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });

    expect(screen.getByText('Result Screen')).toBeTruthy();
    sessionStorage.clear();
  });
});
