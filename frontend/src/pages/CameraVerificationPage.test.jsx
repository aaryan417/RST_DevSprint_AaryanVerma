import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import * as cameraUtils from '../utils/cameraProctoring';
import CameraVerificationPage from './CameraVerificationPage';

describe('CameraVerificationPage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.setItem(
      'examsphere_user',
      JSON.stringify({ id: 3, fullName: 'Student', email: 'st@test.com', role: 'Student' })
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('requires consent and verifies a single face before enabling Start Exam', async () => {
    const mockTrack = { stop: vi.fn(), onended: null };
    const mockStream = { getTracks: () => [mockTrack], getVideoTracks: () => [mockTrack] };

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(mockStream) },
    });

    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(cameraUtils, 'getFaceDetector').mockResolvedValue({
      detectForVideo: () => ({
        detections: [{ boundingBox: { originX: 220, width: 200 } }],
      }),
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/exam/1/verify']}>
          <Routes>
            <Route path="/exam/:examId/verify" element={<CameraVerificationPage />} />
            <Route path="/exam/:examId" element={<div>Exam Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    const enableBtn = screen.getByRole('button', { name: /Enable Camera & Verify/i });
    const startBtn = screen.getByRole('button', { name: /Start Exam/i });
    expect(enableBtn.disabled).toBe(true);
    expect(startBtn.disabled).toBe(true);

    // Grant consent
    fireEvent.click(screen.getByRole('checkbox'));
    expect(enableBtn.disabled).toBe(false);

    // Enable camera
    await act(async () => {
      fireEvent.click(enableBtn);
      await Promise.resolve();
    });

    // Simulate video readyState >= 2 and advance detection interval
    const videoEl = document.querySelector('video');
    Object.defineProperty(videoEl, 'readyState', { configurable: true, get: () => 2 });
    Object.defineProperty(videoEl, 'videoWidth', { configurable: true, get: () => 640 });

    await act(async () => {
      vi.advanceTimersByTime(800);
      await Promise.resolve();
    });

    expect(screen.getByText('Single face verified')).toBeTruthy();
    expect(startBtn.disabled).toBe(false);

    // Simulate camera disconnect
    await act(async () => {
      mockTrack.onended();
      await Promise.resolve();
    });
    expect(screen.getByText(/Camera was disconnected/i)).toBeTruthy();
    expect(startBtn.disabled).toBe(true);
  });

  it('shows clear error when camera permission is denied', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue({ name: 'NotAllowedError' }),
      },
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/exam/1/verify']}>
          <Routes>
            <Route path="/exam/:examId/verify" element={<CameraVerificationPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enable Camera & Verify/i }));
      await Promise.resolve();
    });

    expect(screen.getByText(/Camera permission was denied/i)).toBeTruthy();
  });
});
