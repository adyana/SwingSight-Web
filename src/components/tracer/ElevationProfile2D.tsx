import React, { useMemo } from 'react';
import { ShotTelemetry, TracerThemeConfig } from '../../types/golf';
import { useDistanceUnit, fmtDist, fmtHeightFt, heightValue, distValue } from '../../utils/units';

interface ElevationProfile2DProps {
  shot: ShotTelemetry;
  theme: TracerThemeConfig;
  progress: number; // 0.0 to 1.0
  secondaryShot?: ShotTelemetry | null;
  secondaryTheme?: TracerThemeConfig | null;
}

export const ElevationProfile2D: React.FC<ElevationProfile2DProps> = ({
  shot,
  theme,
  progress,
  secondaryShot,
  secondaryTheme,
}) => {
  const distanceUnit = useDistanceUnit();
  const width = 800;
  const height = 240;
  const padLeft = 55;
  const padRight = 45;
  const padBottom = 35;
  const padTop = 30;

  // Maximum scales
  const maxDistance = Math.max(350, Math.ceil((shot.totalDistance + 30) / 50) * 50);
  const maxHeight = Math.max(140, Math.ceil((shot.apexHeight + 25) / 25) * 25);

  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const scaleX = (distYds: number) => padLeft + (distYds / maxDistance) * plotWidth;
  const scaleY = (altFt: number) => padTop + plotHeight - (altFt / maxHeight) * plotHeight;

  // SVG Path for Primary Shot
  const mainPath = useMemo(() => {
    if (!shot.trajectoryPoints || shot.trajectoryPoints.length < 2) return '';
    return shot.trajectoryPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${scaleX(pt.z).toFixed(1)} ${scaleY(pt.y).toFixed(1)}`)
      .join(' ');
  }, [shot, maxDistance, maxHeight]);

  // SVG Path for Secondary Shot (if comparing)
  const secondaryPath = useMemo(() => {
    if (!secondaryShot || !secondaryShot.trajectoryPoints || secondaryShot.trajectoryPoints.length < 2) return '';
    return secondaryShot.trajectoryPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${scaleX(pt.z).toFixed(1)} ${scaleY(pt.y).toFixed(1)}`)
      .join(' ');
  }, [secondaryShot, maxDistance, maxHeight]);

  // Active point based on progress
  const activeIdx = Math.max(0, Math.min(shot.trajectoryPoints.length - 1, Math.floor(progress * (shot.trajectoryPoints.length - 1))));
  const activePt = shot.trajectoryPoints[activeIdx] || shot.trajectoryPoints[0];

  // Apex Point
  const apexPt = useMemo(() => {
    let max = shot.trajectoryPoints[0];
    shot.trajectoryPoints.forEach((p) => {
      if (p.y > max.y) max = p;
    });
    return max;
  }, [shot]);

  // Height Grid Lines (e.g. 0, 25, 50, 75, 100, 125, 150)
  const heightTicks = useMemo(() => {
    const ticks = [];
    for (let h = 0; h <= maxHeight; h += 25) {
      ticks.push(h);
    }
    return ticks;
  }, [maxHeight]);

  // Distance Grid Lines (e.g. 0, 50, 100, 150, 200, 250, 300, 350)
  const distTicks = useMemo(() => {
    const ticks = [];
    for (let d = 0; d <= maxDistance; d += 50) {
      ticks.push(d);
    }
    return ticks;
  }, [maxDistance]);

  return (
    <div id="elevation-profile-2d" className="w-full bg-slate-900/40 backdrop-blur-md rounded-xl p-4 border border-slate-800 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400" />
          <h3 className="text-xs font-bold text-white uppercase tracking-widest font-mono">Side Elevation Launch Profile</h3>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono text-slate-400">
          <div>
            <span className="text-slate-500">LAUNCH:</span>{' '}
            <span className="font-bold text-white">{shot.launchAngle}°</span>
          </div>
          <div>
            <span className="text-slate-500">APEX:</span>{' '}
            <span className="font-bold text-amber-400">{fmtHeightFt(shot.apexHeight, distanceUnit)}</span>
          </div>
          <div>
            <span className="text-slate-500">DESCENT:</span>{' '}
            <span className="font-bold text-emerald-400">{shot.landingAngle}°</span>
          </div>
        </div>
      </div>

      <div className="relative w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block select-none">
          <defs>
            {/* Gradient fill under trajectory curve */}
            <linearGradient id="elevationGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={theme.hex} stopOpacity="0.35" />
              <stop offset="100%" stopColor={theme.hex} stopOpacity="0.0" />
            </linearGradient>
            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Grid lines - Height */}
          {heightTicks.map((h) => (
            <g key={`h-${h}`}>
              <line
                x1={padLeft}
                y1={scaleY(h)}
                x2={width - padRight}
                y2={scaleY(h)}
                stroke="#1e293b"
                strokeWidth="1"
                strokeDasharray={h === 0 ? 'none' : '4 4'}
              />
              <text
                x={padLeft - 8}
                y={scaleY(h) + 4}
                textAnchor="end"
                className="text-[10px] fill-slate-500 font-mono"
              >
                {distanceUnit === 'm' ? `${heightValue(h, 'm', 0)}m` : `${h}ft`}
              </text>
            </g>
          ))}

          {/* Grid lines - Distance */}
          {distTicks.map((d) => (
            <g key={`d-${d}`}>
              <line
                x1={scaleX(d)}
                y1={padTop}
                x2={scaleX(d)}
                y2={height - padBottom}
                stroke="#1e293b"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <text
                x={scaleX(d)}
                y={height - padBottom + 16}
                textAnchor="middle"
                className="text-[10px] fill-slate-500 font-mono"
              >
                {distanceUnit === 'm' ? `${distValue(d, 'm', 0)}m` : `${d}y`}
              </text>
            </g>
          ))}

          {/* Ground Baseline */}
          <line
            x1={padLeft}
            y1={scaleY(0)}
            x2={width - padRight}
            y2={scaleY(0)}
            stroke="#10b981"
            strokeWidth="2"
          />

          {/* Launch Angle Vector Arc from Tee */}
          <g>
            <line
              x1={scaleX(0)}
              y1={scaleY(0)}
              x2={scaleX(35)}
              y2={scaleY(35 * Math.tan((shot.launchAngle * Math.PI) / 180) * 3)}
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <text
              x={scaleX(15)}
              y={scaleY(12)}
              className="text-[10px] fill-cyan-400 font-bold font-mono"
            >
              {shot.launchAngle}°
            </text>
          </g>

          {/* Secondary Shot Trajectory (Comparison) */}
          {secondaryPath && secondaryShot && (
            <path
              d={secondaryPath}
              fill="none"
              stroke={secondaryTheme?.hex || '#ec4899'}
              strokeWidth="2"
              strokeDasharray="5 3"
              opacity="0.75"
            />
          )}

          {/* Primary Trajectory Area Fill */}
          <path
            d={`${mainPath} L ${scaleX(shot.totalDistance)} ${scaleY(0)} L ${scaleX(0)} ${scaleY(0)} Z`}
            fill="url(#elevationGrad)"
          />

          {/* Primary Trajectory Line */}
          <path
            d={mainPath}
            fill="none"
            stroke={theme.hex}
            strokeWidth="3.5"
            strokeLinecap="round"
            filter="url(#glow)"
          />

          {/* Apex Point Marker & Line */}
          <g>
            <line
              x1={scaleX(apexPt.z)}
              y1={scaleY(apexPt.y)}
              x2={scaleX(apexPt.z)}
              y2={scaleY(0)}
              stroke="#facc15"
              strokeWidth="1.5"
              strokeDasharray="2 2"
            />
            <circle
              cx={scaleX(apexPt.z)}
              cy={scaleY(apexPt.y)}
              r="4.5"
              fill="#facc15"
              stroke="#0f172a"
              strokeWidth="2"
            />
            {/* Apex Badge */}
            <rect
              x={scaleX(apexPt.z) - 34}
              y={scaleY(apexPt.y) - 22}
              width="68"
              height="16"
              rx="4"
              fill="#0f172a"
              stroke="#facc15"
              strokeWidth="1"
            />
            <text
              x={scaleX(apexPt.z)}
              y={scaleY(apexPt.y) - 11}
              textAnchor="middle"
              className="text-[10px] fill-amber-400 font-bold font-mono"
            >
              Apex {fmtHeightFt(apexPt.y, distanceUnit, 0)}
            </text>
          </g>

          {/* Carry Touchdown Marker */}
          <g>
            <circle
              cx={scaleX(shot.carryDistance)}
              cy={scaleY(0)}
              r="4"
              fill="#10b981"
              stroke="#0f172a"
              strokeWidth="2"
            />
            <text
              x={scaleX(shot.carryDistance)}
              y={scaleY(0) - 8}
              textAnchor="middle"
              className="text-[10px] fill-emerald-400 font-bold font-mono"
            >
              Carry {fmtDist(shot.carryDistance, distanceUnit, 0)}
            </text>
          </g>

          {/* Total Distance Rollout Flag */}
          {shot.totalDistance > shot.carryDistance + 2 && (
            <g>
              <circle
                cx={scaleX(shot.totalDistance)}
                cy={scaleY(0)}
                r="3.5"
                fill="#ffffff"
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              <text
                x={scaleX(shot.totalDistance)}
                y={scaleY(0) + 14}
                textAnchor="middle"
                className="text-[9px] fill-slate-300 font-mono"
              >
                Tot {fmtDist(shot.totalDistance, distanceUnit, 0)}
              </text>
            </g>
          )}

          {/* Active Live Scrub Ball */}
          <g>
            <circle
              cx={scaleX(activePt.z)}
              cy={scaleY(activePt.y)}
              r="6"
              fill="#ffffff"
              stroke={theme.hex}
              strokeWidth="2.5"
              filter="url(#glow)"
            />
          </g>
        </svg>
      </div>
    </div>
  );
};
