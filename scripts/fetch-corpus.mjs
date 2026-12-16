/**
 * Fetch the L1 validation corpus into ./validation-videos/ (gitignored).
 * See docs/CORPUS.md for sources, licences, creators and trim rationale.
 *
 * Usage: node scripts/fetch-corpus.mjs   (requires ffmpeg on PATH)
 * Existing final files are skipped; raw downloads land in
 * validation-videos/raw/ and are reused on re-runs.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const OUT = process.env.CORPUS_OUT ?? './validation-videos';
const RAW = path.join(OUT, 'raw');
fs.mkdirSync(RAW, { recursive: true });

// ss/t: trim window in seconds (null = use whole file as-is).
// All trimmed outputs are re-encoded H.264 MP4 fitted in a 1280x1280 box.
const CLIPS = [
  {
    id: 'suvichaya-trim',
    file: 'suvichaya-trim.mp4',
    url: 'https://upload.wikimedia.org/wikipedia/commons/9/9e/Suvichaya_Vinijchaitham_Golf_Swing_Slow_Mo_2026.webm',
    trim: { ss: 30, t: 14 },
  },
  {
    id: 'kanagawa',
    file: 'kanagawa.webm',
    url: 'https://upload.wikimedia.org/wikipedia/commons/2/2e/Golf_swing_practice_-_Kanagawa_-_slow_motion_-_2023_June_13.webm',
    trim: null,
  },
  {
    id: 'man-practice',
    file: 'man-practice.webm',
    url: 'https://upload.wikimedia.org/wikipedia/commons/0/0e/Manpracticinggolfswing-slowmotion-2021-3-24.webm',
    trim: null,
  },
  { id: 'px-senior', file: 'px-senior.mp4', url: 'https://videos.pexels.com/video-files/37030686/15688825_1080_1920_30fps.mp4', trim: { ss: 9, t: 9 } },
  { id: 'px-young-cloudy', file: 'px-young-cloudy.mp4', url: 'https://videos.pexels.com/video-files/34883764/14779477_1080_1920_30fps.mp4', trim: { ss: 5, t: 8 } },
  { id: 'px-man-6541842', file: 'px-man-6541842.mp4', url: 'https://videos.pexels.com/video-files/6541842/6541842-uhd_1440_2560_25fps.mp4', trim: { ss: 0, t: 8 } },
  { id: 'px-man-14980434', file: 'px-man-14980434.mp4', url: 'https://videos.pexels.com/video-files/14980434/14980434-hd_1080_1920_30fps.mp4', trim: { ss: 2, t: 7 } },
];

async function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return;
  console.log('download', dest);
  const res = await fetch(url, { headers: { 'User-Agent': 'SwingSightCorpus/1.0' } });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${url}`);
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(dest));
}

for (const clip of CLIPS) {
  const finalPath = path.join(OUT, clip.file);
  if (fs.existsSync(finalPath) && fs.statSync(finalPath).size > 0) {
    console.log('skip existing', clip.file);
    continue;
  }
  const rawExt = clip.url.endsWith('.webm') ? '.webm' : '.mp4';
  const rawPath = path.join(RAW, `${clip.id}${rawExt}`);
  await download(clip.url, rawPath);
  if (!clip.trim) {
    fs.copyFileSync(rawPath, finalPath);
    console.log('copy', clip.file);
  } else {
    console.log('trim', clip.file, clip.trim);
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-ss', String(clip.trim.ss), '-i', rawPath,
      '-t', String(clip.trim.t),
      '-vf', 'scale=1280:1280:force_original_aspect_ratio=decrease',
      '-c:v', 'libx264', '-crf', '23', '-preset', 'medium',
      '-c:a', 'copy',
      '-movflags', '+faststart',
      finalPath,
    ], { stdio: 'inherit' });
  }
}
console.log('corpus ready in', OUT);
