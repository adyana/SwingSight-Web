import { useCallback, useRef, useState } from 'react';
import type { AnalysisQuality, PoseFrame, SwingAnalysisResult, SwingPerspective, VideoSource } from '../types/swingAnalysis';
import { SAMPLE_FPS, average, detectPhases, calculateMetrics, computeQualityScore } from '../utils/poseAnalysisUtils';

// Pinned to the exact @mediapipe/tasks-vision version in package.json —
// loading `@latest` wasm against a different JS API version breaks silently.
// Keep this version in sync with the dependency.
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';

const waitForSeek = (video: HTMLVideoElement) =>
  new Promise<void>((resolve, reject) => {
    const complete = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('Unable to decode the selected video frame.')); };
    const cleanup = () => { video.removeEventListener('seeked', complete); video.removeEventListener('error', fail); };
    video.addEventListener('seeked', complete, { once: true });
    video.addEventListener('error', fail, { once: true });
  });
const round = (value: number | null, precision = 1) => value === null ? null : Number(value.toFixed(precision));

type PosePoint = { x: number; y: number; z: number; visibility: number };

export function useVideoPoseAnalysis() {
  const [progress, setProgress] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const cancelRef = useRef(false);
  const cancel = useCallback(() => { cancelRef.current = true; }, []);

  const analyze = useCallback(async ({ video, source, perspective, trimStartSec, trimEndSec }: { video: HTMLVideoElement; source: VideoSource; perspective: SwingPerspective; trimStartSec: number; trimEndSec: number; }): Promise<SwingAnalysisResult> => {
    cancelRef.current = false; setProgress(0); setIsAnalyzing(true);
    let landmarker: import('@mediapipe/tasks-vision').PoseLandmarker | null = null;
    try {
      const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      landmarker = await PoseLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
      const duration = Math.max(0.01, trimEndSec - trimStartSec); const totalFrames = Math.max(1, Math.ceil(duration * SAMPLE_FPS)); const poseFrames: PoseFrame[] = [];
      for (let index = 0; index <= totalFrames; index += 1) {
        if (cancelRef.current) throw new DOMException('Analysis cancelled.', 'AbortError');
        const targetTime = Math.min(trimEndSec, trimStartSec + index / SAMPLE_FPS); video.currentTime = targetTime; await waitForSeek(video);
        const landmarks = landmarker.detectForVideo(video, Math.round(targetTime * 1000)).landmarks[0];
        if (landmarks?.length) {
          const points: PosePoint[] = landmarks.map((point) => ({ x: point.x, y: point.y, z: point.z, visibility: point.visibility ?? 0 }));
          poseFrames.push({ timeSec: targetTime, landmarks: points, confidence: average(points.map((point) => point.visibility)) ?? 0 });
        }
        setProgress((index + 1) / (totalFrames + 1)); await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
      const phases = detectPhases(poseFrames, trimEndSec); const detectionRate = poseFrames.length / (totalFrames + 1); const averageLandmarkConfidence = average(poseFrames.map((frame) => frame.confidence)) ?? 0;
      const messages: string[] = [];
      if (detectionRate < 0.7) messages.push('Pose was not found in enough sampled frames. Improve lighting and keep the full body in view.');
      if (averageLandmarkConfidence < 0.65) messages.push('Landmark confidence is limited; treat phase and metric outputs as low-confidence estimates.');
      if (phases.length < 4) messages.push('Swing phases could not be estimated. Trim to one visible swing and try again.');
      if (!messages.length) messages.push('Pose coverage is suitable for exploratory 2D swing estimates.');
      const quality: AnalysisQuality = { score: computeQualityScore(detectionRate, averageLandmarkConfidence), poseDetectionRate: round(detectionRate * 100) ?? 0, averageLandmarkConfidence: round(averageLandmarkConfidence * 100) ?? 0, sampledFrames: totalFrames + 1, detectedFrames: poseFrames.length, messages };
      return { id: crypto.randomUUID(), createdAt: Date.now(), source, perspective, durationSec: round(duration, 2) ?? duration, trimStartSec, trimEndSec, poseFrames, phases, metrics: calculateMetrics(poseFrames, phases), quality };
    } finally { landmarker?.close(); setIsAnalyzing(false); setProgress(0); }
  }, []);

  return { analyze, cancel, isAnalyzing, progress };
}
