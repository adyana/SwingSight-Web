import React, { useState, useMemo } from 'react';
import { ShotTelemetry, ClubSpec, ClubMatrixRow } from '../../types/golf';
import { GOLF_CLUBS } from '../../data/golfClubs';
import { Target, Layers, ArrowRightLeft } from 'lucide-react';
import { useDistanceUnit, fmtDist, fmtDistDelta, fmtHeightFt, heightValue, fmtSpeed, fmtSpeedDelta } from '../../utils/units';

interface DispersionClubMatrixProps {
  currentShot: ShotTelemetry;
  shotHistory: ShotTelemetry[];
  onSelectClub: (club: ClubSpec) => void;
  onSetComparisonShots: (shotA: ShotTelemetry, shotB: ShotTelemetry) => void;
}

export const DispersionClubMatrix: React.FC<DispersionClubMatrixProps> = ({
  currentShot,
  shotHistory,
  onSelectClub,
  onSetComparisonShots,
}) => {
  const distanceUnit = useDistanceUnit();
  const [activeTab, setActiveTab] = useState<'grid' | 'matrix' | 'comparison'>('grid');
  const [selectedClubFilter, setSelectedClubFilter] = useState<string>('all');
  const [compareShotAId, setCompareShotAId] = useState<string>(shotHistory[0]?.id || currentShot.id);
  const [compareShotBId, setCompareShotBId] = useState<string>(
    shotHistory[1]?.id || (shotHistory[0] ? shotHistory[0].id : currentShot.id)
  );

  // Compute Club Matrix aggregated rows
  const clubMatrixRows: ClubMatrixRow[] = useMemo(() => {
    return GOLF_CLUBS.map((club) => {
      const clubShots = shotHistory.filter((s) => s.club.id === club.id);
      if (clubShots.length === 0) {
        // Fallback default tour-calibrated expectations
        return {
          club,
          shotsCount: 0,
          avgCarry: Math.round(club.defaultSpeed * 2.3),
          avgTotal: Math.round(club.defaultSpeed * 2.5),
          avgBallSpeed: parseFloat((club.defaultSpeed * club.defaultSmashFactor).toFixed(1)),
          avgLaunchAngle: parseFloat((club.defaultLoft * 0.75 + club.defaultAttackAngle * 0.25).toFixed(1)),
          avgSpinRate: club.defaultSpin,
          dispersionYards: 8.5,
        };
      }

      const count = clubShots.length;
      const sumCarry = clubShots.reduce((acc, s) => acc + s.carryDistance, 0);
      const sumTotal = clubShots.reduce((acc, s) => acc + s.totalDistance, 0);
      const sumBallSpeed = clubShots.reduce((acc, s) => acc + s.ballSpeed, 0);
      const sumLaunch = clubShots.reduce((acc, s) => acc + s.launchAngle, 0);
      const sumSpin = clubShots.reduce((acc, s) => acc + s.spinRate, 0);
      
      // Calculate dispersion (standard deviation of lateral deviation)
      const meanLat = clubShots.reduce((acc, s) => acc + s.lateralDeviation, 0) / count;
      const varianceLat = clubShots.reduce((acc, s) => acc + Math.pow(s.lateralDeviation - meanLat, 2), 0) / count;
      const dispersion = parseFloat((Math.sqrt(varianceLat) * 2).toFixed(1)) || 4.2;

      return {
        club,
        shotsCount: count,
        avgCarry: Math.round(sumCarry / count),
        avgTotal: Math.round(sumTotal / count),
        avgBallSpeed: parseFloat((sumBallSpeed / count).toFixed(1)),
        avgLaunchAngle: parseFloat((sumLaunch / count).toFixed(1)),
        avgSpinRate: Math.round(sumSpin / count),
        dispersionYards: dispersion,
      };
    });
  }, [shotHistory]);

  // Comparison shots
  const shotA = shotHistory.find((s) => s.id === compareShotAId) || currentShot;
  const shotB = shotHistory.find((s) => s.id === compareShotBId) || shotHistory[0] || currentShot;

  // Filtered shots for dispersion grid
  const displayedShots = useMemo(() => {
    if (selectedClubFilter === 'all') return shotHistory;
    return shotHistory.filter((s) => s.club.id === selectedClubFilter);
  }, [shotHistory, selectedClubFilter]);

  return (
    <div id="dispersion-club-matrix-section" className="w-full bg-slate-900/40 backdrop-blur-md rounded-xl p-4 border border-slate-800 shadow-md flex flex-col gap-3.5">
      {/* Tab Switcher Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800">
          <button
            id="tab-dispersion-grid"
            onClick={() => setActiveTab('grid')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono transition-all ${
              activeTab === 'grid' ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            Dispersion Grid
          </button>
          <button
            id="tab-club-matrix"
            onClick={() => setActiveTab('matrix')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono transition-all ${
              activeTab === 'matrix' ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Club Matrix
          </button>
          <button
            id="tab-dual-comparison"
            onClick={() => setActiveTab('comparison')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono transition-all ${
              activeTab === 'comparison' ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            Dual Comparison
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
          <span className="text-[10px] uppercase text-slate-500">Logged Shots:</span>
          <span className="font-bold text-emerald-400">{shotHistory.length}</span>
        </div>
      </div>

      {/* TAB 1: RANGE DISPERSION GRID */}
      {activeTab === 'grid' && (
        <div className="flex flex-col gap-3">
          {/* Club Filter Pills */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] text-slate-500 uppercase font-mono mr-1">Filter:</span>
            <button
              id="filter-club-all"
              onClick={() => setSelectedClubFilter('all')}
              className={`px-2 py-0.5 text-xs font-mono rounded transition-all ${
                selectedClubFilter === 'all'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              All
            </button>
            {GOLF_CLUBS.map((c) => (
              <button
                key={c.id}
                id={`filter-club-${c.id}`}
                onClick={() => setSelectedClubFilter(c.id)}
                className={`px-2 py-0.5 text-xs font-mono rounded transition-all ${
                  selectedClubFilter === c.id
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {c.shortName}
              </button>
            ))}
          </div>

          {/* SVG Range Radar Dispersion Chart */}
          <div className="relative w-full h-[380px] bg-slate-950 rounded-xl border border-slate-800 p-3 flex items-center justify-center">
            <svg viewBox="0 0 600 400" className="w-full h-full select-none block">
              <defs>
                <radialGradient id="targetGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                </radialGradient>
              </defs>

              {/* Grid Background Lines (Distance 50, 100, 150, 200, 250, 300, 350) */}
              {[50, 100, 150, 200, 250, 300, 350].map((dist) => {
                // Map dist (0-360) to Y (380 to 20)
                const yPos = 380 - (dist / 360) * 350;
                return (
                  <g key={`disp-dist-${dist}`}>
                    <line x1="60" y1={yPos} x2="540" y2={yPos} stroke="#1e293b" strokeWidth="1" strokeDasharray="4 4" />
                    <text x="45" y={yPos + 4} className="text-[10px] fill-slate-500 font-mono" textAnchor="end">
                      {dist}y
                    </text>
                  </g>
                );
              })}

              {/* Center Target Line */}
              <line x1="300" y1="20" x2="300" y2="380" stroke="#334155" strokeWidth="1.5" strokeDasharray="6 4" />
              <text x="300" y="395" textAnchor="middle" className="text-[10px] fill-emerald-400 font-bold font-mono">
                0 Center Pin
              </text>

              {/* Lateral Guideline markings (±20y, ±40y) */}
              {[-40, -20, 20, 40].map((lat) => {
                const xPos = 300 + (lat / 50) * 200;
                return (
                  <g key={`disp-lat-${lat}`}>
                    <line x1={xPos} y1="20" x2={xPos} y2="380" stroke="#1e293b" strokeWidth="1" strokeDasharray="2 4" />
                    <text x={xPos} y="395" textAnchor="middle" className="text-[9px] fill-slate-500 font-mono">
                      {lat > 0 ? `+${lat}y` : `${lat}y`}
                    </text>
                  </g>
                );
              })}

              {/* Confidence Dispersion Ellipse for displayed shots */}
              {displayedShots.length >= 2 && (
                (() => {
                  const meanZ = displayedShots.reduce((a, s) => a + s.carryDistance, 0) / displayedShots.length;
                  const meanX = displayedShots.reduce((a, s) => a + s.lateralDeviation, 0) / displayedShots.length;
                  const cx = 300 + (meanX / 50) * 200;
                  const cy = 380 - (meanZ / 360) * 350;

                  return (
                    <g>
                      {/* Dispersion Ellipse (1.5 Sigma) */}
                      <ellipse
                        cx={cx}
                        cy={cy}
                        rx="35"
                        ry="22"
                        fill="url(#targetGlow)"
                        stroke="#10b981"
                        strokeWidth="1.5"
                        strokeDasharray="4 2"
                      />
                      {/* Mean centroid mark */}
                      <circle cx={cx} cy={cy} r="4" fill="#facc15" />
                      <text x={cx + 8} y={cy - 6} className="text-[10px] fill-amber-300 font-bold font-mono">
                        Mean ({meanZ.toFixed(0)}y)
                      </text>
                    </g>
                  );
                })()
              )}

              {/* Historical Shot Dots */}
              {displayedShots.map((shot, idx) => {
                const xPos = 300 + (shot.lateralDeviation / 50) * 200;
                const yPos = 380 - (shot.carryDistance / 360) * 350;
                const isCurrent = shot.id === currentShot.id;

                return (
                  <g key={`shot-dot-${shot.id}-${idx}`}>
                    <circle
                      cx={xPos}
                      cy={yPos}
                      r={isCurrent ? '6' : '4'}
                      fill={isCurrent ? '#ffffff' : shot.club.color || '#10b981'}
                      stroke={isCurrent ? '#10b981' : '#0f172a'}
                      strokeWidth="2"
                    />
                    {isCurrent && (
                      <circle
                        cx={xPos}
                        cy={yPos}
                        r="10"
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="1.5"
                        className="animate-ping"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* TAB 2: CLUB-BY-CLUB YARDAGE MATRIX */}
      {activeTab === 'matrix' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-slate-800 text-slate-500 uppercase text-[9px] tracking-widest">
                <th className="pb-2.5 pl-2">Club</th>
                <th className="pb-2.5">Shots</th>
                <th className="pb-2.5 text-emerald-400">Avg Carry</th>
                <th className="pb-2.5">Avg Total</th>
                <th className="pb-2.5">Ball Speed</th>
                <th className="pb-2.5">Launch</th>
                <th className="pb-2.5">Spin</th>
                <th className="pb-2.5">Dispersion</th>
                <th className="pb-2.5 text-right pr-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {clubMatrixRows.map((row) => {
                const isCurrent = currentShot.club.id === row.club.id;
                return (
                  <tr
                    key={row.club.id}
                    className={`hover:bg-slate-800/40 transition-colors ${isCurrent ? 'bg-emerald-500/10' : ''}`}
                  >
                    <td className="py-2.5 pl-2 font-bold text-slate-200 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: row.club.color }} />
                      {row.club.name}
                    </td>
                    <td className="py-2.5 text-slate-400">{row.shotsCount}</td>
                    <td className="py-2.5 font-bold text-emerald-400">{fmtDist(row.avgCarry, distanceUnit, 0)}</td>
                    <td className="py-2.5 text-slate-200">{fmtDist(row.avgTotal, distanceUnit, 0)}</td>
                    <td className="py-2.5 text-slate-300">{fmtSpeed(row.avgBallSpeed, distanceUnit, 0)}</td>
                    <td className="py-2.5 text-white">{row.avgLaunchAngle}°</td>
                    <td className="py-2.5 text-white">{row.avgSpinRate} RPM</td>
                    <td className="py-2.5 text-slate-400">±{fmtDist(row.dispersionYards, distanceUnit)}</td>
                    <td className="py-2.5 text-right pr-2">
                      <button
                        id={`btn-select-club-${row.club.id}`}
                        onClick={() => onSelectClub(row.club)}
                        className={`px-2.5 py-0.5 text-xs rounded font-medium transition-all ${
                          isCurrent
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
                        }`}
                      >
                        {isCurrent ? 'Active' : 'Select'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: DUAL-SWING COMPARISON TOOL */}
      {activeTab === 'comparison' && (
        <div className="flex flex-col gap-5">
          {/* Shot Selectors for A & B */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Swing A Selector */}
            <div className="bg-slate-950 p-4 rounded-xl border border-emerald-500/40 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Swing A (Primary)
                </span>
                <span className="text-xs font-mono text-slate-400">{shotA.shotName}</span>
              </div>
              <select
                id="select-compare-shot-a"
                value={compareShotAId}
                onChange={(e) => {
                  setCompareShotAId(e.target.value);
                  const selectedA = shotHistory.find((s) => s.id === e.target.value) || currentShot;
                  onSetComparisonShots(selectedA, shotB);
                }}
                className="bg-slate-900 border border-slate-700 text-white font-mono text-xs px-3 py-2 rounded-lg"
              >
                {shotHistory.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shotName} - {fmtDist(s.carryDistance, distanceUnit, 0)} ({fmtSpeed(s.clubheadSpeed, distanceUnit, 0)})
                  </option>
                ))}
              </select>
            </div>

            {/* Swing B Selector */}
            <div className="bg-slate-950 p-4 rounded-xl border border-pink-500/40 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-pink-400 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                  Swing B (Comparison)
                </span>
                <span className="text-xs font-mono text-slate-400">{shotB.shotName}</span>
              </div>
              <select
                id="select-compare-shot-b"
                value={compareShotBId}
                onChange={(e) => {
                  setCompareShotBId(e.target.value);
                  const selectedB = shotHistory.find((s) => s.id === e.target.value) || shotHistory[0] || currentShot;
                  onSetComparisonShots(shotA, selectedB);
                }}
                className="bg-slate-900 border border-slate-700 text-white font-mono text-xs px-3 py-2 rounded-lg"
              >
                {shotHistory.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shotName} - {fmtDist(s.carryDistance, distanceUnit, 0)} ({fmtSpeed(s.clubheadSpeed, distanceUnit, 0)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Side-by-Side Comparison Telemetry Table with Delta Badges */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider">
                  <th className="pb-3 pl-3">Metric</th>
                  <th className="pb-3 text-emerald-400">Swing A</th>
                  <th className="pb-3 text-pink-400">Swing B</th>
                  <th className="pb-3 text-right pr-3">Delta (A vs B)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {/* Carry Distance */}
                <tr>
                  <td className="py-2.5 pl-3 text-slate-400 font-semibold">Carry Distance</td>
                  <td className="py-2.5 font-bold text-emerald-400">{fmtDist(shotA.carryDistance, distanceUnit)}</td>
                  <td className="py-2.5 font-bold text-pink-400">{fmtDist(shotB.carryDistance, distanceUnit)}</td>
                  <td className="py-2.5 text-right pr-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        shotA.carryDistance >= shotB.carryDistance ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                      }`}
                    >
                      {fmtDistDelta(shotA.carryDistance - shotB.carryDistance, distanceUnit)}
                    </span>
                  </td>
                </tr>

                {/* Total Distance */}
                <tr>
                  <td className="py-2.5 pl-3 text-slate-400 font-semibold">Total Distance</td>
                  <td className="py-2.5 text-slate-200">{fmtDist(shotA.totalDistance, distanceUnit)}</td>
                  <td className="py-2.5 text-slate-200">{fmtDist(shotB.totalDistance, distanceUnit)}</td>
                  <td className="py-2.5 text-right pr-3">
                    <span className="text-slate-300 font-bold">
                      {fmtDistDelta(shotA.totalDistance - shotB.totalDistance, distanceUnit)}
                    </span>
                  </td>
                </tr>

                {/* Ball Speed */}
                <tr>
                  <td className="py-2.5 pl-3 text-slate-400 font-semibold">Ball Speed</td>
                  <td className="py-2.5 text-slate-200">{fmtSpeed(shotA.ballSpeed, distanceUnit)}</td>
                  <td className="py-2.5 text-slate-200">{fmtSpeed(shotB.ballSpeed, distanceUnit)}</td>
                  <td className="py-2.5 text-right pr-3">
                    <span className="text-slate-300">
                      {fmtSpeedDelta(shotA.ballSpeed - shotB.ballSpeed, distanceUnit)}
                    </span>
                  </td>
                </tr>

                {/* Smash Factor */}
                <tr>
                  <td className="py-2.5 pl-3 text-slate-400 font-semibold">Smash Factor</td>
                  <td className="py-2.5 text-slate-200">{shotA.smashFactor}</td>
                  <td className="py-2.5 text-slate-200">{shotB.smashFactor}</td>
                  <td className="py-2.5 text-right pr-3">
                    <span className="text-slate-300">
                      {(shotA.smashFactor - shotB.smashFactor).toFixed(2)}
                    </span>
                  </td>
                </tr>

                {/* Launch Angle */}
                <tr>
                  <td className="py-2.5 pl-3 text-slate-400 font-semibold">Launch Angle</td>
                  <td className="py-2.5 text-cyan-400">{shotA.launchAngle}°</td>
                  <td className="py-2.5 text-cyan-400">{shotB.launchAngle}°</td>
                  <td className="py-2.5 text-right pr-3">
                    <span className="text-cyan-300">
                      {shotA.launchAngle - shotB.launchAngle > 0 ? `+${(shotA.launchAngle - shotB.launchAngle).toFixed(1)}°` : `${(shotA.launchAngle - shotB.launchAngle).toFixed(1)}°`}
                    </span>
                  </td>
                </tr>

                {/* Spin Rate */}
                <tr>
                  <td className="py-2.5 pl-3 text-slate-400 font-semibold">Spin Rate</td>
                  <td className="py-2.5 text-amber-400">{shotA.spinRate} RPM</td>
                  <td className="py-2.5 text-amber-400">{shotB.spinRate} RPM</td>
                  <td className="py-2.5 text-right pr-3">
                    <span className="text-amber-300">
                      {shotA.spinRate - shotB.spinRate > 0 ? `+${shotA.spinRate - shotB.spinRate}` : shotA.spinRate - shotB.spinRate} RPM
                    </span>
                  </td>
                </tr>

                {/* Swing Path */}
                <tr>
                  <td className="py-2.5 pl-3 text-slate-400 font-semibold">Swing Path</td>
                  <td className="py-2.5 text-slate-200">{shotA.swingPath > 0 ? `+${shotA.swingPath}°` : `${shotA.swingPath}°`}</td>
                  <td className="py-2.5 text-slate-200">{shotB.swingPath > 0 ? `+${shotB.swingPath}°` : `${shotB.swingPath}°`}</td>
                  <td className="py-2.5 text-right pr-3">
                    <span className="text-slate-300">
                      {(shotA.swingPath - shotB.swingPath).toFixed(1)}°
                    </span>
                  </td>
                </tr>

                {/* Apex Altitude */}
                <tr>
                  <td className="py-2.5 pl-3 text-slate-400 font-semibold">Apex Height</td>
                  <td className="py-2.5 text-purple-400">{fmtHeightFt(shotA.apexHeight, distanceUnit)}</td>
                  <td className="py-2.5 text-purple-400">{fmtHeightFt(shotB.apexHeight, distanceUnit)}</td>
                  <td className="py-2.5 text-right pr-3">
                    <span className="text-purple-300">
                      {(() => { const d = shotA.apexHeight - shotB.apexHeight; const v = heightValue(d, distanceUnit); return `${v > 0 ? '+' : ''}${v} ${distanceUnit === 'm' ? 'm' : 'ft'}`; })()}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
