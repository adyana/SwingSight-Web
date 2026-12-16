import React, { useState, useEffect, useCallback } from 'react';
import {
  History,
  Trash2,
  RotateCcw,
  Camera,
  Upload,
  Clock,
  AlertTriangle,
  RefreshCw,
  FileVideo,
  Scale,
  X,
  Columns2,
  Check,
  Download,
} from 'lucide-react';
import { sessionToJson, sessionsToCsv, sessionFileName, downloadTextFile } from '../../utils/sessionExport';
import type { PersistedSwingSession } from '../../types/swingAnalysis';
import {
  loadSwingSessions,
  deleteSwingSession,
  saveSwingSession,
} from '../../utils/swingSessionStore';
import { parseImportedSession } from '../../utils/sessionImport';
import { formatBytes } from '../../utils/progress';
import { BeforeAfterCompare } from './BeforeAfterCompare';
import { ProgressDashboard } from './ProgressDashboard';

interface SessionHistoryPanelProps {
  /** Called when user wants to reopen a session — the full persisted session
   * (analysis + metadata + stored video reference) is handed to the app. */
  onReopenSession: (session: PersistedSwingSession) => void;
}

/** Format a Unix-ms timestamp into a readable date+time string */
function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }) + ' ' + d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Colour + label for quality score */
function qualityBadge(score: number) {
  if (score >= 75) return { label: 'Good', className: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' };
  if (score >= 50) return { label: 'Usable', className: 'bg-amber-500/20 text-amber-400 border-amber-500/40' };
  return { label: 'Low', className: 'bg-red-500/20 text-red-400 border-red-500/40' };
}

/** Format a numeric metric, returning an em-dash when null/undefined. */
function fmtNum(n: number | null | undefined, digits = 1): string {
  return n == null ? '—' : n.toFixed(digits);
}

/** Format a value in seconds, returning an em-dash when null/undefined. */
function fmtSeconds(n: number | null | undefined): string {
  return n == null ? '—' : `${n.toFixed(2)}s`;
}

/** Source label helper shared by cards and the comparison view. */
function sourceLabel(source: string): string {
  return source === 'upload' ? 'Upload' : 'Webcam';
}

interface CompareViewProps {
  a: PersistedSwingSession;
  b: PersistedSwingSession;
  onClear: () => void;
}

/** Side-by-side metric comparison of two saved sessions. */
const CompareView: React.FC<CompareViewProps> = ({ a, b, onClear }) => {
  const ma = a.analysis;
  const mb = b.analysis;

  const rows: Array<{ label: string; a: string; b: string }> = [
    { label: 'Source', a: sourceLabel(a.source), b: sourceLabel(b.source) },
    { label: 'Perspective', a: a.perspective, b: b.perspective },
    { label: 'Duration', a: fmtSeconds(ma.durationSec), b: fmtSeconds(mb.durationSec) },
    { label: 'Quality', a: `${ma.quality.score}%`, b: `${mb.quality.score}%` },
    { label: 'Phases', a: String(ma.phases.length), b: String(mb.phases.length) },
    { label: 'Tempo', a: fmtNum(ma.metrics.tempoRatio), b: fmtNum(mb.metrics.tempoRatio) },
    { label: 'Spine Angle', a: `${fmtNum(ma.metrics.spineAngleEstimate)}°`, b: `${fmtNum(mb.metrics.spineAngleEstimate)}°` },
    { label: 'Shoulder Tilt', a: `${fmtNum(ma.metrics.shoulderTiltEstimate)}°`, b: `${fmtNum(mb.metrics.shoulderTiltEstimate)}°` },
    { label: 'Center Shift', a: `${fmtNum(ma.metrics.centerShiftProxy, 2)}%`, b: `${fmtNum(mb.metrics.centerShiftProxy, 2)}%` },
    { label: 'Head Movement', a: `${fmtNum(ma.metrics.headMovementProxy, 2)}%`, b: `${fmtNum(mb.metrics.headMovementProxy, 2)}%` },
    { label: 'Backswing', a: fmtSeconds(ma.metrics.backswingTimeSec), b: fmtSeconds(mb.metrics.backswingTimeSec) },
    { label: 'Downswing', a: fmtSeconds(ma.metrics.downswingTimeSec), b: fmtSeconds(mb.metrics.downswingTimeSec) },
  ];

  return (
    <div className="bg-slate-900/40 border border-slate-700 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Columns2 className="w-4 h-4 text-emerald-400" />
          <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider font-mono">
            Comparison
          </h4>
        </div>
        <button
          id="btn-clear-compare"
          onClick={onClear}
          className="flex items-center gap-1 px-2 py-1 text-xs font-mono text-slate-400 hover:text-red-400 transition-colors"
        >
          <X className="w-3 h-3" />
          Clear
        </button>
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-[1.2fr_1fr_1fr] gap-2 px-3 py-2 bg-slate-800/60 border border-slate-700 rounded-lg text-xs font-mono">
        <span className="text-slate-500">Metric</span>
        <span className="text-emerald-400 truncate text-right" title={a.fileName}>
          {a.fileName || 'Session A'}
        </span>
        <span className="text-sky-400 truncate text-right" title={b.fileName}>
          {b.fileName || 'Session B'}
        </span>
      </div>

      <div className="mt-1 flex flex-col">
        {rows.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-[1.2fr_1fr_1fr] gap-2 px-3 py-1.5 border-b border-slate-800/60 text-xs font-mono"
          >
            <span className="text-slate-500">{row.label}</span>
            <span className="text-slate-200 text-right">{row.a}</span>
            <span className="text-slate-200 text-right">{row.b}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SessionHistoryPanel: React.FC<SessionHistoryPanelProps> = ({ onReopenSession }) => {
  const [sessions, setSessions] = useState<PersistedSwingSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [compareSelection, setCompareSelection] = useState<PersistedSwingSession[]>([]);
  const [quota, setQuota] = useState<{ usage: number; quota?: number } | null>(null);
  const importInputRef = React.useRef<HTMLInputElement>(null);

  const refreshQuota = useCallback(async () => {
    try {
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        setQuota({ usage: est.usage ?? 0, quota: est.quota });
      }
    } catch { /* quota is informational only */ }
  }, []);

  useEffect(() => { void refreshQuota(); }, [sessions, refreshQuota]);

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const session = parseImportedSession(text);
      await saveSwingSession(session);
      await fetchSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import that session.');
    }
  };

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const loaded = await loadSwingSessions();
      setSessions(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sessions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteSwingSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      // Drop the deleted session from an active comparison if present.
      setCompareSelection((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete session');
    } finally {
      setDeletingId(null);
    }
  };

  const handleReopen = (session: PersistedSwingSession) => {
    onReopenSession(session);
  };

  /** Toggle a session in/out of the side-by-side comparison (max 2). */
  const toggleCompare = (session: PersistedSwingSession) => {
    setCompareSelection((prev) => {
      const exists = prev.some((s) => s.id === session.id);
      if (exists) return prev.filter((s) => s.id !== session.id);
      if (prev.length >= 2) return [...prev.slice(1), session];
      return [...prev, session];
    });
  };

  /* ───── Empty state ───── */
  if (!loading && sessions.length === 0 && !error) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
        <div className="w-14 h-14 rounded-full bg-slate-800 flex items-center justify-center">
          <History className="w-7 h-7 text-slate-500" />
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-300">No sessions yet</p>
          <p className="text-xs text-slate-500 mt-1 max-w-xs">
            Upload or record a swing analysis and it will appear here for quick access.
          </p>
        </div>
      </div>
    );
  }

  /* ───── Loading state ───── */
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-3 py-16 text-slate-400 text-sm font-mono">
        <RefreshCw className="w-4 h-4 animate-spin" />
        Loading sessions…
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider font-mono">
            Session History
          </h3>
          <span className="text-[10px] font-mono text-slate-500 bg-slate-800 px-2 py-0.5 rounded-md">
            {sessions.length} saved
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            id="btn-export-sessions-csv"
            onClick={() => downloadTextFile('swingsight-sessions.csv', sessionsToCsv(sessions), 'text/csv')}
            className="flex items-center gap-1 px-2 py-1 text-xs font-mono text-slate-400 hover:text-emerald-400 transition-colors"
            title="Download all sessions as a metrics CSV"
          >
            <Download className="w-3 h-3" />
            Export CSV
          </button>
          <button
            id="btn-import-session"
            onClick={() => importInputRef.current?.click()}
            className="flex items-center gap-1 px-2 py-1 text-xs font-mono text-slate-400 hover:text-emerald-400 transition-colors"
            title="Import a session JSON exported from this app on another device (analysis only; video stays on the origin device)"
          >
            <Upload className="w-3 h-3" />
            Import JSON
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleImportFile(file);
            }}
          />
          <button
            id="btn-refresh-sessions"
            onClick={fetchSessions}
            className="flex items-center gap-1 px-2 py-1 text-xs font-mono text-slate-400 hover:text-emerald-400 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            Refresh
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-center gap-2 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-400">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          {error}
        </div>
      )}


      {quota && (
        <p className="text-[10px] font-mono text-slate-500 -mt-2">
          Stored locally on this device: ~{formatBytes(quota.usage)}{quota.quota ? ` of ${formatBytes(quota.quota)}` : ''}. Export sessions to back them up.
        </p>
      )}

      {sessions.length >= 3 && <ProgressDashboard sessions={sessions} />}

      {/* Session cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {sessions.map((session) => {
          const quality = session.analysis.quality;
          const badge = qualityBadge(quality.score);
          const isDeleting = deletingId === session.id;
          const isSelected = compareSelection.some((s) => s.id === session.id);

          return (
            <div
              key={session.id}
              className={`group relative flex flex-col gap-2.5 bg-slate-900/60 border rounded-xl p-4 transition-all ${
                isSelected
                  ? 'border-emerald-500/60 ring-1 ring-emerald-500/30'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              {/* Top row: source icon + filename + perspective */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {session.source === 'upload' ? (
                    <FileVideo className="w-4 h-4 text-sky-400 shrink-0" />
                  ) : (
                    <Camera className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <span className="text-xs font-semibold text-slate-200 truncate" title={session.fileName}>
                    {session.fileName || 'Untitled'}
                  </span>
                </div>
                <span className="shrink-0 text-[10px] font-mono text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">
                  {session.perspective}
                </span>
              </div>

              {/* Meta row */}
              <div className="flex items-center gap-3 text-[10px] font-mono text-slate-500">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatTimestamp(session.createdAt)}
                </span>
                <span className="flex items-center gap-1">
                  {session.source === 'upload' ? (
                    <Upload className="w-3 h-3" />
                  ) : (
                    <Camera className="w-3 h-3" />
                  )}
                  {session.source === 'upload' ? 'Upload' : 'Webcam'}
                </span>
              </div>

              {/* Metrics summary */}
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                <span className={`px-1.5 py-0.5 rounded border text-xs font-semibold ${badge.className}`}>
                  {badge.label} ({quality.score}%)
                </span>
                {session.analysis.metrics.tempoRatio != null && (
                  <span className="text-slate-400">
                    Tempo {session.analysis.metrics.tempoRatio.toFixed(1)}
                  </span>
                )}
                {session.analysis.metrics.spineAngleEstimate != null && (
                  <span className="text-slate-400">
                    Spine {session.analysis.metrics.spineAngleEstimate.toFixed(1)}°
                  </span>
                )}
                <span className="text-slate-500">
                  {session.analysis.phases.length} phases
                </span>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 mt-1">
                <button
                  id={`btn-compare-${session.id}`}
                  onClick={() => toggleCompare(session)}
                  className={`flex items-center gap-1 px-3 py-1.5 text-xs font-mono font-semibold rounded-lg border transition-all active:scale-95 ${
                    isSelected
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-emerald-400 hover:border-emerald-500/40'
                  }`}
                >
                  {isSelected ? <Check className="w-3 h-3" /> : <Scale className="w-3 h-3" />}
                  {isSelected ? 'Selected' : 'Compare'}
                </button>
                <button
                  id={`btn-reopen-${session.id}`}
                  onClick={() => handleReopen(session)}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-mono font-semibold rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/20 transition-all active:scale-95"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reopen
                </button>
                <button
                  id={`btn-export-${session.id}`}
                  onClick={() => downloadTextFile(sessionFileName(session), sessionToJson(session), 'application/json')}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-mono font-semibold rounded-lg bg-slate-800 border border-slate-700 text-slate-400 hover:text-emerald-400 hover:border-emerald-500/40 transition-all active:scale-95"
                  title="Download this session as JSON"
                >
                  <Download className="w-3 h-3" />
                  JSON
                </button>
                <button
                  id={`btn-delete-${session.id}`}
                  onClick={() => handleDelete(session.id)}
                  disabled={isDeleting}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-mono font-semibold rounded-lg bg-slate-800 border border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40 transition-all active:scale-95 disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                  {isDeleting ? '…' : 'Delete'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Before/After synced playback (L3 hero) */}
      {compareSelection.length === 2 && (
        <BeforeAfterCompare
          a={compareSelection[0]}
          b={compareSelection[1]}
          onClear={() => setCompareSelection([])}
        />
      )}

      {/* Comparison view */}
      {compareSelection.length === 2 ? (
        <CompareView
          a={compareSelection[0]}
          b={compareSelection[1]}
          onClear={() => setCompareSelection([])}
        />
      ) : compareSelection.length === 1 ? (
        <div
          id="compare-pending"
          className="flex items-center gap-2 px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-xs font-mono text-slate-400"
        >
          <Scale className="w-3.5 h-3.5 text-emerald-400" />
          Select one more session to compare (1/2 selected)
        </div>
      ) : null}
    </div>
  );
};

