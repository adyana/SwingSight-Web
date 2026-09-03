// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MetricConfidenceLabels } from '../MetricConfidenceLabels';
import type { AnalysisQuality, SwingPerspective } from '../../../types/swingAnalysis';

function makeQuality(score: number, overrides: Partial<AnalysisQuality> = {}): AnalysisQuality {
  return {
    score,
    poseDetectionRate: 80,
    averageLandmarkConfidence: 0.85,
    sampledFrames: 60,
    detectedFrames: 55,
    messages: ['All good'],
    ...overrides,
  };
}

const defaultProps = {
  quality: makeQuality(85),
  perspective: 'DTL' as SwingPerspective,
};

describe('MetricConfidenceLabels', () => {
  it('renders the header', () => {
    render(<MetricConfidenceLabels {...defaultProps} />);
    expect(screen.getByText('Metric Confidence')).toBeTruthy();
  });

  it('renders an overall confidence badge based on quality score', () => {
    render(<MetricConfidenceLabels {...defaultProps} />);
    expect(screen.getByText('Overall: Good')).toBeTruthy();
  });

  it('labels overall confidence as Usable for mid-range quality', () => {
    render(<MetricConfidenceLabels {...defaultProps} quality={makeQuality(60)} />);
    expect(screen.getByText('Overall: Usable')).toBeTruthy();
  });

  it('labels overall confidence as Low for poor quality', () => {
    render(<MetricConfidenceLabels {...defaultProps} quality={makeQuality(40)} />);
    expect(screen.getByText('Overall: Low')).toBeTruthy();
  });

  it('renders all seven metric rows by default', () => {
    render(<MetricConfidenceLabels {...defaultProps} />);
    expect(screen.getByText('Spine Angle Estimate')).toBeTruthy();
    expect(screen.getByText('Shoulder Tilt Estimate')).toBeTruthy();
    expect(screen.getByText('Center Shift Proxy')).toBeTruthy();
    expect(screen.getByText('Head Movement Proxy')).toBeTruthy();
    expect(screen.getByText('Backswing Time Sec')).toBeTruthy();
    expect(screen.getByText('Downswing Time Sec')).toBeTruthy();
    expect(screen.getByText('Tempo Ratio')).toBeTruthy();
  });

  it('renders source as Video-derived', () => {
    render(<MetricConfidenceLabels {...defaultProps} />);
    expect(screen.getAllByText('Video-derived').length).toBeGreaterThan(0);
  });

  it('shows best camera perspective labels', () => {
    render(<MetricConfidenceLabels {...defaultProps} />);
    expect(screen.getAllByText('Best: Down-the-line').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Best: Face-on').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Best: Both angles').length).toBeGreaterThan(0);
  });

  it('shows a suboptimal angle warning when metric perspective does not match current', () => {
    // perspective is DTL; centerShiftProxy/headMovement best from FaceOn/DTL
    render(<MetricConfidenceLabels {...defaultProps} />);
    expect(screen.getAllByText('suboptimal angle').length).toBeGreaterThan(0);
  });

  it('does not flag suboptimal angle when perspective matches all shown metrics', () => {
    render(
      <MetricConfidenceLabels
        {...defaultProps}
        perspective="FaceOn"
        metrics={['centerShiftProxy']}
      />,
    );
    expect(screen.queryByText('suboptimal angle')).toBeNull();
  });

  it('honors a filtered metrics list', () => {
    render(<MetricConfidenceLabels {...defaultProps} metrics={['tempoRatio']} />);
    expect(screen.getByText('Tempo Ratio')).toBeTruthy();
    expect(screen.queryByText('Spine Angle Estimate')).toBeNull();
  });
});
