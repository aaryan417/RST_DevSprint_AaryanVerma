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
});
