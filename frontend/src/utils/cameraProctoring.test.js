import { describe, expect, it } from 'vitest';
import { analyzeFaceDetections, analyzeObjectDetections, mapCameraError } from './cameraProctoring';

describe('analyzeFaceDetections', () => {
  it('returns no_face when 0 faces are detected', () => {
    expect(analyzeFaceDetections([], 640)).toEqual({
      status: 'no_face',
      faceCount: 0,
      lookingAway: false,
    });
  });

  it('returns ok when 1 centered face is detected', () => {
    const detections = [{ boundingBox: { originX: 220, width: 200 } }];
    expect(analyzeFaceDetections(detections, 640)).toEqual({
      status: 'ok',
      faceCount: 1,
      lookingAway: false,
    });
  });

  it('returns looking_away when 1 face is far off-center', () => {
    const detections = [{ boundingBox: { originX: 540, width: 80 } }];
    expect(analyzeFaceDetections(detections, 640)).toEqual({
      status: 'looking_away',
      faceCount: 1,
      lookingAway: true,
    });
  });

  it('returns multiple_faces when 2 or more faces are detected', () => {
    const detections = [
      { boundingBox: { originX: 100, width: 100 } },
      { boundingBox: { originX: 400, width: 100 } },
    ];
    expect(analyzeFaceDetections(detections, 640)).toEqual({
      status: 'multiple_faces',
      faceCount: 2,
      lookingAway: false,
    });
  });
});

describe('mapCameraError', () => {
  it('maps permission denied and missing camera errors clearly', () => {
    expect(mapCameraError({ name: 'NotAllowedError' }).code).toBe('permission_denied');
    expect(mapCameraError({ name: 'NotFoundError' }).code).toBe('unavailable');
  });
});

describe('analyzeObjectDetections', () => {
  it('detects prohibited objects above confidence threshold and ignores false positives', () => {
    const detections = [
      { categories: [{ categoryName: 'cell phone', score: 0.81 }], boundingBox: { originX: 10, originY: 10, width: 40, height: 80 } },
      { categories: [{ categoryName: 'book', score: 0.65 }], boundingBox: { originX: 80, originY: 20, width: 60, height: 60 } },
      { categories: [{ categoryName: 'laptop', score: 0.35 }], boundingBox: { originX: 120, originY: 30, width: 90, height: 70 } },
      { categories: [{ categoryName: 'chair', score: 0.92 }], boundingBox: { originX: 0, originY: 0, width: 100, height: 100 } },
    ];

    const result = analyzeObjectDetections(detections, 0.5);
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.eventType)).toEqual(['PhoneDetected', 'BookDetected']);
  });
});
