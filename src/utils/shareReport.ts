/**
 * Share card content + printable report (L3). Zero-dependency by design:
 * the share card is drawn on a 2D canvas by the component, and the PDF
 * report is a print stylesheet HTML page (browser "Save as PDF").
 */
import type { PersistedSwingSession, SwingAnalysisResult } from '../types/swingAnalysis';

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const fmt = (n: number | null | undefined, suffix = ''): string =>
  n == null ? '—' : `${n}${suffix}`;

/** Headline lines drawn onto the share-card canvas. */
export function shareCardLines(result: SwingAnalysisResult, clubLabel?: string): string[] {
  const m = result.metrics;
  const lines = [
    clubLabel ? `Club: ${clubLabel}` : `Source: ${result.source} · ${result.perspective}`,
    `Quality: ${result.quality.score}/100`,
    `Tempo: ${fmt(m.tempoRatio, ':1')}`,
    `Spine: ${fmt(m.spineAngleEstimate, '°')}`,
    `Backswing: ${fmt(m.backswingTimeSec, 's')} · Downswing: ${fmt(m.downswingTimeSec, 's')}`,
  ];
  if (result.sourceFps) lines.push(`Footage: ${result.sourceFps} fps slow-motion`);
  return lines;
}

/** Standalone printable HTML report (open in a window and print to PDF). */
export function buildReportHtml(session: PersistedSwingSession): string {
  const a = session.analysis;
  const m = a.metrics;
  const phaseRows = a.phases
    .map(
      (p) =>
        `<tr><td>${escapeHtml(p.id)}</td><td>${escapeHtml(p.name)}</td><td>${p.timeSec.toFixed(2)}s</td><td>${Math.round(p.confidence * 100)}%</td></tr>`,
    )
    .join('');
  const messages = a.quality.messages.map((msg) => `<li>${escapeHtml(msg)}</li>`).join('');
  const slowMo = a.sourceFps ? `<p>Footage: ${a.sourceFps} fps slow-motion (tempo ratio unaffected).</p>` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>SwingSight swing report</title>
<style>body{font-family:system-ui,sans-serif;margin:2rem;color:#111}table{border-collapse:collapse;margin:1rem 0}td,th{border:1px solid #999;padding:.35rem .6rem;text-align:left}h1{font-size:1.3rem}</style>
</head><body>
<h1>SwingSight — Swing Report</h1>
<p>File: ${escapeHtml(session.fileName || 'Untitled')} · ${escapeHtml(session.source)} · ${escapeHtml(session.perspective)}${session.clubShortName ? ` · Club: ${escapeHtml(session.clubShortName)}` : ''}</p>
<p>Analysed: ${escapeHtml(new Date(a.createdAt).toLocaleString())} · Quality: ${a.quality.score}/100 (detection ${a.quality.poseDetectionRate}%)</p>
${slowMo}
<table>
<tr><th>Metric</th><th>Value</th></tr>
<tr><td>Tempo ratio</td><td>${fmt(m.tempoRatio, ':1')}</td></tr>
<tr><td>Backswing</td><td>${fmt(m.backswingTimeSec, 's')}</td></tr>
<tr><td>Downswing</td><td>${fmt(m.downswingTimeSec, 's')}</td></tr>
<tr><td>Spine angle estimate</td><td>${fmt(m.spineAngleEstimate, '°')}</td></tr>
<tr><td>Shoulder tilt estimate</td><td>${fmt(m.shoulderTiltEstimate, '°')}</td></tr>
<tr><td>Center-shift proxy</td><td>${fmt(m.centerShiftProxy, '%')}</td></tr>
<tr><td>Head-movement proxy</td><td>${fmt(m.headMovementProxy, '%')}</td></tr>
</table>
<h2>Detected phases</h2>
<table><tr><th>Phase</th><th>Name</th><th>Time</th><th>Confidence</th></tr>${phaseRows}</table>
<h2>Quality notes</h2><ul>${messages}</ul>
<p><small>Video-derived 2D estimates from pose landmarks — not a launch monitor, force plate, or medical assessment. Delivery/flight values in SwingSight are simulated from user-entered inputs.</small></p>
</body></html>`;
}

/** Open the report in a new window for printing/saving as PDF. */
export function openReportWindow(session: PersistedSwingSession): boolean {
  const win = window.open('', '_blank', 'noopener,width=800,height=900');
  if (!win) return false;
  win.document.write(buildReportHtml(session));
  win.document.close();
  win.focus();
  return true;
}
