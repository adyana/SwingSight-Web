import { useCallback, useRef, useState } from 'react';
import type { AnalysisQuality, PoseFrame, PosePoint, SwingAnalysisResult, SwingPerspective, VideoSource } from '../types/swingAnalysis';
import { SAMPLE_FPS, average, detectPhases, calculateMetrics, computeQualityScore } from '../utils/poseAnalysisUtils';
import { assessImageStats, buildPreflightVerdict, estimateGolferHeightFraction, type PreflightVerdict } from '../utils/preflight';

// Pinned to the exact @mediapipe/tasks-vision version in package.json —
// loading `@latest` wasm against a different JS API version breaks silently.
// Keep this version in sync with the dependency.
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
const PREFLIGHT_SAMPLES = 10;

const waitForSeek = (video: HTMLVideoElement) =>
  new Promise<void>((resolve, reject) => {
    const complete = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('Unable to decode the selected video frame.')); };
    const cleanup = () => { video.removeEventListener('seeked', complete); video.removeEventListener('error', fail); };
    video.addEventListener('seeked', complete, { once: true });
    video.addEventListener('error', fail, { once: true });
  });
const round = (value: number | null, precision = 1): number | null =>
  value === null ? null : Number(value.toFixed(precision));

type RvfcVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: { mediaTime: number }) => void,
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

async function loadVideoLandmarker() {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const vision = await FilesetResolver.forVisionTasks(WASM_URL);
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

export function useVideoPoseAnalysis() {
  const [progress, setProgress] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isPreflighting, setIsPreflighting] = useState(false);
  const cancelRef = useRef(false);
  const cancel = useCallback(() => { cancelRef.current = true; }, []);

  /**
   * Playback capture (L1): play the trimmed range at 1.5-3.5x and detect
   * on presented frames via requestVideoFrameCallback, throttled to the
   * SAMPLE_FPS grid. Profiling showed per-frame seeking dominated wall
   * time (seek ~190-240ms/frame headless vs detect ~90-110ms with VIDEO
   * tracking), so eliminating seeks is the main speedup. Detection stays
   * on the main thread in VIDEO mode: its tracking ROI is what makes
   * per-frame detection cheap, and a Worker would force IMAGE mode
   * full-frame inference (measured slower, with weaker visibility).
   * While the synchronous detect blocks, playback continues on the
   * compositor and mediaTime advances — attempts land on the latest
   * presented frame, so fast machines get near-grid density and slow
   * ones get a coarser but valid irregular sample (timestamps are the
   * actual presented mediaTime, which phase detection handles).
   * Returns null when nothing was captured (caller falls back to seeking).
   */
  const captureFramesByPlayback = useCallback(async (
    video: HTMLVideoElement,
    trimStartSec: number,
    trimEndSec: number,
  ): Promise<{ poseFrames: PoseFrame[]; sampledFrames: number } | null> => {
    const rvfcVideo = video as RvfcVideo;
    if (typeof rvfcVideo.requestVideoFrameCallback !== 'function') return null;
    const duration = trimEndSec - trimStartSec;
    const gridTotal = Math.max(1, Math.ceil(duration * SAMPLE_FPS));
    const landmarker = await loadVideoLandmarker();
    const poseFrames: PoseFrame[] = [];
    let attempts = 0;
    try {
      video.currentTime = trimStartSec;
      await waitForSeek(video);
      if (cancelRef.current) throw new DOMException('Analysis cancelled.', 'AbortError');
      const rate = duration <= 6 ? 1.25 : duration <= 20 ? 1.75 : 2.5;
      video.playbackRate = rate;
      await video.play();

      let lastAttemptMediaTime = -Infinity;
      let lastCallbackAt = performance.now();
      let rafId = 0;
      await new Promise<void>((resolve, reject) => {
        let finished = false;
        const finish = (error?: Error) => {
          if (finished) return;
          finished = true;
          window.clearInterval(watchdog);
          if (rafId && rvfcVideo.cancelVideoFrameCallback) rvfcVideo.cancelVideoFrameCallback(rafId);
          if (error) reject(error); else resolve();
        };
        const watchdog = window.setInterval(() => {
          if (performance.now() - lastCallbackAt > 10000) {
            // Stall (e.g. headless compositor not painting): keep any
            // substantial partial capture instead of discarding it.
            if (attempts >= 20) finish();
            else finish(new Error('Playback capture stalled.'));
          }
        }, 1000);
        const schedule = () => {
          rafId = rvfcVideo.requestVideoFrameCallback!((_now, metadata) => {
            lastCallbackAt = performance.now();
            if (cancelRef.current) {
              finish(new DOMException('Analysis cancelled.', 'AbortError'));
              return;
            }
            const mediaTime = metadata.mediaTime;
            if (mediaTime >= trimEndSec - 1e-3) {
              finish();
              return;
            }
            if (mediaTime - lastAttemptMediaTime >= 1 / SAMPLE_FPS - 0.005) {
              lastAttemptMediaTime = mediaTime;
              attempts += 1;
              try {
                const landmarks = landmarker.detectForVideo(video, Math.round(mediaTime * 1000)).landmarks[0];
                if (landmarks?.length) {
                  const points: PosePoint[] = landmarks.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? 0 }));
                  poseFrames.push({ timeSec: mediaTime, landmarks: points, confidence: average(points.map((p) => p.visibility)) ?? 0 });
                }
              } catch {
                // A single failed frame must not abort the whole capture.
              }
              setProgress(Math.min(1, attempts / gridTotal));
            }
            schedule();
          });
        };
        schedule();
      });
      if (attempts === 0) return null;
      return { poseFrames, sampledFrames: attempts };
    } finally {
      video.pause();
      video.playbackRate = 1;
      landmarker.close();
    }
  }, []);

  /** Legacy seek-based capture (VIDEO mode tracking). Fallback path. */
  const captureFramesBySeeking = useCallback(async (
    video: HTMLVideoElement,
    trimStartSec: number,
    trimEndSec: number,
    onProgress: (fraction: number) => void,
  ): Promise<{ poseFrames: PoseFrame[]; sampledFrames: number }> => {
    const landmarker = await loadVideoLandmarker();
    try {
      const duration = Math.max(0.01, trimEndSec - trimStartSec);
      const totalFrames = Math.max(1, Math.ceil(duration * SAMPLE_FPS));
      const poseFrames: PoseFrame[] = [];
      for (let index = 0; index <= totalFrames; index += 1) {
        if (cancelRef.current) throw new DOMException('Analysis cancelled.', 'AbortError');
        const targetTime = Math.min(trimEndSec, trimStartSec + index / SAMPLE_FPS);
        video.currentTime = targetTime;
        await waitForSeek(video);
        const landmarks = landmarker.detectForVideo(video, Math.round(targetTime * 1000)).landmarks[0];
        if (landmarks?.length) {
          const points: PosePoint[] = landmarks.map((point) => ({ x: point.x, y: point.y, z: point.z, visibility: point.visibility ?? 0 }));
          poseFrames.push({ timeSec: targetTime, landmarks: points, confidence: average(points.map((point) => point.visibility)) ?? 0 });
        }
        onProgress((index + 1) / (totalFrames + 1));
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
      return { poseFrames, sampledFrames: totalFrames + 1 };
    } finally {
      landmarker.close();
    }
  }, []);

  const analyze = useCallback(async ({ video, source, perspective, trimStartSec, trimEndSec, sourceFps, subjectHeightFraction }: {
    video: HTMLVideoElement;
    source: VideoSource;
    perspective: SwingPerspective;
    trimStartSec: number;
    trimEndSec: number;
    /** Source footage rate for slow-motion labelling (optional, user-set). */
    sourceFps?: number;
    /** Preflight golfer height fraction (0–1), when available — caps quality score. */
    subjectHeightFraction?: number | null;
  }): Promise<SwingAnalysisResult> => {
    cancelRef.current = false; setProgress(0); setIsAnalyzing(true);
    try {
      let captured: { poseFrames: PoseFrame[]; sampledFrames: number } | null = null;
      try {
        captured = await captureFramesByPlayback(video, trimStartSec, trimEndSec);
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError' || cancelRef.current) throw error;
        captured = null; // playback capture failed before/during start: seek fallback
      }
      if (!captured) {
        captured = await captureFramesBySeeking(video, trimStartSec, trimEndSec, setProgress);
      }
      const { poseFrames, sampledFrames } = captured;
      const duration = Math.max(0.01, trimEndSec - trimStartSec);
      const phases = detectPhases(poseFrames, trimEndSec);
      const detectionRate = sampledFrames > 0 ? poseFrames.length / sampledFrames : 0;
      const averageLandmarkConfidence = average(poseFrames.map((frame) => frame.confidence)) ?? 0;
      const messages: string[] = [];
      if (detectionRate < 0.7) messages.push('Pose was not found in enough sampled frames. Improve lighting and keep the full body in view.');
      if (averageLandmarkConfidence < 0.65) messages.push('Landmark confidence is limited; treat phase and metric outputs as low-confidence estimates.');
      if (phases.length < 4) messages.push('Swing phases could not be estimated. Trim to one visible swing and try again.');
      if (!messages.length) messages.push('Pose coverage is suitable for exploratory 2D swing estimates.');
      const quality: AnalysisQuality = {
        score: computeQualityScore(detectionRate, averageLandmarkConfidence, subjectHeightFraction),
        poseDetectionRate: round(detectionRate * 100) ?? 0,
        averageLandmarkConfidence: round(averageLandmarkConfidence * 100) ?? 0,
        sampledFrames,
        detectedFrames: poseFrames.length,
        messages,
      };
      return {
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        source,
        perspective,
        durationSec: round(duration, 2) ?? duration,
        trimStartSec,
        trimEndSec,
        poseFrames,
        phases,
        metrics: calculateMetrics(poseFrames, phases),
        quality,
        ...(sourceFps && sourceFps > 0 ? { sourceFps } : {}),
      };
    } finally {
      setIsAnalyzing(false); setProgress(0);
    }
  }, [captureFramesByPlayback, captureFramesBySeeking]);

  /**
   * Fast framing/exposure check before full analysis (L1 preflight).
   * Samples a handful of frames with a short-lived IMAGE-mode landmarker.
   * Fail-open: any error returns null and the caller proceeds to analyse.
   */
  const preflight = useCallback(async ({ video, trimStartSec, trimEndSec }: {
    video: HTMLVideoElement;
    trimStartSec: number;
    trimEndSec: number;
  }): Promise<PreflightVerdict | null> => {
    setIsPreflighting(true);
    let landmarker: import('@mediapipe/tasks-vision').PoseLandmarker | null = null;
    try {
      const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
        runningMode: 'IMAGE',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
      });
      const canvas = document.createElement('canvas');
      const width = 320;
      const height = Math.max(1, Math.round(width * (video.videoHeight || 1) / (video.videoWidth || 1)));
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;

      const poseFrames: PoseFrame[] = [];
      const luminances: number[] = [];
      const blurs: number[] = [];
      for (let i = 0; i < PREFLIGHT_SAMPLES; i++) {
        if (cancelRef.current) return null;
        const t = trimStartSec + ((trimEndSec - trimStartSec) * i) / PREFLIGHT_SAMPLES;
        video.currentTime = Math.min(t, trimEndSec);
        await waitForSeek(video);
        ctx.drawImage(video, 0, 0, width, height);
        const stats = assessImageStats(ctx.getImageData(0, 0, width, height).data, width, height);
        luminances.push(stats.meanLuminance);
        blurs.push(stats.blurVariance);
        const points = landmarker.detect(canvas).landmarks[0];
        if (points?.length) {
          const mapped: PosePoint[] = points.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? 0 }));
          poseFrames.push({ timeSec: t, landmarks: mapped, confidence: average(mapped.map((p) => p.visibility)) ?? 0 });
        }
      }
      const sortedBlurs = [...blurs].sort((a, b) => a - b);
      return buildPreflightVerdict({
        heightFraction: estimateGolferHeightFraction(poseFrames),
        meanLuminance: average(luminances) ?? 0,
        blurVariance: sortedBlurs[Math.floor(sortedBlurs.length / 2)] ?? 0,
        framesWithPose: poseFrames.length,
        framesSampled: PREFLIGHT_SAMPLES,
      });
    } catch {
      return null;
    } finally {
      landmarker?.close();
      setIsPreflighting(false);
    }
  }, []);

  return { analyze, preflight, cancel, isAnalyzing, isPreflighting, progress };
}
