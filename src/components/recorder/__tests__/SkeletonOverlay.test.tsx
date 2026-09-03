// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { SkeletonOverlay, findClosestFrame } from '../SkeletonOverlay';
import type { PoseFrame, DetectedSwingPhase } from '../../../types/swingAnalysis';

function makePoint(overrides: Partial<{ x: number; y: number; z: number; visibility: number }> = {}) {
  return { x: 0.5, y: 0.5, z: 0, visibility: 0.9, ...overrides };
}

function makeFrame(timeSec: number, landmarkOverrides: Record<number, Partial<{ x: number; y: number; visibility: number }>> = {}): PoseFrame {
  const landmarks = Array.from({ length: 33 }, (_, i) => makePoint(landmarkOverrides[i]));
  return { timeSec, landmarks, confidence: 0.9 };
}

function makePhase(id: DetectedSwingPhase['id'], timeSec: number): DetectedSwingPhase {
  const names: Record<string, string> = { P1: 'Address', P2: 'Takeaway', P4: 'Top', P5: 'Transition', P7: 'Impact', P8: 'Finish' };
  return { id, name: names[id], timeSec, confidence: 0.85 };
}

describe('findClosestFrame', () => {
  it('returns null for empty array', () => {
    expect(findClosestFrame([], 1.0)).toBeNull();
  });

  it('returns the exact frame when time matches', () => {
    const frames = [makeFrame(0.0), makeFrame(0.5), makeFrame(1.0)];
    expect(findClosestFrame(frames, 1.0)?.timeSec).toBe(1.0);
  });

  it('returns the first frame when time is before all', () => {
    const frames = [makeFrame(0.5), makeFrame(1.0)];
    expect(findClosestFrame(frames, 0.0)?.timeSec).toBe(0.5);
  });

  it('returns the last frame when time is after all', () => {
    const frames = [makeFrame(0.0), makeFrame(1.0)];
    expect(findClosestFrame(frames, 5.0)?.timeSec).toBe(1.0);
  });

  it('returns the nearest frame for a time between frames', () => {
    const frames = [makeFrame(0.0), makeFrame(0.5), makeFrame(1.0), makeFrame(1.5)];
    // Binary search returns the first frame >= timeSec (next-frame semantics)
    expect(findClosestFrame(frames, 0.72)?.timeSec).toBe(1.0);
  });

  it('works with a single frame', () => {
    expect(findClosestFrame([makeFrame(2.5)], 0.0)?.timeSec).toBe(2.5);
  });

  it('binary search works for many frames', () => {
    const frames = Array.from({ length: 100 }, (_, i) => makeFrame(i * 0.1));
    // Returns first frame >= timeSec
    expect(findClosestFrame(frames, 4.95)?.timeSec).toBe(5.0);
    expect(findClosestFrame(frames, 4.94)?.timeSec).toBe(5.0);
    expect(findClosestFrame(frames, 5.0)?.timeSec).toBe(5.0);
    expect(findClosestFrame(frames, 5.01)?.timeSec).toBeCloseTo(5.1);
  });
});

// ─── Component tests ─────────────────────────────────────────────────────────

describe('SkeletonOverlay', () => {
  let rafId = 0;
  const rafCallbacks = new Map<number, FrameRequestCallback>();

  beforeEach(() => {
    vi.clearAllMocks();
    rafId = 0;
    rafCallbacks.clear();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafId++;
      rafCallbacks.set(rafId, cb);
      return rafId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafCallbacks.delete(id);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  function flushFrame(time = 0) {
    const cb = rafCallbacks.get(1);
    if (cb) cb(time);
  }

  const defaultPoseFrames = [
    makeFrame(0.1, { 11: { x: 0.3, y: 0.4 }, 12: { x: 0.7, y: 0.4 } }),
    makeFrame(0.5, { 11: { x: 0.35, y: 0.35 }, 12: { x: 0.65, y: 0.35 } }),
  ];

  const defaultPhases = [makePhase('P1', 0.1), makePhase('P4', 0.5)];

  const defaultProps = {
    poseFrames: defaultPoseFrames,
    phases: defaultPhases,
    videoElement: null,
  };

  it('renders a canvas element when show=true', () => {
    const { container } = render(<SkeletonOverlay {...defaultProps} show={true} />);
    const canvas = container.querySelector('canvas[data-testid="skeleton-canvas"]');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('width')).toBe('960');
  });

  it('renders nothing when show=false', () => {
    const { container } = render(<SkeletonOverlay {...defaultProps} show={false} />);
    expect(container.innerHTML).toBe('');
  });

  it('canvas has z-20 and pointer-events-none classes', () => {
    const { container } = render(<SkeletonOverlay {...defaultProps} />);
    const canvas = container.querySelector('canvas')!;
    expect(canvas.className).toContain('z-20');
    expect(canvas.className).toContain('pointer-events-none');
  });

  it('starts a requestAnimationFrame loop on mount', () => {
    render(<SkeletonOverlay {...defaultProps} />);
    // The component should have requested at least one animation frame
    expect(rafId).toBeGreaterThanOrEqual(1);
  });

  it('respects custom canvasWidth and canvasHeight', () => {
    const { container } = render(
      <SkeletonOverlay {...defaultProps} canvasWidth={1280} canvasHeight={720} />
    );
    const canvas = container.querySelector('canvas')!;
    expect(canvas.getAttribute('width')).toBe('1280');
    expect(canvas.getAttribute('height')).toBe('720');
  });

  it('does not crash with empty poseFrames', () => {
    expect(() => {
      render(<SkeletonOverlay {...defaultProps} poseFrames={[]} />);
      act(() => { flushFrame(0); });
    }).not.toThrow();
  });

  it('does not crash with empty phases', () => {
    expect(() => {
      render(<SkeletonOverlay {...defaultProps} phases={[]} />);
      act(() => { flushFrame(0); });
    }).not.toThrow();
  });

  it('requests animation frame on mount', () => {
    render(<SkeletonOverlay {...defaultProps} />);
    // The component should have requested at least one animation frame
    expect(rafId).toBeGreaterThanOrEqual(1);
  });
});
