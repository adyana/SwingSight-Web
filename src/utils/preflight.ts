/**
 * Capture preflight (L1): a fast, approximate verdict on whether a clip is
 * worth a full analysis, computed from a handful of sampled frames before
 * the expensive full pass. Pure helpers here; the hook supplies the frames
 * and pixel data from the browser.
 */
import type { PoseFrame } from '../types/swingAnalysis';
import { average } from './poseAnalysisUtils';

// Core landmarks that span the golfer's body for a framing estimate.
export const FRAMING_LANDMARKS = [0, 11, 12, 15, 16, 23, 24, 25, 26, 27, 28] as const;

/**
 * Median golfer height as a fraction of frame height across usable frames,
 * or null when fewer than 3 frames have a usable core-landmark set.
 */
export function estimateGolferHeightFraction(frames: PoseFrame[]): number | null {
  const heights: number[] = [];
  for (const frame of frames) {
    // Per-point threshold, not all-or-nothing: wrists/ankles often report
    // low visibility in IMAGE-mode preflight frames even when the pose is
    // clearly detected. The median across frames absorbs outlier points.
    const ys = FRAMING_LANDMARKS.map((index) => frame.landmarks[index])
      .filter((p) => p && p.visibility >= 0.1 && Number.isFinite(p.y))
      .map((p) => p.y);
    if (ys.length >= 5) heights.push(Math.max(...ys) - Math.min(...ys));
  }
  if (heights.length < 3) return null;
  const sorted = [...heights].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export interface ImageStats {
  /** Mean luminance, 0 (black) to 1 (white). */
  meanLuminance: number;
  /** Variance of the Laplacian over interior pixels; low means blurry/flat. */
  blurVariance: number;
}

/** Luminance + blur statistics from an RGBA pixel array (any stride-4 data). */
export function assessImageStats(
  data: ArrayLike<number>,
  width: number,
  height: number,
): ImageStats {
  if (width < 3 || height < 3 || data.length < width * height * 4) {
    return { meanLuminance: 0, blurVariance: 0 };
  }
  const gray = new Float32Array(width * height);
  let lumSum = 0;
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const g = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    gray[i] = g;
    lumSum += g;
  }
  // Laplacian variance over interior pixels. Callers pass a downscaled
  // frame, so stride 1 is cheap — and stride 2 would alias on periodic
  // textures. A sharp frame (edges/texture) varies widely; a blurred or
  // flat frame barely responds.
  const responses: number[] = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      responses.push(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width]);
    }
  }
  const meanResp = average(responses) ?? 0;
  const blurVariance = average(responses.map((r) => (r - meanResp) ** 2)) ?? 0;
  return { meanLuminance: lumSum / (width * height) / 255, blurVariance };
}

export type PreflightTier = 'pass' | 'warn' | 'strong-warn';

export interface PreflightVerdict {
  tier: PreflightTier;
  /** Median golfer height fraction, or null when no usable pose was sampled. */
  heightFraction: number | null;
  /** Fraction of sampled frames with a usable pose. */
  poseCoverage: number;
  messages: string[];
}

// Framing tiers anchored to real-video evidence: a golfer at ~25% of frame
// height detected at 100% (Kanagawa), at ~15% detection fell to 65% and
// metrics were capped (man-practice). Exposure/blur are warnings only.
export const FRAMING_PASS_MIN = 0.25;
export const FRAMING_STRONG_WARN_MIN = 0.15;
export const DARK_LUMINANCE_MAX = 0.07;
export const BLUR_VARIANCE_MIN = 4;

export function buildPreflightVerdict(input: {
  heightFraction: number | null;
  meanLuminance: number;
  blurVariance: number;
  framesWithPose: number;
  framesSampled: number;
}): PreflightVerdict {
  const poseCoverage = input.framesSampled > 0 ? input.framesWithPose / input.framesSampled : 0;
  const messages: string[] = [];
  let tier: PreflightTier = 'pass';

  if (input.heightFraction === null || poseCoverage < 0.3) {
    tier = 'strong-warn';
    messages.push(
      'No golfer could be found reliably in this clip. Move closer so your full body fills more of the frame, face good light, then try again.',
    );
  } else if (input.heightFraction < FRAMING_STRONG_WARN_MIN) {
    tier = 'strong-warn';
    messages.push(
      `You occupy only about ${Math.round(input.heightFraction * 100)}% of the frame height — pose tracking will be unreliable. Move the camera closer so your full body fills at least half the frame.`,
    );
  } else if (input.heightFraction < FRAMING_PASS_MIN) {
    tier = 'warn';
    messages.push(
      `You occupy about ${Math.round(input.heightFraction * 100)}% of the frame height. Analysis may still work, but results will be more reliable if you move closer.`,
    );
  }

  if (input.meanLuminance < DARK_LUMINANCE_MAX) {
    if (tier === 'pass') tier = 'warn';
    messages.push('This clip looks very dark. Face a light source or move to a brighter area for reliable tracking.');
  }
  if (input.blurVariance < BLUR_VARIANCE_MIN) {
    if (tier === 'pass') tier = 'warn';
    messages.push('This clip looks blurry. Hold the camera steady (tripod or rest it) and check focus before analysing.');
  }

  return { tier, heightFraction: input.heightFraction, poseCoverage, messages };
}
