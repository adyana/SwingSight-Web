import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ShotTelemetry, TracerThemeConfig } from '../../types/golf';
import {
  Camera,
  Video,
  Sparkles,
  Grid,
  Circle,
  TrendingUp,
  AlertCircle,
  Eye,
  Sliders,
  CheckCircle2,
} from 'lucide-react';
import type { PersistedSwingSession, SwingAnalysisResult, SwingPerspective, VideoSource } from '../../types/swingAnalysis';
import { useVideoPoseAnalysis } from '../../hooks/useVideoPoseAnalysis';
import { saveSwingSession } from '../../utils/swingSessionStore';
import { validateVideoFile } from '../../utils/uploadValidation';
import { PhaseTimeline } from '../biomechanics/PhaseTimeline';
import { MetricConfidenceLabels } from '../biomechanics/MetricConfidenceLabels';
import { SkeletonOverlay } from './SkeletonOverlay';
import type { DetectedSwingPhase } from '../../types/swingAnalysis';
import { calculateMetrics } from '../../utils/poseAnalysisUtils';
import type { PreflightVerdict } from '../../utils/preflight';
import { recordFunnelEvent } from '../../utils/funnel';
import { probeBrowserCapabilities } from '../../utils/capability';
import { shareCardLines, openReportWindow } from '../../utils/shareReport';

/** Render + download a branded share-card PNG (zero-dependency canvas). */
function downloadShareCard(result: SwingAnalysisResult, clubLabel?: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const grad = ctx.createLinearGradient(0, 0, 1200, 630);
  grad.addColorStop(0, '#022c22');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('SwingSight', 64, 110);
  ctx.font = '30px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  shareCardLines(result, clubLabel).forEach((line, i) => {
    ctx.fillText(line, 64, 210 + i * 52);
  });
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('Video-derived swing estimates · simulated flight · swingsight', 64, 580);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'swingsight-share.png';
    a.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}

export interface RestoredSession {
  session: PersistedSwingSession;
  /** Stored source video, or null for legacy sessions saved without one. */
  videoBlob: Blob | null;
}

interface WebcamSwingRecorderProps {
  shot: ShotTelemetry;
  theme: TracerThemeConfig;
  onSynthesizeTracer: () => void;
  onAnalysisComplete?: (analysis: SwingAnalysisResult) => void;
  /** Optional externally-supplied video file (e.g. from the main header Upload button). */
  externalUpload?: { id: number; file: File } | null;
  /** A previously persisted session to restore (video + analysis) into the recorder. */
  restoredSession?: RestoredSession | null;
}

export const WebcamSwingRecorder: React.FC<WebcamSwingRecorderProps> = ({
  shot,
  theme,
  onSynthesizeTracer,
  onAnalysisComplete,
  externalUpload,
  restoredSession,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const uploadedUrlRef = useRef<string | null>(null);
  /** Blob/File behind the current object URL, persisted with the session. */
  const uploadedBlobRef = useRef<Blob | File | null>(null);
  /** Trim window to re-apply when a restored session's video finishes loading. */
  const restoredTrimRef = useRef<{ start: number; end: number } | null>(null);
  // When a video is pushed in from the main-page header, auto-run the
  // swing-analysis engine as soon as the video metadata is available.
  const pendingAutoRunRef = useRef(false);
  const { analyze, preflight, cancel, isAnalyzing, isPreflighting, progress } = useVideoPoseAnalysis();

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewProgress, setReviewProgress] = useState(0); // 0 to 1

  // Alignment Guidelines toggles
  const [showTargetLine, setShowTargetLine] = useState(true);
  const [showSwingPlane, setShowSwingPlane] = useState(true);
  const [showHeadCircle, setShowHeadCircle] = useState(true);
  const [showPostureGrid, setShowPostureGrid] = useState(false);
  const showTracerOverlay = true; // tracer overlay always-on in the viewfinder
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [viewAngle, setViewAngle] = useState<SwingPerspective>('DTL');
  const [analysisSource, setAnalysisSource] = useState<VideoSource>('upload');
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [videoDuration, setVideoDuration] = useState(0);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(0);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<SwingAnalysisResult | null>(null);
  const [editablePhases, setEditablePhases] = useState<DetectedSwingPhase[]>([]);
  const [originalPhases, setOriginalPhases] = useState<DetectedSwingPhase[]>([]);
  const [previewTime, setPreviewTime] = useState<number | null>(null);
  /** User-marked slow-motion source rate (0 = normal speed / unknown). */
  const [sourceFps, setSourceFps] = useState(0);
  const [preflightWarning, setPreflightWarning] = useState<PreflightVerdict | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [capabilityMissing, setCapabilityMissing] = useState<string[]>([]);

  useEffect(() => {
    try {
      if (localStorage.getItem('swingsight.capability-dismissed')) return;
    } catch { /* private mode: still show the warning */ }
    const report = probeBrowserCapabilities();
    if (report.missing.length) setCapabilityMissing(report.missing);
  }, []);

  const dismissCapabilityWarning = () => {
    setCapabilityMissing([]);
    try { localStorage.setItem('swingsight.capability-dismissed', '1'); } catch { /* ignore */ }
  };

  const replaceUploadedVideo = (url: string | null, blob: Blob | File | null = null) => {
    if (uploadedUrlRef.current) URL.revokeObjectURL(uploadedUrlRef.current);
    uploadedUrlRef.current = url;
    uploadedBlobRef.current = blob;
    setUploadedVideoUrl(url);
    setPreflightWarning(null);
  };

  /**
   * Single ingestion path for header uploads, drag-and-drop, and the
   * bundled sample swing (L2): validate, swap the video in, and auto-run
   * analysis once metadata loads. `funnelEvent` distinguishes sample
   * starts from real uploads in the local activation counters.
   */
  const acceptVideoFile = (file: File, funnelEvent: 'upload_started' | 'sample_started' = 'upload_started') => {
    const validation = validateVideoFile(file);
    if (!validation.valid) {
      setAnalysisError(validation.errorMessage);
      return;
    }
    stopCamera();
    setAnalysisError(null);
    setAnalysisResult(null);
    setAnalysisSource('upload');
    setUploadedFileName(file.name);
    setIsReviewing(false);
    recordFunnelEvent(funnelEvent);
    // Reset duration so the auto-run effect waits for the new video's
    // onLoadedMetadata before kicking off analysis (prevents stale trim
    // values from a previously-loaded video).
    setVideoDuration(0);
    replaceUploadedVideo(URL.createObjectURL(file), file);
    pendingAutoRunRef.current = true;
  };

  const loadSampleSwing = async () => {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}sample-swing.mp4`);
      if (!res.ok) throw new Error(`Sample fetch failed: ${res.status}`);
      const blob = await res.blob();
      acceptVideoFile(new File([blob], 'sample-swing.mp4', { type: 'video/mp4' }), 'sample_started');
    } catch {
      setAnalysisError('Could not load the sample swing. Check your connection and try again.');
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (file) acceptVideoFile(file);
  };

  // Consume a video file pushed in from the main-page header Upload button and
  // feed it straight into the swing-analysis engine (useVideoPoseAnalysis).
  useEffect(() => {
    if (!externalUpload) return;
    acceptVideoFile(externalUpload.file);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalUpload?.id]);

  // Restore a persisted session (from Session History → Reopen): reload its
  // stored video (when present) and its analysis/phases into the recorder so
  // skeleton playback and phase correction work exactly as they did live.
  useEffect(() => {
    if (!restoredSession) return;
    const { session, videoBlob } = restoredSession;
    stopCamera();
    setAnalysisError(null);
    setAnalysisSource(session.source);
    setViewAngle(session.perspective);
    setUploadedFileName(session.fileName);
    setIsReviewing(false);
    setVideoDuration(0);
    restoredTrimRef.current = {
      start: session.analysis.trimStartSec,
      end: session.analysis.trimEndSec,
    };
    if (videoBlob) {
      replaceUploadedVideo(URL.createObjectURL(videoBlob), videoBlob);
    } else {
      // Legacy session without a stored video: analysis data still restores,
      // but there is no video to play the skeleton over.
      replaceUploadedVideo(null);
      restoredTrimRef.current = null;
    }
    setAnalysisResult(session.analysis);
    setEditablePhases([...session.analysis.phases]);
    setOriginalPhases([...session.analysis.phases]);
    onAnalysisComplete?.(session.analysis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoredSession]);

  // When uploadedVideoUrl changes, check if metadata is already available
  // (e.g. cached/synchronous load in some browsers).
  useEffect(() => {
    if (!uploadedVideoUrl) return;
    const video = videoRef.current;
    if (video && video.readyState >= 1 && pendingAutoRunRef.current) {
      handleVideoMetadata();
    }
  }, [uploadedVideoUrl]);
  const handleVideoMetadata = () => {
    const duration = videoRef.current?.duration ?? 0;
    if (!Number.isFinite(duration) || duration < 2 || duration > 30) {
      setAnalysisError(`Use one swing between 2 and 30 seconds. This video is ${duration.toFixed(1)} seconds.`);
      return;
    }
    setVideoDuration(duration);
    if (restoredTrimRef.current) {
      // Reopened persisted session: re-apply its original trim window.
      const { start, end } = restoredTrimRef.current;
      restoredTrimRef.current = null;
      setTrimStartSec(Math.max(0, Math.min(start, duration)));
      setTrimEndSec(Math.max(0, Math.min(end, duration)));
    } else {
      setTrimStartSec(0);
      setTrimEndSec(duration);
    }
    setAnalysisError(null);

    // If this upload was externally triggered (from the header button),
    // kick off analysis immediately with the newly loaded duration.
    if (pendingAutoRunRef.current) {
      pendingAutoRunRef.current = false;
      void runAnalysisWithDuration(duration);
    }
  };

  const runAnalysisWithDuration = async (durationOverride?: number, bypassPreflight = false) => {
    const video = videoRef.current;
    const dur = durationOverride ?? videoDuration;
    const trimEnd = durationOverride ?? trimEndSec;
    const trimStart = durationOverride ? 0 : trimStartSec;

    if (!video || !uploadedVideoUrl || !dur) {
      setAnalysisError('Choose a valid swing video before analyzing.');
      return;
    }
    // L1 preflight: a fast framing/exposure check first. Good clips proceed
    // straight to analysis; warned clips pause for the user's decision.
    if (!bypassPreflight) {
      const verdict = await preflight({ video, trimStartSec: trimStart, trimEndSec: trimEnd });
      if (verdict && verdict.tier !== 'pass') {
        recordFunnelEvent('preflight_warned');
        setPreflightWarning(verdict);
        return;
      }
    }
    try {
      setAnalysisError(null);
      setPreflightWarning(null);
      const result = await analyze({
        video,
        source: analysisSource,
        perspective: viewAngle,
        trimStartSec: trimStart,
        trimEndSec: trimEnd,
        sourceFps: sourceFps || undefined,
      });
      setAnalysisResult(result);
      setEditablePhases([...result.phases]);
      setOriginalPhases([...result.phases]);
      recordFunnelEvent('analysis_completed');
      if (result.metrics.tempoRatio === null) recordFunnelEvent('analysis_gated');
      onAnalysisComplete?.(result);
      await saveSwingSession(
        {
          id: result.id,
          createdAt: result.createdAt,
          source: analysisSource,
          perspective: viewAngle,
          fileName: uploadedFileName || 'Recorded swing.webm',
          analysis: result,
          clubShortName: shot.club.shortName,
        },
        uploadedBlobRef.current ?? undefined,
      );
    } catch (error) {
      if ((error as DOMException).name !== 'AbortError') {
        setAnalysisError(error instanceof Error ? error.message : 'Video analysis failed.');
      }
    }
  };

  const runAnalysis = () => runAnalysisWithDuration();

  /* ---- Phase correction handlers ---- */

  const handlePhaseUpdate = useCallback((updatedPhase: DetectedSwingPhase) => {
    setEditablePhases((prev) => {
      const next = prev.map((p) => (p.id === updatedPhase.id ? updatedPhase : p));
      // Recalculate metrics with the updated phases
      if (analysisResult) {
        const newMetrics = calculateMetrics(analysisResult.poseFrames, next);
        const updatedResult = { ...analysisResult, phases: next, metrics: newMetrics };
        setAnalysisResult(updatedResult);
        onAnalysisComplete?.(updatedResult);
      }
      return next;
    });
  }, [analysisResult, onAnalysisComplete]);

  const handleResetToAuto = useCallback(() => {
    setEditablePhases([...originalPhases]);
    if (analysisResult) {
      // Recalculate metrics from the restored auto phases — the metrics on
      // screen must match the phases being displayed.
      const resetResult = {
        ...analysisResult,
        phases: [...originalPhases],
        metrics: calculateMetrics(analysisResult.poseFrames, originalPhases),
      };
      setAnalysisResult(resetResult);
      onAnalysisComplete?.(resetResult);
    }
  }, [analysisResult, originalPhases, onAnalysisComplete]);

  const handleSeekPreview = useCallback((timeSec: number) => {
    const video = videoRef.current;
    if (video && uploadedVideoUrl) {
      video.currentTime = timeSec;
      setPreviewTime(timeSec);
    }
  }, [uploadedVideoUrl]);

  useEffect(() => () => { if (uploadedUrlRef.current) URL.revokeObjectURL(uploadedUrlRef.current); }, []);

  // Request Webcam Stream
  const startCamera = async () => {
    try {
      setAnalysisSource('recording');
      setAnalysisError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setIsCameraActive(true);
      setIsReviewing(false);
    } catch (err) {
      console.warn('Camera access denied or unavailable; switching to simulation mode:', err);
      setIsCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  // Start 5-second swing recording with countdown
  const startRecording = () => {
    setCountdown(3);
    const countInterval = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(countInterval);
          beginCapture();
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const beginCapture = () => {
    setIsRecording(true);
    recordedChunksRef.current = [];

    let stream: MediaStream | null = null;
    if (videoRef.current && videoRef.current.srcObject) {
      stream = videoRef.current.srcObject as MediaStream;
    } else if (canvasRef.current) {
      // Capture canvas stream if simulation mode
      stream = canvasRef.current.captureStream(30);
    }

    if (stream) {
      try {
        const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) recordedChunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          // Stop camera tracks and clear srcObject so the recorded blob plays cleanly
          stopCamera();
          const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          replaceUploadedVideo(url, blob);
          setUploadedFileName(`Recorded swing ${new Date().toLocaleTimeString()}.webm`);
          setAnalysisSource('recording');
          setIsRecording(false);
          setIsReviewing(true);
          onSynthesizeTracer();
        };
        recorder.start();
        mediaRecorderRef.current = recorder;

        // Auto stop recording after 4.5 seconds
        setTimeout(() => {
          if (recorder.state === 'recording') {
            recorder.stop();
          }
        }, 4500);
      } catch (e) {
        console.error('MediaRecorder error:', e);
        setIsRecording(false);
      }
    }
  };

  // Render guidelines and instant shot tracer overlay onto Canvas
  useEffect(() => {
    let animId: number;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;

      ctx.clearRect(0, 0, w, h);

      // Simulated golf-bay backdrop ONLY when there is no real video to show.
      // Drawing it over an uploaded/restored video would occlude the user's
      // own swing behind the fake scene (validation defect, 2026-12-15).
      if (!isCameraActive && !isReviewing && !uploadedVideoUrl) {
        // Gradient backdrop
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#0a101d');
        grad.addColorStop(0.6, '#0f172a');
        grad.addColorStop(1, '#064e3b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Simulated turf mat
        ctx.fillStyle = '#065f46';
        ctx.fillRect(w * 0.2, h * 0.75, w * 0.6, h * 0.25);

        // Tee and ball
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.78, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.stroke();

        // Simulated Golfer Silhouette
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        // Head
        ctx.beginPath();
        ctx.arc(w * 0.45, h * 0.32, 22, 0, Math.PI * 2);
        ctx.stroke();
        // Body / Spine
        ctx.beginPath();
        ctx.moveTo(w * 0.45, h * 0.37);
        ctx.lineTo(w * 0.48, h * 0.58);
        ctx.stroke();
        // Arms
        ctx.beginPath();
        ctx.moveTo(w * 0.45, h * 0.40);
        ctx.lineTo(w * 0.49, h * 0.62);
        ctx.stroke();
        // Club shaft to ball
        ctx.beginPath();
        ctx.moveTo(w * 0.49, h * 0.62);
        ctx.lineTo(w * 0.5, h * 0.78);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Draw Alignment Guidelines
      if (showPostureGrid) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1;
        // Vertical grid lines
        for (let x = 0; x < w; x += 60) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        // Horizontal grid lines
        for (let y = 0; y < h; y += 60) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      }

      // Target Line & Stance Lines
      if (showTargetLine) {
        // Target line
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.78);
        ctx.lineTo(w * 0.5, h * 0.1);
        ctx.stroke();

        // Ball position crosshair
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.78, 14, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Swing Plane Angle Guide Line
      if (showSwingPlane) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        // Line from ball up through chest/shoulder plane
        ctx.moveTo(w * 0.5, h * 0.78);
        ctx.lineTo(w * 0.32, h * 0.25);
        ctx.stroke();
        ctx.setLineDash([]);

        // Label
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('SWING PLANE (60°)', w * 0.34, h * 0.27);
      }

      // Head Stability Circle
      if (showHeadCircle) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(w * 0.45, h * 0.32, 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 10px monospace';
        ctx.fillText('HEAD STABILITY BOX', w * 0.45 - 55, h * 0.32 - 35);
      }

      // Instant Shot Tracer 2D Synthesis Overlay!
      if (showTracerOverlay && shot.trajectoryPoints && shot.trajectoryPoints.length > 2) {
        const ballX = w * 0.5;
        const ballY = h * 0.78;

        ctx.save();
        ctx.shadowColor = theme.hex;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = theme.hex;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        ctx.moveTo(ballX, ballY);

        // Project 3D trajectory points onto the camera viewfinder
        const pts = shot.trajectoryPoints;
        const maxDrawIdx = Math.floor((isReviewing ? reviewProgress : 1.0) * (pts.length - 1));

        for (let i = 1; i <= maxDrawIdx; i++) {
          const pt = pts[i];
          // Screen projection formula
          // Perspective shrinkage as downrange z increases
          const depthScale = 1 / (1 + pt.z * 0.008);
          const px = ballX + pt.x * 4 * depthScale;
          const py = ballY - (pt.y * 3.2 + pt.z * 1.2) * depthScale;
          ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Glowing ball tip
        if (maxDrawIdx > 0) {
          const tipPt = pts[maxDrawIdx];
          const depthScale = 1 / (1 + tipPt.z * 0.008);
          const tipX = ballX + tipPt.x * 4 * depthScale;
          const tipY = ballY - (tipPt.y * 3.2 + tipPt.z * 1.2) * depthScale;

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(tipX, tipY, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [
    isCameraActive,
    isReviewing,
    uploadedVideoUrl,
    reviewProgress,
    showTargetLine,
    showSwingPlane,
    showHeadCircle,
    showPostureGrid,
    showTracerOverlay,
    shot,
    theme,
  ]);

  return (
    <div
      id="webcam-swing-recorder-section"
      onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
      className={`w-full bg-slate-900/40 backdrop-blur-md rounded-xl p-4 border border-slate-800 shadow-md flex flex-col gap-4 ${isDraggingFile ? 'ring-2 ring-emerald-400' : ''}`}
    >
      {/* Top Header & Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            <Camera className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white uppercase tracking-widest font-mono">
              Swing Video Analysis & AR Tracer Viewfinder
            </h3>
            <p className="text-[11px] text-slate-400">Try the sample swing above, drop a video file anywhere on this panel, use the Upload Swing button in the top header, record live, or fly a Simulated Flight.</p>
          </div>
        </div>

        {/* View Angle / Alignment Preset */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 text-xs">
            <button
              id="view-angle-dtl"
              onClick={() => setViewAngle('DTL')}
              className={`px-2.5 py-1 rounded-md font-mono transition-all ${
                viewAngle === 'DTL' ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              DTL View
            </button>
            <button
              id="view-angle-fo"
              onClick={() => setViewAngle('FaceOn')}
              className={`px-2.5 py-1 rounded-md font-mono transition-all ${
                viewAngle === 'FaceOn' ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Face-On
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
            Footage
            <select
              id="select-source-fps"
              value={sourceFps}
              onChange={(e) => setSourceFps(Number(e.target.value))}
              className="bg-slate-950/80 border border-slate-800 rounded px-1.5 py-1 text-xs text-slate-200"
              title="Mark slow-motion footage (tempo ratio is unaffected)"
            >
              <option value={0}>Normal</option>
              <option value={120}>120 fps slow-mo</option>
              <option value={240}>240 fps slow-mo</option>
            </select>
          </label>

          {!isCameraActive ? (
            <button id="btn-start-webcam" onClick={startCamera} className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs font-mono rounded-lg transition-all">
              <Camera className="w-3.5 h-3.5" /> Record Live
            </button>
          ) : (
            <button id="btn-stop-webcam" onClick={stopCamera} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 font-bold text-xs font-mono rounded-lg transition-all">Stop Webcam</button>
          )}
        </div>
      </div>

      {capabilityMissing.length > 0 && (
        <div id="capability-warning" className="flex gap-2 items-start rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="flex-1">
            This browser is missing {capabilityMissing.join(', ')}. Analysis may still work, but for the best experience use a recent Chrome or Edge.
          </p>
          <button id="btn-capability-dismiss" onClick={dismissCapabilityWarning} className="px-2 py-0.5 rounded border border-amber-400/50 font-mono">Dismiss</button>
        </div>
      )}

      {!uploadedVideoUrl && !isCameraActive && (
        <div id="first-run-card" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
          <p className="font-bold text-emerald-300 font-mono uppercase tracking-wide">First swing? Try a sample</p>
          <p className="text-slate-300 mt-1">
            1. Analyse the sample swing&nbsp;&nbsp;·&nbsp;&nbsp;2. Review the detected phases (drag markers to correct)&nbsp;&nbsp;·&nbsp;&nbsp;3. Read your coach feedback.
            Or drop your own video file anywhere on this panel, use Upload Swing above, or record live. Your video never leaves this device.
          </p>
          <button id="btn-try-sample" onClick={() => void loadSampleSwing()} className="mt-2 px-3 py-1.5 rounded bg-emerald-500 text-slate-950 font-bold font-mono">
            Try the sample swing
          </button>
          <p className="text-slate-500 mt-1.5">Sample: Kampus Production via Pexels (free licence; see docs/CORPUS.md).</p>
        </div>
      )}

      {/* Main Viewfinder Canvas & Video Container */}
      <div className="relative w-full h-[380px] md:h-[440px] bg-slate-950/80 rounded-xl overflow-hidden border border-slate-800 shadow-xl flex items-center justify-center">
        {/* Hidden/Active HTML Video Stream */}
        <video
          ref={videoRef}
          className={`absolute inset-0 w-full h-full object-cover ${isCameraActive || uploadedVideoUrl ? 'block' : 'hidden'}`}
          src={uploadedVideoUrl ?? undefined}
          onLoadedMetadata={handleVideoMetadata}
          controls={Boolean(uploadedVideoUrl)}
          playsInline
          muted
          autoPlay
        />

        {/* Dynamic AR Canvas Overlay */}
        <canvas
          ref={canvasRef}
          width={960}
          height={540}
          className="absolute inset-0 w-full h-full object-cover z-10 pointer-events-none"
        />

        {/* Live Skeleton Overlay (pose landmarks synced to video playback) */}
        {analysisResult && (
          <SkeletonOverlay
            poseFrames={analysisResult.poseFrames}
            phases={editablePhases}
            videoElement={videoRef.current}
            show={showSkeleton}
          />
        )}

        {/* Static framing guide for live webcam (L1 preflight scope v1) */}
        {isCameraActive && !uploadedVideoUrl && (
          <div className="absolute inset-x-[18%] inset-y-[8%] z-10 border-2 border-dashed border-emerald-400/70 rounded-lg pointer-events-none flex items-start justify-center">
            <span className="mt-1 bg-slate-950/70 px-2 py-0.5 rounded text-[10px] font-mono text-emerald-300">Full body inside this box</span>
          </div>
        )}

        {/* Countdown Overlay */}
        {countdown !== null && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm">
            <div className="w-20 h-20 rounded-full bg-emerald-500 text-slate-950 text-4xl font-extrabold flex items-center justify-center animate-ping font-mono">
              {countdown}
            </div>
          </div>
        )}

        {/* Recording Active Indicator */}
        {isRecording && (
          <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 bg-red-600/90 text-white px-3 py-1 rounded-full text-[11px] font-mono font-bold animate-pulse shadow-lg">
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            RECORDING (5S)
          </div>
        )}

        {/* Top-Right AR Tracer Badge */}
        <div className="absolute top-3 right-3 z-20 bg-slate-900/80 backdrop-blur-md px-2.5 py-1 rounded-lg border border-slate-800 text-[10px] font-mono flex items-center gap-1.5 text-slate-300 shadow-md">
          <Sparkles className="w-3 h-3 text-emerald-400" />
          <span>AR TRACER ACTIVE</span>
        </div>

        {/* Bottom Bar: Instant Recorded Review Scrubber */}
        {isReviewing && (
          <div className="absolute bottom-3 left-3 right-3 z-20 bg-slate-900/90 backdrop-blur-md p-2.5 rounded-lg border border-slate-800 shadow-lg flex items-center gap-2.5">
            <span className="text-[10px] font-mono text-emerald-400 font-bold uppercase">Replay:</span>
            <input
              id="webcam-review-scrubber"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={reviewProgress}
              onChange={(e) => setReviewProgress(parseFloat(e.target.value))}
              className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
            <button
              id="btn-replay-tracer"
              onClick={() => setReviewProgress(1.0)}
              className="text-[10px] font-mono bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/40"
            >
              Full Flight
            </button>
          </div>
        )}
      </div>

      {uploadedVideoUrl && <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs"><span className="text-slate-300 truncate">{uploadedFileName}</span><span className="text-emerald-400 font-mono">{videoDuration.toFixed(1)}s</span></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-slate-400"><label>Trim start {trimStartSec.toFixed(1)}s<input type="range" min="0" max={videoDuration} step="0.1" value={trimStartSec} onChange={(event) => setTrimStartSec(Math.min(Number(event.target.value), trimEndSec - .5))} className="w-full accent-emerald-500" /></label><label>Trim end {trimEndSec.toFixed(1)}s<input type="range" min="0" max={videoDuration} step="0.1" value={trimEndSec} onChange={(event) => setTrimEndSec(Math.max(Number(event.target.value), trimStartSec + .5))} className="w-full accent-emerald-500" /></label></div>
        {isAnalyzing ? <button onClick={cancel} className="py-2 rounded bg-amber-400 text-slate-950 font-bold text-xs font-mono">Cancel analysis · {Math.round(progress * 100)}%</button> : <button onClick={() => void runAnalysis()} disabled={Boolean(analysisError) || isPreflighting} className="flex justify-center items-center gap-1.5 py-2 rounded bg-emerald-500 disabled:opacity-50 text-slate-950 font-bold text-xs font-mono"><Sparkles className="w-3.5 h-3.5" />{isPreflighting ? 'Checking framing…' : 'Analyze swing'}</button>}
      </div>}
      {preflightWarning && (
        <div id="preflight-warning" role="alert" className={`rounded-lg border p-3 text-xs ${preflightWarning.tier === 'strong-warn' ? 'border-red-500/40 bg-red-500/10 text-red-200' : 'border-amber-500/40 bg-amber-500/10 text-amber-200'}`}>
          <div className="flex gap-2 items-start">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold font-mono uppercase tracking-wide">Before you analyse — framing check</p>
              {preflightWarning.messages.map((m) => <p key={m} className="mt-1">{m}</p>)}
              <div className="flex gap-2 mt-2">
                <button id="btn-preflight-proceed" onClick={() => void runAnalysisWithDuration(undefined, true)} className="px-2.5 py-1 rounded bg-slate-200 text-slate-950 font-bold font-mono">Analyse anyway</button>
                <button id="btn-preflight-dismiss" onClick={() => setPreflightWarning(null)} className="px-2.5 py-1 rounded border border-current font-mono">Not now</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {analysisError && <div className="flex gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-200"><AlertCircle className="w-4 h-4 shrink-0" />{analysisError}</div>}
      {analysisResult && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
          <div className="flex gap-2 items-center font-bold text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            Pose analysis saved locally · Quality {analysisResult.quality.score}/100
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
            {analysisResult.phases.map((phase) => (
              <button
                key={phase.id}
                onClick={() => { if (videoRef.current) videoRef.current.currentTime = phase.timeSec; }}
                className="text-left rounded bg-slate-950/70 border border-slate-800 p-2"
              >
                <span className="text-emerald-400 font-bold">{phase.id}</span><br />
                {phase.name}<br />
                <span className="text-slate-500">{phase.timeSec.toFixed(2)}s · {Math.round(phase.confidence * 100)}%</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2 text-slate-300">
            <span>Spine angle estimate: {analysisResult.metrics.spineAngleEstimate ?? '—'}°</span>
            <span>Center-shift proxy: {analysisResult.metrics.centerShiftProxy ?? '—'}</span>
            <span>Head-movement proxy: {analysisResult.metrics.headMovementProxy ?? '—'}</span>
            <span>Tempo estimate: {analysisResult.metrics.tempoRatio ?? '—'}:1</span>
          </div>
          {analysisResult.sourceFps ? (
            <p className="text-slate-400 mt-2">Slow-motion footage ({analysisResult.sourceFps} fps) — timings play back slow; tempo ratio is unaffected.</p>
          ) : null}
          {analysisResult.quality.messages.map((message) => (
            <p key={message} className="text-slate-400 mt-2">• {message}</p>
          ))}
          <div className="flex gap-2 mt-3">
            <button
              id="btn-share-card"
              onClick={() => downloadShareCard(analysisResult, shot.club.shortName)}
              className="px-2.5 py-1 rounded bg-slate-200 text-slate-950 font-bold font-mono text-[11px]"
            >
              Share card (PNG)
            </button>
            <button
              id="btn-share-pdf"
              onClick={() => {
                const ok = openReportWindow({
                  id: analysisResult.id,
                  createdAt: analysisResult.createdAt,
                  source: analysisResult.source,
                  perspective: analysisResult.perspective,
                  fileName: uploadedFileName || 'Recorded swing.webm',
                  analysis: analysisResult,
                  clubShortName: shot.club.shortName,
                });
                if (!ok) setAnalysisError('Popup blocked — allow popups to open the PDF report.');
              }}
              className="px-2.5 py-1 rounded border border-slate-500 text-slate-200 font-mono text-[11px]"
            >
              Print / PDF report
            </button>
          </div>
        </div>
      )}

      {/* Per-metric confidence labels (source, confidence, camera-angle relevance) */}
      {analysisResult && (
        <MetricConfidenceLabels
          quality={analysisResult.quality}
          perspective={analysisResult.perspective}
        />
      )}

      {/* Phase Timeline Scrubber — only shown after analysis */}
      {analysisResult && (
        <PhaseTimeline
          durationSec={analysisResult.durationSec}
          phases={editablePhases}
          originalPhases={originalPhases}
          poseFrames={analysisResult.poseFrames}
          onPhaseUpdate={handlePhaseUpdate}
          onResetToAuto={handleResetToAuto}
          currentTimeSec={previewTime ?? undefined}
          onSeekPreview={handleSeekPreview}
        />
      )}

      {/* Viewfinder Guideline Toggles & Trigger Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Alignment Toggles */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            id="toggle-target-line"
            onClick={() => setShowTargetLine(!showTargetLine)}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-mono rounded-lg border transition-all ${
              showTargetLine
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400 font-bold'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <TrendingUp className="w-3 h-3" />
            Target Line
          </button>

          <button
            id="toggle-swing-plane"
            onClick={() => setShowSwingPlane(!showSwingPlane)}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-mono rounded-lg border transition-all ${
              showSwingPlane
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-400 font-bold'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="w-3 h-3" />
            Swing Plane
          </button>

          <button
            id="toggle-head-circle"
            onClick={() => setShowHeadCircle(!showHeadCircle)}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-mono rounded-lg border transition-all ${
              showHeadCircle
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-400 font-bold'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Circle className="w-3 h-3" />
            Head Stability
          </button>

          <button
            id="toggle-posture-grid"
            onClick={() => setShowPostureGrid(!showPostureGrid)}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-mono rounded-lg border transition-all ${
              showPostureGrid
                ? 'bg-purple-500/20 border-purple-500/50 text-purple-400 font-bold'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid className="w-3 h-3" />
            Posture Grid
          </button>

          <button
            id="toggle-skeleton-overlay"
            onClick={() => setShowSkeleton(!showSkeleton)}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-mono rounded-lg border transition-all ${
              showSkeleton
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-400 font-bold'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-3 h-3" />
            Skeleton
          </button>
        </div>

        {/* Capture / Instant Trace Action Button */}
        <div className="flex items-center gap-2">
          <button
            id="btn-record-swing-trigger"
            onClick={startRecording}
            disabled={isRecording}
            className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold text-xs font-mono rounded-lg transition-all shadow-md shadow-red-600/20 active:scale-95 disabled:opacity-50"
          >
            <Video className="w-3.5 h-3.5" />
            RECORD & TRACE
          </button>
        </div>
      </div>
      <p className="text-[10px] leading-relaxed text-slate-500">Pose outputs are exploratory 2D estimates from visible body landmarks—not medical advice, force-plate data, clubhead data, ball-flight measurement, or launch-monitor precision. The tracer remains <span className="text-emerald-400">Simulated Flight</span>.</p>
    </div>
  );
};
