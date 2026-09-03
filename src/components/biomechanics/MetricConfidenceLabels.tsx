import React from 'react';
import { Video, Camera, AlertCircle } from 'lucide-react';
import type { MetricConfidenceInfo, AnalysisQuality, SwingPerspective } from '../../types/swingAnalysis';

/* ------------------------------------------------------------------ */
/*  Metric metadata definitions                                        */
/* ------------------------------------------------------------------ */

const METRIC_LABELS: Record<string, MetricConfidenceInfo> = {
  spineAngleEstimate: {
    source: 'Video-derived',
    confidence: 'Good',
    bestPerspective: 'DTL',
    explanation: 'Estimated spine tilt from shoulder-hip midpoint angle at address. Best measured from down-the-line.',
  },
  shoulderTiltEstimate: {
    source: 'Video-derived',
    confidence: 'Usable',
    bestPerspective: 'FaceOn',
    explanation: 'Side-to-side shoulder tilt. High values at address may indicate a dominant-side dip.',
  },
  centerShiftProxy: {
    source: 'Video-derived',
    confidence: 'Usable',
    bestPerspective: 'FaceOn',
    explanation: 'Horizontal hip shift from address to impact, a proxy for lateral weight transfer.',
  },
  headMovementProxy: {
    source: 'Video-derived',
    confidence: 'Low',
    bestPerspective: 'DTL',
    explanation: 'Nose displacement from address to impact. Excessive movement can cause inconsistent contact.',
  },
  backswingTimeSec: {
    source: 'Video-derived',
    confidence: 'Good',
    bestPerspective: 'Both',
    explanation: 'Time from address to top of backswing. Tour average is around 0.75 s.',
  },
  downswingTimeSec: {
    source: 'Video-derived',
    confidence: 'Good',
    bestPerspective: 'Both',
    explanation: 'Time from top to impact. Should be roughly 1/3 of the backswing time (3:1 tempo ratio).',
  },
  tempoRatio: {
    source: 'Video-derived',
    confidence: 'Good',
    bestPerspective: 'Both',
    explanation: 'Backswing time / downswing time. PGA Tour average is ~3.0:1. Outside 2.4-3.8 signals timing issues.',
  },
};

function deriveConfidence(qualityScore: number): 'Good' | 'Usable' | 'Low' {
  if (qualityScore >= 75) return 'Good';
  if (qualityScore >= 50) return 'Usable';
  return 'Low';
}

function confidenceColor(c: 'Good' | 'Usable' | 'Low'): string {
  switch (c) {
    case 'Good': return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    case 'Usable': return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    case 'Low': return 'bg-red-500/15 text-red-400 border-red-500/30';
  }
}

function perspectiveLabel(p: SwingPerspective | 'Both'): string {
  switch (p) {
    case 'DTL': return 'Down-the-line';
    case 'FaceOn': return 'Face-on';
    case 'Both': return 'Both angles';
  }
}

export interface MetricConfidenceLabelsProps {
  quality: AnalysisQuality;
  perspective: SwingPerspective;
  metrics?: string[];
}

export const MetricConfidenceLabels: React.FC<MetricConfidenceLabelsProps> = ({
  quality,
  perspective,
  metrics,
}) => {
  const derivedConfidence = deriveConfidence(quality.score);
  const keys = metrics ?? Object.keys(METRIC_LABELS);

  return (
    <div className="bg-slate-950/60 rounded-xl p-3.5 border border-slate-800 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Video className="w-3.5 h-3.5 text-sky-400" />
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
            Metric Confidence
          </h4>
        </div>
        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${confidenceColor(derivedConfidence)}`}>
          Overall: {derivedConfidence}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {keys.map((key) => {
          const meta = METRIC_LABELS[key];
          if (!meta) return null;
          const conf = derivedConfidence;
          const isOptimal = meta.bestPerspective === 'Both' || meta.bestPerspective === perspective;
          return (
            <div key={key} className="bg-slate-900/50 rounded-lg p-2.5 border border-slate-800/80 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold text-slate-300 truncate">
                  {key.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase())}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${confidenceColor(conf)}`}>
                    {conf}
                  </span>
                  {!isOptimal && (
                    <span className="text-[9px] font-mono text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 flex items-center gap-0.5">
                      <AlertCircle className="w-2.5 h-2.5" />
                      suboptimal angle
                    </span>
                  )}
                </div>
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed">{meta.explanation}</p>
              <div className="flex items-center gap-3 text-[9px] text-slate-600 font-mono">
                <span className="flex items-center gap-1"><Video className="w-2.5 h-2.5" /> {meta.source}</span>
                <span className="flex items-center gap-1"><Camera className="w-2.5 h-2.5" /> Best: {perspectiveLabel(meta.bestPerspective)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
