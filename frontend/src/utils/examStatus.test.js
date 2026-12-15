import { describe, expect, it } from 'vitest';
import { getExamBadge } from './examStatus';

describe('getExamBadge', () => {
  const baseExam = {
    startTimeUtc: '2026-12-15T10:00:00Z',
    endTimeUtc: '2026-12-15T12:00:00Z',
    attemptStatus: null,
  };

  it('shows Upcoming before scheduled start time', () => {
    const now = new Date('2026-12-15T09:30:00Z').getTime();
    expect(getExamBadge(baseExam, now).label).toBe('Upcoming');
  });

  it('shows Available at scheduled start time', () => {
    const now = new Date('2026-12-15T10:00:00Z').getTime();
    expect(getExamBadge(baseExam, now).label).toBe('Available');
  });

  it('shows Window Closed after end time when not attempted', () => {
    const now = new Date('2026-12-15T12:05:00Z').getTime();
    expect(getExamBadge(baseExam, now).label).toBe('Window Closed');
  });

  it('shows In Progress, Submitted, and Auto-Submitted for attempt states', () => {
    const now = new Date('2026-12-15T10:30:00Z').getTime();
    expect(getExamBadge({ ...baseExam, attemptStatus: 'InProgress' }, now).label).toBe('In Progress');
    expect(getExamBadge({ ...baseExam, attemptStatus: 'Submitted' }, now).label).toBe('Submitted');
    expect(getExamBadge({ ...baseExam, attemptStatus: 'AutoSubmitted' }, now).label).toBe('Auto-Submitted');
  });
});
