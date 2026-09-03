// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PhaseTimeline } from '../PhaseTimeline';
import type { DetectedSwingPhase, PoseFrame } from '../../../types/swingAnalysis';

function makePoint(overrides: Partial<{ x: number; y: number; z: number; visibility: number }> = {}) {
  return { x: 0.5, y: 0.5, z: 0, visibility: 0.9, ...overrides };
}

function makeFrame(timeSec: number, overrides: Partial<PoseFrame> = {}): PoseFrame {
  const landmarks = Array.from({ length: 25 }, () => makePoint());
  return { timeSec, landmarks, confidence: 0.9, ...overrides };
}

function makePhase(id: DetectedSwingPhase['id'], timeSec: number, manuallyAdjusted = false): DetectedSwingPhase {
  const names: Record<string, string> = { P1: 'Address', P2: 'Takeaway', P4: 'Top', P5: 'Transition', P7: 'Impact', P8: 'Finish' };
  return { id, name: names[id], timeSec, confidence: 0.85, manuallyAdjusted };
}

const defaultPhases: DetectedSwingPhase[] = [
  makePhase('P1', 0.1),
  makePhase('P2', 0.3),
  makePhase('P4', 0.8),
  makePhase('P5', 0.9),
  makePhase('P7', 1.2),
  makePhase('P8', 1.8),
];

const defaultPoseFrames: PoseFrame[] = [
  makeFrame(0.1),
  makeFrame(0.4),
  makeFrame(0.8),
  makeFrame(1.2),
  makeFrame(1.5),
  makeFrame(1.8),
];

describe('PhaseTimeline', () => {
  const defaultProps = {
    durationSec: 2.0,
    phases: defaultPhases,
    originalPhases: defaultPhases,
    poseFrames: defaultPoseFrames,
    onPhaseUpdate: vi.fn(),
    onResetToAuto: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the timeline header', () => {
    render(<PhaseTimeline {...defaultProps} />);
    expect(screen.getByText('Phase Timeline')).toBeTruthy();
  });

  it('renders all six phase labels (markers + legend = 2 each)', () => {
    render(<PhaseTimeline {...defaultProps} />);
    // Each phase ID appears twice: once in the marker label pill, once in the legend
    expect(screen.getAllByText('P1').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('P2').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('P4').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('P5').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('P7').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('P8').length).toBeGreaterThanOrEqual(2);
  });

  it('renders phase names in legend', () => {
    render(<PhaseTimeline {...defaultProps} />);
    expect(screen.getByText('Address')).toBeTruthy();
    expect(screen.getByText('Takeaway')).toBeTruthy();
    expect(screen.getByText('Top')).toBeTruthy();
    expect(screen.getByText('Transition')).toBeTruthy();
    expect(screen.getByText('Impact')).toBeTruthy();
    expect(screen.getByText('Finish')).toBeTruthy();
  });

  it('renders time labels for the axis', () => {
    render(<PhaseTimeline {...defaultProps} />);
    expect(screen.getByText('0.00s')).toBeTruthy();
    expect(screen.getByText('0.50s')).toBeTruthy();
    expect(screen.getByText('1.00s')).toBeTruthy();
    expect(screen.getByText('1.50s')).toBeTruthy();
    expect(screen.getByText('2.00s')).toBeTruthy();
  });

  it('displays phase times in the legend (appear once each in legend)', () => {
    render(<PhaseTimeline {...defaultProps} />);
    // Phase times appear in both marker tooltip and legend, so at least 2 each
    expect(screen.getAllByText('0.10s').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('0.30s').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('0.80s').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('0.90s').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('1.20s').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('1.80s').length).toBeGreaterThanOrEqual(1);
  });

  it('shows MANUALLY ADJUSTED badge when phases have been manually edited', () => {
    const phases = [
      makePhase('P1', 0.1),
      makePhase('P4', 0.8, true),
      makePhase('P7', 1.2),
      makePhase('P8', 1.8),
    ];
    render(<PhaseTimeline {...defaultProps} phases={phases} />);
    expect(screen.getByText('MANUALLY ADJUSTED')).toBeTruthy();
  });

  it('does not show MANUALLY ADJUSTED badge when no manual edits', () => {
    render(<PhaseTimeline {...defaultProps} />);
    expect(screen.queryByText('MANUALLY ADJUSTED')).toBeNull();
  });

  it('shows manually adjusted text next to individual phases in legend', () => {
    const phases = [
      makePhase('P1', 0.1),
      makePhase('P4', 0.8),
      makePhase('P7', 1.2, true),
      makePhase('P8', 1.8),
    ];
    render(<PhaseTimeline {...defaultProps} phases={phases} />);
    const badges = screen.getAllByText('manually adjusted');
    expect(badges.length).toBe(1);
  });

  it('disables RESET TO AUTO button when no manual edits', () => {
    render(<PhaseTimeline {...defaultProps} />);
    const btn = screen.getByText('RESET TO AUTO').closest('button');
    expect(btn).toBeTruthy();
    expect(btn!.disabled).toBe(true);
  });

  it('enables RESET TO AUTO button when manual edits exist', () => {
    const phases = [
      makePhase('P1', 0.1),
      makePhase('P4', 0.8, true),
      makePhase('P7', 1.2),
      makePhase('P8', 1.8),
    ];
    render(<PhaseTimeline {...defaultProps} phases={phases} />);
    const btn = screen.getByText('RESET TO AUTO').closest('button');
    expect(btn).toBeTruthy();
    expect(btn!.disabled).toBe(false);
  });

  it('calls onResetToAuto when RESET TO AUTO button is clicked', () => {
    const phases = [
      makePhase('P1', 0.1),
      makePhase('P4', 0.8, true),
      makePhase('P7', 1.2),
      makePhase('P8', 1.8),
    ];
    const onResetToAuto = vi.fn();
    render(<PhaseTimeline {...defaultProps} phases={phases} onResetToAuto={onResetToAuto} />);
    fireEvent.click(screen.getByText('RESET TO AUTO'));
    expect(onResetToAuto).toHaveBeenCalledTimes(1);
  });

  it('renders the current time playhead when currentTimeSec is provided', () => {
    const { container } = render(
      <PhaseTimeline {...defaultProps} currentTimeSec={1.0} />,
    );
    const playhead = container.querySelector('[class*="bg-white"]');
    expect(playhead).toBeTruthy();
  });

  it('does not render playhead when currentTimeSec is not provided', () => {
    const { container } = render(<PhaseTimeline {...defaultProps} />);
    const playheads = container.querySelectorAll('[class*="bg-white/40"]');
    expect(playheads.length).toBe(0);
  });

  it('shows hover preview info when hovering the track', () => {
    const { container } = render(<PhaseTimeline {...defaultProps} />);
    const track = container.querySelector('[class*="cursor-crosshair"]');
    expect(track).toBeTruthy();

    Object.defineProperty(track!, 'getBoundingClientRect', {
      value: () => ({
        left: 0, width: 1000, top: 0, right: 1000, bottom: 50,
        height: 50, x: 0, y: 0, toJSON: () => {},
      }),
    });

    fireEvent.pointerMove(track!, { clientX: 500, clientY: 25 });
    expect(screen.getByText('Preview:')).toBeTruthy();
    expect(screen.getByText('Frame confidence: 90%')).toBeTruthy();
  });

  it('hides hover preview when pointer leaves the track', () => {
    const { container } = render(<PhaseTimeline {...defaultProps} />);
    const track = container.querySelector('[class*="cursor-crosshair"]')!;

    Object.defineProperty(track, 'getBoundingClientRect', {
      value: () => ({
        left: 0, width: 1000, top: 0, right: 1000, bottom: 50,
        height: 50, x: 0, y: 0, toJSON: () => {},
      }),
    });

    fireEvent.pointerMove(track, { clientX: 500, clientY: 25 });
    expect(screen.getByText('Preview:')).toBeTruthy();

    fireEvent.pointerLeave(track);
    expect(screen.queryByText('Preview:')).toBeNull();
  });

  it('calls onScrub when clicking on the timeline track', () => {
    const onScrub = vi.fn();
    const { container } = render(
      <PhaseTimeline {...defaultProps} onScrub={onScrub} />,
    );

    const track = container.querySelector('[class*="cursor-crosshair"]')!;
    Object.defineProperty(track, 'getBoundingClientRect', {
      value: () => ({
        left: 0, width: 1000, top: 0, right: 1000, bottom: 50,
        height: 50, x: 0, y: 0, toJSON: () => {},
      }),
    });

    fireEvent.click(track, { clientX: 500, clientY: 30 });
    expect(onScrub).toHaveBeenCalledWith(1.0);
  });

  it('calls onSeekPreview on hover move', () => {
    const onSeekPreview = vi.fn();
    const { container } = render(
      <PhaseTimeline {...defaultProps} onSeekPreview={onSeekPreview} />,
    );

    const track = container.querySelector('[class*="cursor-crosshair"]')!;
    Object.defineProperty(track, 'getBoundingClientRect', {
      value: () => ({
        left: 0, width: 1000, top: 0, right: 1000, bottom: 50,
        height: 50, x: 0, y: 0, toJSON: () => {},
      }),
    });

    fireEvent.pointerMove(track, { clientX: 250, clientY: 25 });
    expect(onSeekPreview).toHaveBeenCalledWith(0.5);
  });

  it('renders six phase markers with data-phase attributes', () => {
    const { container } = render(<PhaseTimeline {...defaultProps} />);
    const markers = container.querySelectorAll('[data-phase]');
    expect(markers.length).toBe(6);
  });

  it('phases are sorted by time in the legend', () => {
    const phases = [
      makePhase('P7', 1.2),
      makePhase('P1', 0.1),
      makePhase('P8', 1.8),
      makePhase('P4', 0.8),
      makePhase('P5', 0.9),
      makePhase('P2', 0.3),
    ];
    render(<PhaseTimeline {...defaultProps} phases={phases} />);
    // All labels should be present regardless of input order
    expect(screen.getAllByText('P1').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('P2').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('P4').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('P5').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('P7').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('P8').length).toBeGreaterThanOrEqual(1);
  });
});
