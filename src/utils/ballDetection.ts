/**
 * Ball-at-address detection for the AR tracer anchor.
 *
 * Pose landmarks know where the golfer is, not where the ball is — the
 * tracer previously anchored to the feet midpoint, which can be ~0.5m from
 * the tee. This module identifies the actual ball on an address frame with
 * MediaPipe's ObjectDetector (same tasks-vision stack as pose), constrained
 * to ball-like detections near the feet. When nothing plausible is found it
 * returns null and the caller falls back to the feet anchor, labelled as an
 * estimate in the UI — never silently presented as a tracked ball.
 *
 * Post-impact the ball leaves at ~8ft/frame even at 30fps and is motion-
 * blurred/sub-pixel within a few frames on wide shots, so flight beyond the
 * first tracked frames remains simulated (the tracer extension is labelled
 * as such). Detecting the address ball still fixes the launch point, which
 * is where a wrong anchor is most visible.
 */

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';
const BALL_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/latest/efficientdet_lite0.tflite';

export interface BallDetectionLike {
  categoryName: string;
  score: number;
  /** Bounding box in image pixels. */
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export interface BallAnchor {
  /** Centre of the ball, as fractions of frame width/height. */
  x: number;
  y: number;
  source: 'detected' | 'feet' | 'shaft' | 'manual';
  confidence?: number;
}

/**
 * Pick the most plausible ball detection near the feet anchor.
 * `feet` and returned centres are frame fractions (0–1).
 */
export function pickBallDetection(
  detections: BallDetectionLike[],
  frameWidth: number,
  frameHeight: number,
  feet: { x: number; y: number },
): { x: number; y: number; confidence: number } | null {
  if (frameWidth <= 0 || frameHeight <= 0) return null;
  let best: { x: number; y: number; confidence: number; rank: number } | null = null;
  for (const d of detections) {
    if (!/ball/i.test(d.categoryName)) continue;
    const cx = (d.originX + d.width / 2) / frameWidth;
    const cy = (d.originY + d.height / 2) / frameHeight;
    // At address the ball sits on the ground near the feet: lower frame,
    // not a huge box (a person mislabelled as a ball), within reach.
    if (cy < 0.35) continue;
    if (d.width / frameWidth > 0.2 || d.height / frameHeight > 0.2) continue;
    const dist = Math.hypot(cx - feet.x, cy - feet.y);
    // 0.55 not 0.4: on side-view driver address the ball/clubhead can sit
    // ~0.5 frame-width from the ankles midpoint (2026-12-20 V2 evidence).
    if (dist > 0.55) continue;
    const rank = d.score - dist * 0.6;
    if (!best || rank > best.rank) best = { x: cx, y: cy, confidence: d.score, rank };
  }
  return best ? { x: best.x, y: best.y, confidence: best.confidence } : null;
}

const seekTo = (video: HTMLVideoElement, timeSec: number) =>
  new Promise<void>((resolve, reject) => {
    const done = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error('Ball-detection seek failed'));
    };
    const cleanup = () => {
      video.removeEventListener('seeked', done);
      video.removeEventListener('error', fail);
    };
    video.addEventListener('seeked', done, { once: true });
    video.addEventListener('error', fail, { once: true });
    video.currentTime = timeSec;
  });

/**
 * Detect the ball on the address frame of an uploaded video.
 * Seeks the (paused/restored after) element; fail-open returns null.
 */
export async function detectBallAtAddress(
  video: HTMLVideoElement,
  addressTimeSec: number,
  feet: { x: number; y: number },
): Promise<BallAnchor | null> {
  const wasPlaying = !video.paused;
  const restoreTime = video.currentTime;
  try {
    if (wasPlaying) video.pause();
    await seekTo(video, Math.max(0, addressTimeSec));
    const { ObjectDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
    const vision = await FilesetResolver.forVisionTasks(WASM_URL);
    const detector = await ObjectDetector.createFromOptions(vision, {
      baseOptions: { modelAssetPath: BALL_MODEL_URL, delegate: 'CPU' },
      runningMode: 'IMAGE',
      scoreThreshold: 0.25,
      maxResults: 10,
    });
    try {
      const result = detector.detect(video);
      const detections: BallDetectionLike[] = (result.detections ?? []).flatMap((det) =>
        (det.categories ?? []).map((c) => ({
          categoryName: c.categoryName,
          score: c.score,
          originX: det.boundingBox?.originX ?? 0,
          originY: det.boundingBox?.originY ?? 0,
          width: det.boundingBox?.width ?? 0,
          height: det.boundingBox?.height ?? 0,
        })),
      );
      const picked = pickBallDetection(detections, video.videoWidth, video.videoHeight, feet);
      return picked ? { x: picked.x, y: picked.y, source: 'detected', confidence: picked.confidence } : null;
    } finally {
      detector.close();
    }
  } catch {
    return null;
  } finally {
    try {
      await seekTo(video, restoreTime);
      if (wasPlaying) void video.play().catch(() => undefined);
    } catch {
      /* element may be gone; nothing to restore */
    }
  }
}
