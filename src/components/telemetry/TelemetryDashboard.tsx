import React from 'react';
import { ShotTelemetry, ClubSpec, ShotPreset } from '../../types/golf';
import { GOLF_CLUBS, SHOT_PRESETS } from '../../data/golfClubs';
import { Zap, Sliders, Target } from 'lucide-react';
import { useDistanceUnit, distValue, heightValue, fmtDist, fmtSpeed, speedValue, displayToMph, speedLabel, distUnitLabel, heightUnitLabel } from '../../utils/units';

interface TelemetryDashboardProps {
  shot: ShotTelemetry;
  selectedClub: ClubSpec;
  clubheadSpeed: number;
  attackAngle: number;
  swingPath: number;
  faceAngle: number;
  onClubChange: (club: ClubSpec) => void;
  onSpeedChange: (speed: number) => void;
  onAttackAngleChange: (aoa: number) => void;
  onSwingPathChange: (path: number) => void;
  onFaceAngleChange: (face: number) => void;
  onPresetSelect: (preset: ShotPreset) => void;
  onTriggerNewShot: () => void;
}

export const TelemetryDashboard: React.FC<TelemetryDashboardProps> = ({
  shot,
  selectedClub,
  clubheadSpeed,
  attackAngle,
  swingPath,
  faceAngle,
  onClubChange,
  onSpeedChange,
  onAttackAngleChange,
  onSwingPathChange,
  onFaceAngleChange,
  onPresetSelect,
  onTriggerNewShot,
}) => {
  const distanceUnit = useDistanceUnit();
  return (
    <div id="telemetry-dashboard" className="w-full flex flex-col gap-4">
      {/* Top Bar: Club Selector & Preset Bar */}
      <div className="bg-slate-900/40 backdrop-blur-md rounded-xl p-3.5 border border-slate-800 shadow-md flex flex-wrap items-center justify-between gap-3">
        {/* Club Selection Dropdown */}
        <div className="flex items-center gap-3">
          <label htmlFor="club-selector-select" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">
            Active Club:
          </label>
          <select
            id="club-selector-select"
            value={selectedClub.id}
            onChange={(e) => {
              const c = GOLF_CLUBS.find((club) => club.id === e.target.value);
              if (c) onClubChange(c);
            }}
            className="bg-slate-950 border border-slate-800 text-white font-medium text-xs px-3 py-1.5 rounded-lg focus:outline-none focus:border-emerald-500 transition-colors shadow-inner"
          >
            {GOLF_CLUBS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (Loft: {c.defaultLoft}°)
              </option>
            ))}
          </select>
        </div>

        {/* Preset Shot Shapes Quick Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest font-mono mr-1 flex items-center gap-1">
            <Target className="w-3 h-3 text-emerald-400" />
            Presets:
          </span>
          {SHOT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              id={`preset-btn-${preset.id}`}
              onClick={() => onPresetSelect(preset)}
              className="px-2 py-1 text-[11px] font-mono rounded bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-800 hover:border-slate-700 transition-all active:scale-95"
              title={preset.description}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Primary Launch Monitor HUD Metric Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {/* Ball Speed */}
        <div className="bg-slate-900/40 rounded-xl p-3 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500 font-mono">Ball Speed</div>
          <div className="flex items-baseline gap-1 my-1">
            <span className="text-2xl font-bold text-white font-mono tracking-tight">{speedValue(shot.ballSpeed, distanceUnit)}</span>
            <span className="text-[10px] font-normal text-slate-400 font-mono">{speedLabel(distanceUnit).toUpperCase()}</span>
          </div>
          <div className="text-[9px] text-slate-500 font-mono">Club: {fmtSpeed(shot.clubheadSpeed, distanceUnit, 0)}</div>
        </div>

        {/* Smash Factor */}
        <div className="bg-slate-900/40 rounded-xl p-3 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500 font-mono">Smash Factor</div>
          <div className="flex items-baseline gap-1 my-1">
            <span className="text-2xl font-bold text-emerald-400 font-mono tracking-tight">{shot.smashFactor}</span>
          </div>
          <div className="text-[9px] text-emerald-500 font-mono font-medium">
            {shot.smashFactor >= 1.48 ? 'Tour Elite 99%' : shot.smashFactor >= 1.42 ? 'Solid Strike' : 'Low Efficiency'}
          </div>
        </div>

        {/* Launch Angle */}
        <div className="bg-slate-900/40 rounded-xl p-3 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500 font-mono">Launch Angle</div>
          <div className="flex items-baseline gap-1 my-1">
            <span className="text-2xl font-bold text-white font-mono tracking-tight">{shot.launchAngle}°</span>
          </div>
          <div className="text-[9px] text-slate-500 font-mono">Dyn Loft: {shot.dynamicLoft}°</div>
        </div>

        {/* Spin Rate */}
        <div className="bg-slate-900/40 rounded-xl p-3 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500 font-mono">Backspin</div>
          <div className="flex items-baseline gap-1 my-1">
            <span className="text-2xl font-bold text-white font-mono tracking-tight">{shot.spinRate}</span>
            <span className="text-[10px] font-normal text-slate-400 font-mono">RPM</span>
          </div>
          <div className="text-[9px] text-slate-500 font-mono">
            Side: {shot.sidespin > 0 ? `+${shot.sidespin}` : shot.sidespin}
          </div>
        </div>

        {/* Carry Distance */}
        <div className="bg-slate-900/40 rounded-xl p-3 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500 font-mono">Total Dist</div>
          <div className="flex items-baseline gap-1 my-1">
            <span className="text-2xl font-bold text-emerald-400 font-mono tracking-tight">{distValue(shot.totalDistance, distanceUnit)}</span>
            <span className="text-[10px] font-normal text-slate-400 font-mono">{distUnitLabel(distanceUnit).toUpperCase()}</span>
          </div>
          <div className="text-[9px] text-slate-500 font-mono">Carry: {fmtDist(shot.carryDistance, distanceUnit)}</div>
        </div>

        {/* Apex Altitude */}
        <div className="bg-slate-900/40 rounded-xl p-3 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500 font-mono">Apex Height</div>
          <div className="flex items-baseline gap-1 my-1">
            <span className="text-2xl font-bold text-white font-mono tracking-tight">{heightValue(shot.apexHeight, distanceUnit)}</span>
            <span className="text-[10px] font-normal text-slate-400 font-mono">{heightUnitLabel(distanceUnit).toUpperCase()}</span>
          </div>
          <div className="text-[9px] text-slate-500 font-mono">Hang: {shot.hangTime}s</div>
        </div>
      </div>

      {/* Interactive Physics & Delivery Sliders Panel */}
      <div className="bg-slate-900/40 backdrop-blur-md rounded-xl p-4 border border-slate-800 shadow-md">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sliders className="w-3.5 h-3.5 text-emerald-400" />
            <h3 className="text-xs font-bold text-slate-200 uppercase tracking-widest font-mono">
              Delivery Inputs (Entered by You)
            </h3>
          </div>
          <button
            id="btn-recalculate-shot"
            onClick={onTriggerNewShot}
            className="flex items-center gap-1.5 px-3 py-1 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border border-emerald-500/40 text-xs font-mono font-semibold rounded-lg transition-all active:scale-95"
          >
            <Zap className="w-3 h-3" />
            RECALCULATE
          </button>
        </div>
        <p className="text-[11px] text-slate-400 mb-4 -mt-1">
          Values you set here drive the simulated flight — they are
          entered by you, not measured from video.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Clubhead Speed Slider */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs font-mono">
              <span className="text-slate-400">Clubhead Speed</span>
              <span className="text-emerald-400 font-bold">{fmtSpeed(clubheadSpeed, distanceUnit, 0)}</span>
            </div>
            <input
              id="slider-clubhead-speed"
              type="range"
              min={speedValue(50, distanceUnit, 0)}
              max={speedValue(140, distanceUnit, 0)}
              step={1}
              value={speedValue(clubheadSpeed, distanceUnit, 0)}
              onChange={(e) => onSpeedChange(displayToMph(parseFloat(e.target.value), distanceUnit))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>{fmtSpeed(50, distanceUnit, 0)}</span>
              <span>PGA Avg: {speedValue(114, distanceUnit, 0)}</span>
              <span>{fmtSpeed(140, distanceUnit, 0)}</span>
            </div>
          </div>

          {/* Attack Angle Slider */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs font-mono">
              <span className="text-slate-400">Attack Angle</span>
              <span className={`font-bold ${attackAngle > 0 ? 'text-cyan-400' : 'text-amber-400'}`}>
                {attackAngle > 0 ? `+${attackAngle}° (Up)` : `${attackAngle}° (Down)`}
              </span>
            </div>
            <input
              id="slider-attack-angle"
              type="range"
              min={-8.0}
              max={8.0}
              step={0.2}
              value={attackAngle}
              onChange={(e) => onAttackAngleChange(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>-8° (Steep)</span>
              <span>0° (Level)</span>
              <span>+8° (Ascending)</span>
            </div>
          </div>

          {/* Swing Path Slider */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs font-mono">
              <span className="text-slate-400">Swing Path</span>
              <span className={`font-bold ${swingPath > 0 ? 'text-emerald-400' : swingPath < 0 ? 'text-amber-400' : 'text-slate-200'}`}>
                {swingPath > 0 ? `+${swingPath}° (In-to-Out)` : swingPath < 0 ? `${swingPath}° (Out-to-In)` : '0.0° (Neutral)'}
              </span>
            </div>
            <input
              id="slider-swing-path"
              type="range"
              min={-8.0}
              max={8.0}
              step={0.2}
              value={swingPath}
              onChange={(e) => onSwingPathChange(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>-8° (Fade/Slice)</span>
              <span>0° Square</span>
              <span>+8° (Draw/Hook)</span>
            </div>
          </div>

          {/* Face Angle Slider */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs font-mono">
              <span className="text-slate-400">Face Angle</span>
              <span className={`font-bold ${faceAngle > 0 ? 'text-red-400' : faceAngle < 0 ? 'text-blue-400' : 'text-slate-200'}`}>
                {faceAngle > 0 ? `+${faceAngle}° (Open)` : faceAngle < 0 ? `${faceAngle}° (Closed)` : '0.0° (Square)'}
              </span>
            </div>
            <input
              id="slider-face-angle"
              type="range"
              min={-6.0}
              max={6.0}
              step={0.2}
              value={faceAngle}
              onChange={(e) => onFaceAngleChange(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>-6° (Closed)</span>
              <span>0° Square</span>
              <span>+6° (Open)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
