import React from 'react';
import { Play, Pause, RotateCcw, FastForward, Repeat } from 'lucide-react';
import { TRACER_THEMES } from '../../data/golfClubs';
import { TracerColorTheme, TracerThemeConfig, ShotTelemetry } from '../../types/golf';

interface PlaybackControlsProps {
  shot: ShotTelemetry;
  progress: number;
  isPlaying: boolean;
  playbackSpeed: number;
  isLooping: boolean;
  selectedTheme: TracerThemeConfig;
  onTogglePlay: () => void;
  onReset: () => void;
  onScrub: (progress: number) => void;
  onSpeedChange: (speed: number) => void;
  onToggleLoop: () => void;
  onThemeChange: (theme: TracerThemeConfig) => void;
}

export const PlaybackControls: React.FC<PlaybackControlsProps> = ({
  shot,
  progress,
  isPlaying,
  playbackSpeed,
  isLooping,
  selectedTheme,
  onTogglePlay,
  onReset,
  onScrub,
  onSpeedChange,
  onToggleLoop,
  onThemeChange,
}) => {
  const elapsedHangTime = (progress * shot.hangTime).toFixed(2);

  return (
    <div
      id="shot-tracer-playback-controls"
      className="w-full bg-slate-900/50 backdrop-blur-md rounded-xl p-3.5 border border-slate-800 shadow-lg flex flex-col gap-2.5"
    >
      {/* Timeline Scrubber */}
      <div className="flex items-center gap-3 w-full">
        <span className="text-xs font-mono font-bold text-slate-300 w-14 text-right">
          {elapsedHangTime}s
        </span>

        <div className="relative flex-1 flex items-center">
          <input
            id="flight-timeline-scrubber"
            type="range"
            min={0}
            max={1}
            step={0.005}
            value={progress}
            onChange={(e) => onScrub(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500 transition-all hover:bg-slate-700"
          />
        </div>

        <span className="text-xs font-mono text-slate-500 w-14">
          {shot.hangTime.toFixed(2)}s
        </span>
      </div>

      {/* Controls Row: Transport Buttons + Speed + Color Themes */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
        {/* Playback Transport Buttons */}
        <div className="flex items-center gap-2">
          <button
            id="btn-reset-playback"
            onClick={onReset}
            className="p-1.5 bg-slate-900/80 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg border border-slate-800 transition-colors"
            title="Reset to Tee"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            id="btn-play-pause-playback"
            onClick={onTogglePlay}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-bold rounded-lg transition-all shadow-md shadow-emerald-500/20"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-slate-950" />
                <span className="text-xs font-mono">PAUSE</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-slate-950" />
                <span className="text-xs font-mono">PLAY FLIGHT</span>
              </>
            )}
          </button>

          <button
            id="btn-toggle-loop"
            onClick={onToggleLoop}
            className={`p-1.5 rounded-lg border transition-colors ${
              isLooping
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400'
                : 'bg-slate-900/80 hover:bg-slate-800 border-slate-800 text-slate-400'
            }`}
            title={isLooping ? 'Loop: ON' : 'Loop: OFF'}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Speed Toggles */}
        <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800">
          {[0.25, 0.5, 1.0, 2.0].map((spd) => (
            <button
              key={spd}
              id={`btn-speed-${spd}`}
              onClick={() => onSpeedChange(spd)}
              className={`px-2 py-0.5 text-xs font-mono rounded transition-all ${
                playbackSpeed === spd
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>

        {/* Tracer Color Themes */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider font-mono">Theme:</span>
          <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-lg border border-slate-800">
            {TRACER_THEMES.map((thm) => {
              const isSelected = selectedTheme.id === thm.id;
              return (
                <button
                  key={thm.id}
                  id={`theme-select-${thm.id}`}
                  onClick={() => onThemeChange(thm)}
                  title={thm.name}
                  className={`w-5 h-5 rounded transition-all flex items-center justify-center ${
                    isSelected ? 'ring-1.5 ring-emerald-400 scale-105 shadow-sm' : 'opacity-60 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: thm.hex }}
                >
                  {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-slate-950" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
