import { FaceDetector, FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision';

let detectorPromise = null;
let objectDetectorPromise = null;

export async function getFaceDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );
      return FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.5,
      });
    })().catch((err) => {
      detectorPromise = null;
      throw err;
    });
  }
  return detectorPromise;
}

export async function getObjectDetector() {
  if (!objectDetectorPromise) {
    objectDetectorPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );
      return ObjectDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite',
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        scoreThreshold: 0.45,
        maxResults: 5,
      });
    })().catch((err) => {
      objectDetectorPromise = null;
      throw err;
    });
  }
  return objectDetectorPromise;
}

const PROHIBITED_OBJECT_MAP = {
  'cell phone': 'PhoneDetected',
  book: 'BookDetected',
  laptop: 'LaptopDetected',
};

export function analyzeObjectDetections(detections, minConfidence = 0.5) {
  if (!detections || detections.length === 0) {
    return [];
  }

  const prohibited = [];
  for (const det of detections) {
    const topCategory = det?.categories?.[0];
    const name = topCategory?.categoryName?.toLowerCase();
    const score = topCategory?.score ?? 0;
    const eventType = name ? PROHIBITED_OBJECT_MAP[name] : undefined;

    if (eventType && score >= minConfidence) {
      prohibited.push({
        category: name,
        eventType,
        score,
        boundingBox: det.boundingBox || null,
      });
    }
  }
  return prohibited;
}

export function drawDetectionBoxes(canvas, video, items) {
  if (!canvas || !video) return;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;

  const width = video.videoWidth || canvas.width || 320;
  const height = video.videoHeight || canvas.height || 240;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  ctx.clearRect(0, 0, width, height);
  if (!items || items.length === 0) return;

  ctx.lineWidth = 2;
  ctx.font = 'bold 12px sans-serif';

  for (const item of items) {
    const box = item.boundingBox;
    if (!box) continue;
    ctx.strokeStyle = '#ef4444';
    ctx.strokeRect(box.originX, box.originY, box.width, box.height);

    const label = `${item.category} ${Math.round(item.score * 100)}%`;
    const textWidth = ctx.measureText(label).width + 8;
    const labelY = Math.max(14, box.originY);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(box.originX, labelY - 14, textWidth, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, box.originX + 4, labelY - 2);
  }
}

export function analyzeFaceDetections(detections, frameWidth = 640) {
  if (!detections || detections.length === 0) {
    return { status: 'no_face', faceCount: 0, lookingAway: false };
  }
  if (detections.length > 1) {
    return { status: 'multiple_faces', faceCount: detections.length, lookingAway: false };
  }

  const box = detections[0]?.boundingBox;
  if (box && frameWidth > 0) {
    const centerX = (box.originX + box.width / 2) / frameWidth;
    if (centerX < 0.2 || centerX > 0.8) {
      return { status: 'looking_away', faceCount: 1, lookingAway: true };
    }
  }

  return { status: 'ok', faceCount: 1, lookingAway: false };
}

export function stopMediaStream(stream) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors
    }
  }
}

export function mapCameraError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: 'permission_denied',
      message: 'Camera permission was denied. Please allow camera access in your browser settings and retry.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'unavailable',
      message: 'No camera device was found. Please connect a webcam and retry.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'in_use',
      message: 'Camera is currently in use by another application. Close it and retry.',
    };
  }
  return {
    code: 'error',
    message: err?.message || 'Unable to access camera.',
  };
}
