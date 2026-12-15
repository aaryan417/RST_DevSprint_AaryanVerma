import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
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
});
