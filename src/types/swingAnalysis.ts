export type VideoSource = 'upload' | 'recording';
export type SwingPerspective = 'DTL' | 'FaceOn';
export type SwingPhaseId = 'P1' | 'P2' | 'P4' | 'P5' | 'P7' | 'P8';

/** Metadata describing a video-derived metric's source, confidence, and camera-angle relevance. */
export interface MetricConfidenceInfo {
  /** Always "Video-derived" for this prototype */
  source: string;
  /** 'Good' | 'Usable' | 'Low' based on overall quality score */
  confidence: 'Good' | 'Usable' | 'Low';
  /** Which camera perspective best captures this metric */
  bestPerspective: SwingPerspective | 'Both';
  /** Plain-language explanation for the golfer */
  explanation: string;
}

export interface PosePoint {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

export interface PoseFrame {
  timeSec: number;
  landmarks: PosePoint[];
  confidence: number;
}

export interface DetectedSwingPhase {
  id: SwingPhaseId;
  name: string;
  timeSec: number;
  confidence: number;
  manuallyAdjusted?: boolean;
}

export interface SwingAnalysisMetrics {
  spineAngleEstimate: number | null;
  shoulderTiltEstimate: number | null;
  centerShiftProxy: number | null;
  headMovementProxy: number | null;
  backswingTimeSec: number | null;
  downswingTimeSec: number | null;
  tempoRatio: number | null;
}

export interface AnalysisQuality {
  score: number;
  poseDetectionRate: number;
  averageLandmarkConfidence: number;
  sampledFrames: number;
  detectedFrames: number;
  messages: string[];
}

export interface SwingAnalysisResult {
  id: string;
  createdAt: number;
  source: VideoSource;
  perspective: SwingPerspective;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  poseFrames: PoseFrame[];
  phases: DetectedSwingPhase[];
  metrics: SwingAnalysisMetrics;
  quality: AnalysisQuality;
  /** Source footage frame rate when the user marks the clip slow-motion (e.g. 120/240). */
  sourceFps?: number;
}

export interface PersistedSwingSession {
  id: string;
  createdAt: number;
  source: VideoSource;
  perspective: SwingPerspective;
  fileName: string;
  analysis: SwingAnalysisResult;
  /** Club short name at save time (e.g. "7I"); absent on legacy/imported-older sessions. */
  clubShortName?: string;
}
