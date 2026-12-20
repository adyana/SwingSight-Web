import React, { useMemo } from 'react';
import { ShotTelemetry, TracerThemeConfig } from '../../types/golf';
import { useDistanceUnit, fmtDist, distValue } from '../../utils/units';

interface TopDownFlightMapProps {
  shot: ShotTelemetry;
  theme: TracerThemeConfig;
  progress: number;
  secondaryShot?: ShotTelemetry | null;
  secondaryTheme?: TracerThemeConfig | null;
}

export const TopDownFlightMap: React.FC<TopDownFlightMapProps> = ({
  shot,
  theme,
  progress,
  secondaryShot,
  secondaryTheme,
}) => {
  const distanceUnit = useDistanceUnit();
  const width = 450;
  const height = 480;
  const padBottom = 40;
  const padTop = 30;
  const padSide = 40;

  const maxDownrange = Math.max(350, Math.ceil((shot.totalDistance + 30) / 50) * 50);
  const maxLateral = 45; // ±45 yards L/R

  const plotWidth = width - padSide * 2;
  const plotHeight = height - padTop - padBottom;

  // Coordinate scales:
  // x (lateral -45 to +45) -> X axis
  // z (downrange 0 to maxDownrange) -> Y axis (bottom to top)
  const scaleX = (latYds: number) => padSide + plotWidth / 2 + (latYds / maxLateral) * (plotWidth / 2);
  const scaleY = (distYds: number) => padTop + plotHeight - (distYds / maxDownrange) * plotHeight;

  // Primary Path
  const mainPath = useMemo(() => {
    if (!shot.trajectoryPoints || shot.trajectoryPoints.length < 2) return '';
    return shot.trajectoryPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${scaleX(pt.x).toFixed(1)} ${scaleY(pt.z).toFixed(1)}`)
      .join(' ');
  }, [shot, maxDownrange]);

  // Secondary Path
  const secondaryPath = useMemo(() => {
    if (!secondaryShot || !secondaryShot.trajectoryPoints || secondaryShot.trajectoryPoints.length < 2) return '';
    return secondaryShot.trajectoryPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${scaleX(pt.x).toFixed(1)} ${scaleY(pt.z).toFixed(1)}`)
      .join(' ');
  }, [secondaryShot, maxDownrange]);

  // Active point
  const activeIdx = Math.max(0, Math.min(shot.trajectoryPoints.length - 1, Math.floor(progress * (shot.trajectoryPoints.length - 1))));
  const activePt = shot.trajectoryPoints[activeIdx] || shot.trajectoryPoints[0];

  const distanceArcs = [50, 100, 150, 200, 250, 300, 350].filter((d) => d <= maxDownrange);

  return (
    <div id="top-down-flight-map" className="w-full bg-slate-900/40 backdrop-blur-md rounded-xl p-4 border border-slate-800 shadow-md flex flex-col">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400" />
          <h3 className="text-xs font-bold text-white uppercase tracking-widest font-mono">Top-Down Flight Path Map</h3>
        </div>
        <div className="text-xs font-mono">
          <span className="text-slate-500">SHAPE: </span>
          <span className="font-bold text-emerald-400">{shot.curveType}</span>
        </div>
      </div>

      <div className="relative w-full flex-1 flex items-center justify-center">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto max-h-[420px] select-none block">
          <defs>
            <filter id="topGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Fairway rough & corridor boundaries */}
          <rect
            x={scaleX(-20)}
            y={scaleY(maxDownrange)}
            width={scaleX(20) - scaleX(-20)}
            height={plotHeight}
            fill="#064e3b"
            opacity="0.25"
            rx="8"
          />

          {/* Target Fairway Center Line (0 yds) */}
          <line
            x1={scaleX(0)}
            y1={padTop}
            x2={scaleX(0)}
            y2={scaleY(0)}
            stroke="#334155"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />

          {/* Lateral Deviation Grid lines (±15y, ±30y) */}
          {[-30, -15, 15, 30].map((lat) => (
            <g key={`lat-${lat}`}>
              <line
                x1={scaleX(lat)}
                y1={padTop}
                x2={scaleX(lat)}
                y2={scaleY(0)}
                stroke="#1e293b"
                strokeWidth="1"
                strokeDasharray="2 4"
              />
              <text
                x={scaleX(lat)}
                y={scaleY(0) + 16}
                textAnchor="middle"
                className="text-[9px] fill-slate-500 font-mono"
              >
                {distanceUnit === 'm' ? `${distValue(lat, 'm', 0)}m` : lat > 0 ? `+${lat}y` : `${lat}y`}
              </text>
            </g>
          ))}
          <text
            x={scaleX(0)}
            y={scaleY(0) + 16}
            textAnchor="middle"
            className="text-[10px] fill-emerald-400 font-bold font-mono"
          >
            0 (Pin)
          </text>

          {/* Distance Radar Arcs */}
          {distanceArcs.map((dist) => (
            <g key={`arc-${dist}`}>
              <line
                x1={scaleX(-35)}
                y1={scaleY(dist)}
                x2={scaleX(35)}
                y2={scaleY(dist)}
                stroke="#1e293b"
                strokeWidth="1"
              />
              <text
                x={padSide - 6}
                y={scaleY(dist) + 3}
                textAnchor="end"
                className="text-[9px] fill-slate-500 font-mono"
              >
                {distanceUnit === 'm' ? `${distValue(dist, 'm', 0)}m` : `${dist}y`}
              </text>
            </g>
          ))}

          {/* Target Green Oval at 250y or Carry distance */}
          <ellipse
            cx={scaleX(0)}
            cy={scaleY(Math.min(maxDownrange - 20, Math.max(150, shot.carryDistance)))}
            rx="24"
            ry="12"
            fill="#15803d"
            opacity="0.45"
            stroke="#22c55e"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          <circle
            cx={scaleX(0)}
            cy={scaleY(Math.min(maxDownrange - 20, Math.max(150, shot.carryDistance)))}
            r="3"
            fill="#ef4444"
          />

          {/* Secondary Shot Trajectory */}
          {secondaryPath && secondaryShot && (
            <path
              d={secondaryPath}
              fill="none"
              stroke={secondaryTheme?.hex || '#ec4899'}
              strokeWidth="2"
              strokeDasharray="4 3"
              opacity="0.7"
            />
          )}

          {/* Primary Trajectory */}
          <path
            d={mainPath}
            fill="none"
            stroke={theme.hex}
            strokeWidth="3.5"
            strokeLinecap="round"
            filter="url(#topGlow)"
          />

          {/* Lateral Deviation Arrow at Touchdown */}
          <g>
            <line
              x1={scaleX(0)}
              y1={scaleY(shot.carryDistance)}
              x2={scaleX(shot.lateralDeviation)}
              y2={scaleY(shot.carryDistance)}
              stroke="#f59e0b"
              strokeWidth="1.5"
              strokeDasharray="2 2"
            />
            {/* Landing dot */}
            <circle
              cx={scaleX(shot.lateralDeviation)}
              cy={scaleY(shot.carryDistance)}
              r="4.5"
              fill={theme.hex}
              stroke="#0f172a"
              strokeWidth="2"
            />
          </g>

          {/* Active Live Scrub Ball */}
          <circle
            cx={scaleX(activePt.x)}
            cy={scaleY(activePt.z)}
            r="6"
            fill="#ffffff"
            stroke={theme.hex}
            strokeWidth="2.5"
            filter="url(#topGlow)"
          />

          {/* Tee origin */}
          <circle cx={scaleX(0)} cy={scaleY(0)} r="4" fill="#10b981" />
        </svg>
      </div>

      {/* Bottom Summary Bar */}
      <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs font-mono">
        <div className="flex items-center gap-1.5 text-slate-400">
          <span>Lateral Deviation:</span>
          <span
            className={`font-bold ${
              shot.lateralDeviation > 0 ? 'text-amber-400' : shot.lateralDeviation < 0 ? 'text-blue-400' : 'text-emerald-400'
            }`}
          >
            {shot.lateralDeviation > 0
              ? `${fmtDist(shot.lateralDeviation, distanceUnit)} Right (Push/Fade)`
              : shot.lateralDeviation < 0
              ? `${fmtDist(Math.abs(shot.lateralDeviation), distanceUnit)} Left (Pull/Draw)`
              : `${fmtDist(0, distanceUnit)} (Dead Straight)`}
          </span>
        </div>
        <div className="text-slate-400">
          <span>Face-to-Path: </span>
          <span className="font-bold text-slate-200">{shot.faceToPath > 0 ? `+${shot.faceToPath}°` : `${shot.faceToPath}°`}</span>
        </div>
      </div>
    </div>
  );
};
