import React, { useMemo } from 'react';
import { TrendingUp } from 'lucide-react';
import type { PersistedSwingSession } from '../../types/swingAnalysis';
import { computeClubTrends } from '../../utils/progress';

/** Tiny inline sparkline of reported tempo values (nulls skipped). */
const TempoSparkline: React.FC<{ values: Array<number | null> }> = ({ values }) => {
  const points = values.filter((v): v is number => v != null);
  if (points.length < 2) return <span className="text-slate-600">—</span>;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points
    .map((v, i) => `${(i / (points.length - 1)) * 72},${22 - ((v - min) / span) * 20}`)
    .join(' ');
  return (
    <svg width="72" height="24" viewBox="0 0 72 24" aria-hidden="true">
      <polyline points={coords} fill="none" stroke="#34d399" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
};

/** Per-club progress trends from stored sessions (L3). */
export const ProgressDashboard: React.FC<{ sessions: PersistedSwingSession[] }> = ({ sessions }) => {
  const trends = useMemo(() => computeClubTrends(sessions), [sessions]);
  if (!trends.length) return null;

  return (
    <div id="progress-dashboard" className="bg-slate-900/40 border border-slate-700 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <TrendingUp className="w-4 h-4 text-emerald-400" />
        <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider font-mono">Progress by club</h4>
      </div>
      <div className="flex flex-col">
        {trends.map((trend) => (
          <div
            key={trend.club}
            className="grid grid-cols-[auto_1fr_auto] md:grid-cols-[70px_1fr_auto_auto] items-center gap-3 px-3 py-2 border-b border-slate-800/60 text-xs font-mono"
          >
            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-bold text-center">{trend.club}</span>
            <span className="text-slate-400">
              {trend.sessionCount} session{trend.sessionCount === 1 ? '' : 's'} · tempo{' '}
              <span className="text-slate-200">{trend.latestTempo ?? '—'}</span>
              {trend.tempoDelta != null && (
                <span className={trend.tempoDelta >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
                  {' '}({trend.tempoDelta > 0 ? '+' : ''}{trend.tempoDelta})
                </span>
              )}
              {' '}· latest quality <span className="text-slate-200">{trend.latestQuality ?? '—'}%</span>
            </span>
            <span className="hidden md:inline"><TempoSparkline values={trend.tempoValues} /></span>
            <span className="text-slate-500 hidden md:inline">tempo trend</span>
          </div>
        ))}
      </div>
      <p className="text-[10px] font-mono text-slate-500 mt-2">
        Older sessions saved before club tracking group as “Unknown”. Tempo shows only where detection was plausible.
      </p>
    </div>
  );
};
