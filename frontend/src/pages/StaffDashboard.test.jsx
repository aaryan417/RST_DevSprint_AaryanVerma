import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import StaffDashboard from './StaffDashboard';

vi.mock('../api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
  },
}));

describe('StaffDashboard Proctoring access', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('allows Examiner to open Proctoring tab, view camera/tab warnings, logs, and save review', async () => {
    localStorage.setItem(
      'examsphere_user',
      JSON.stringify({ id: 2, fullName: 'Examiner One', email: 'ex1@test.com', role: 'Examiner' })
    );

    api.get.mockImplementation((url) => {
      if (url === '/stats') {
        return Promise.resolve({
          totalExams: 1,
          publishedExams: 1,
          totalQuestions: 5,
          totalSubjects: 1,
          totalAttempts: 1,
          completedAttempts: 0,
          passedAttempts: 0,
          avgPercentage: 0,
          flaggedAttempts: 1,
          myCreatedExams: 1,
          myAssignedStudents: 1,
          myExamAttempts: 1,
          myCompletedAttempts: 0,
        });
      }
      if (url === '/subjects') return Promise.resolve([{ id: 1, name: 'CS', code: 'CS101' }]);
      if (url === '/questions') return Promise.resolve([]);
      if (url === '/exams') {
        return Promise.resolve([
          {
            id: 10,
            title: 'Examiner One Exam',
            subjectId: 1,
            subjectName: 'CS',
            durationMinutes: 30,
            startTimeUtc: '2026-12-15T10:00:00Z',
            endTimeUtc: '2026-12-15T12:00:00Z',
            totalMarks: 10,
            passingMarks: 4,
            isPublished: true,
            resultsPublished: false,
            questionCount: 5,
            assignedStudentCount: 1,
            attemptCount: 1,
          },
        ]);
      }
      if (url === '/auth/students') return Promise.resolve([]);
      if (url === '/attempts/exam/10/monitor') {
        return Promise.resolve([
          {
            attemptId: 99,
            studentId: 3,
            studentName: 'Student A',
            studentEmail: 'stu@test.com',
            status: 'InProgress',
            cameraStatus: 'Ready',
            proctoringWarningCount: 2,
            tabSwitchCount: 1,
            proctoringReviewStatus: 'Pending',
            proctoringReviewNotes: '',
            activityCount: 3,
            submissionReason: '',
          },
        ]);
      }
      if (url === '/attempts/99/activities') {
        return Promise.resolve([
          {
            id: 1,
            eventType: 'PhoneDetected',
            details: 'Detected cell phone 85%',
            severity: 'Warning',
            timestampUtc: '2026-12-15T10:05:00Z',
          },
        ]);
      }
      return Promise.resolve([]);
    });
    api.put.mockResolvedValue({ proctoringReviewStatus: 'Flagged', proctoringReviewNotes: 'Reviewed' });

    render(
      <AuthProvider>
        <MemoryRouter>
          <StaffDashboard />
        </MemoryRouter>
      </AuthProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryByRole('button', { name: /^Users$/i })).toBeNull();
    const proctoringTab = screen.getByRole('button', { name: /Proctoring/i });

    await act(async () => {
      fireEvent.click(proctoringTab);
      await Promise.resolve();
    });

    expect(screen.getByText('Student A')).toBeTruthy();
    expect(screen.getByText('Ready')).toBeTruthy();
    expect(screen.getByText('2 camera')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Logs \(3\)/i }));
      await Promise.resolve();
    });
    expect(screen.getByText(/PhoneDetected/i)).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));
      await Promise.resolve();
    });
    expect(api.put).toHaveBeenCalledWith('/attempts/99/proctoring-review', {
      reviewStatus: 'Pending',
      notes: '',
    });
  });

  it('retains Users tab and all-exam visibility for Admin', async () => {
    localStorage.setItem(
      'examsphere_user',
      JSON.stringify({ id: 1, fullName: 'Admin', email: 'admin@test.com', role: 'Admin' })
    );

    api.get.mockResolvedValue([]);

    render(
      <AuthProvider>
        <MemoryRouter>
          <StaffDashboard />
        </MemoryRouter>
      </AuthProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByRole('button', { name: /^Users$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Proctoring/i })).toBeTruthy();
  });
});
