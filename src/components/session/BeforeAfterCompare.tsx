import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, X, Columns2 } from 'lucide-react';
import type { PersistedSwingSession } from '../../types/swingAnalysis';
import { loadSwingVideo } from '../../utils/swingSessionStore';
import { metricDeltas, orderBeforeAfter, progressAt, timeAtProgress } from '../../utils/beforeAfter';
import { SkeletonOverlay } from '../recorder/SkeletonOverlay';

interface Props {
  a: PersistedSwingSession;
  b: PersistedSwingSession;
  onClear: () => void;
}

const fmt = (n: number | null) => (n == null ? '—' : String(n));
const fmtDelta = (n: number | null) =>
  n == null ? '—' : `${n > 0 ? '+' : ''}${n}`;

/**
 * Synced Before/After playback (L3): both stored videos play in lockstep
 * by swing progress (P1->P8 span of each clip), with skeleton overlays
 * and a metric-delta table. Drift correction seeks the follower video
 * when it diverges by more than 120ms from the leader.
 */
export const BeforeAfterCompare: React.FC<Props> = ({ a, b, onClear }) => {
  const [before, after] = orderBeforeAfter(a, b);
  const [urls, setUrls] = useState<{ before?: string; after?: string }>({});
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [beforeEl, setBeforeEl] = useState<HTMLVideoElement | null>(null);
  const [afterEl, setAfterEl] = useState<HTMLVideoElement | null>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const created: string[] = [];
    (async () => {
      const [beforeBlob, afterBlob] = await Promise.all([
        loadSwingVideo(before.id),
        loadSwingVideo(after.id),
      ]);
      if (cancelled) return;
      const next: { before?: string; after?: string } = {};
      if (beforeBlob) { next.before = URL.createObjectURL(beforeBlob); created.push(next.before); }
      if (afterBlob) { next.after = URL.createObjectURL(afterBlob); created.push(next.after); }
      setUrls(next);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [before.id, after.id]);

  // Master-clock sync loop: leader = before video.
  useEffect(() => {
    if (!playing || !beforeEl || !afterEl) return;
    const tick = () => {
      const p = progressAt(before.analysis, beforeEl.currentTime);
      setProgress(p);
      const expected = timeAtProgress(after.analysis, p);
      if (Math.abs(afterEl.currentTime - expected) > 0.12) {
        afterEl.currentTime = expected;
      }
      if (p >= 0.999) {
        beforeEl.pause();
        afterEl.pause();
        setPlaying(false);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, beforeEl, afterEl, before.analysis, after.analysis]);

  const seekBoth = (p: number) => {
    if (beforeEl) beforeEl.currentTime = timeAtProgress(before.analysis, p);
    if (afterEl) afterEl.currentTime = timeAtProgress(after.analysis, p);
    setProgress(p);
  };

  const togglePlay = async () => {
    if (!beforeEl || !afterEl) return;
    if (playing) {
      beforeEl.pause();
      afterEl.pause();
      setPlaying(false);
      return;
    }
    if (progress >= 0.999) seekBoth(0);
    try {
      await Promise.all([beforeEl.play(), afterEl.play()]);
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  const hasBothVideos = Boolean(urls.before && urls.after);
  const deltas = metricDeltas(before, after);

  const pane = (
    label: string,
    session: PersistedSwingSession,
    url: string | undefined,
    setEl: (el: HTMLVideoElement | null) => void,
    el: HTMLVideoElement | null,
  ) => (
    <div className="flex flex-col gap-1">
      <div className="text-[10px] font-mono text-slate-400">
        <span className="text-emerald-400 font-bold">{label}</span>{' '}
        {new Date(session.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
        <span title={session.fileName}>{session.fileName || 'Session'}</span>
      </div>
      <div className="relative aspect-video bg-black rounded-lg overflow-hidden border border-slate-800">
        {url ? (
          <>
            <video
              ref={setEl}
              src={url}
              muted
              playsInline
              preload="metadata"
              className="absolute inset-0 w-full h-full object-contain"
            />
            <SkeletonOverlay
              poseFrames={session.analysis.poseFrames}
              phases={session.analysis.phases}
              videoElement={el}
              show
            />
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-[11px] font-mono text-slate-500 p-3 text-center">
            {loaded ? 'No stored video on this device' : 'Loading video…'}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="bg-slate-900/40 border border-slate-700 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Columns2 className="w-4 h-4 text-emerald-400" />
          <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider font-mono">
            Before / After — synced playback
          </h4>
        </div>
        <button
          id="btn-clear-beforeafter"
          onClick={onClear}
          className="flex items-center gap-1 px-2 py-1 text-xs font-mono text-slate-400 hover:text-red-400 transition-colors"
        >
          <X className="w-3 h-3" /> Close compare
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {pane('BEFORE', before, urls.before, setBeforeEl, beforeEl)}
        {pane('AFTER', after, urls.after, setAfterEl, afterEl)}
      </div>

      {!hasBothVideos && loaded && (
        <p className="text-[11px] font-mono text-amber-300 mt-2">
          Synced playback needs the stored video for both sessions on this device. Metric deltas below still apply.
        </p>
      )}

      <div className="flex items-center gap-2 mt-3">
        <button
          id="btn-beforeafter-play"
          onClick={() => void togglePlay()}
          disabled={!hasBothVideos}
          className="flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-bold disabled:opacity-40"
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {playing ? 'Pause' : 'Play both'}
        </button>
        <input
          id="scrub-beforeafter"
          type="range"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          disabled={!hasBothVideos}
          onChange={(e) => seekBoth(Number(e.target.value) / 1000)}
          className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
        />
        <span className="text-[10px] font-mono text-slate-400">{Math.round(progress * 100)}%</span>
      </div>

      <div className="mt-3 flex flex-col">
        {deltas.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-2 px-3 py-1.5 border-b border-slate-800/60 text-xs font-mono"
          >
            <span className="text-slate-500">{row.label} Δ</span>
            <span className="text-slate-200 text-right">{fmt(row.a)}</span>
            <span className="text-slate-200 text-right">{fmt(row.b)}</span>
            <span className={`text-right ${row.delta == null ? 'text-slate-500' : 'text-emerald-400'}`}>
              {fmtDelta(row.delta)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
