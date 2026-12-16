// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SessionHistoryPanel } from '../SessionHistoryPanel';
import type { PersistedSwingSession, SwingAnalysisResult } from '../../../types/swingAnalysis';

const mockLoad = vi.fn();
const mockDelete = vi.fn();

vi.mock('../../../utils/swingSessionStore', () => ({
  loadSwingSessions: (...args: unknown[]) => mockLoad(...args),
  deleteSwingSession: (...args: unknown[]) => mockDelete(...args),
  // L3 additions used by BeforeAfterCompare / import: no stored videos in tests.
  loadSwingVideo: async () => null,
  saveSwingSession: async () => {},
}));

function makeAnalysis(overrides: Partial<SwingAnalysisResult> = {}): SwingAnalysisResult {
  return {
    id: 'test-id-1', createdAt: Date.now(), source: 'upload', perspective: 'DTL',
    durationSec: 2.5, trimStartSec: 0, trimEndSec: 2.5, poseFrames: [],
    phases: [
      { id: 'P1', name: 'Address', timeSec: 0.1, confidence: 0.9 },
      { id: 'P2', name: 'Takeaway', timeSec: 0.3, confidence: 0.8 },
      { id: 'P4', name: 'Top', timeSec: 0.8, confidence: 0.85 },
      { id: 'P5', name: 'Transition', timeSec: 0.9, confidence: 0.7 },
      { id: 'P7', name: 'Impact', timeSec: 1.2, confidence: 0.9 },
      { id: 'P8', name: 'Finish', timeSec: 1.8, confidence: 0.8 },
    ],
    metrics: { spineAngleEstimate: 32.5, shoulderTiltEstimate: null, centerShiftProxy: null, headMovementProxy: null, backswingTimeSec: 0.7, downswingTimeSec: 0.3, tempoRatio: 2.3 },
    quality: { score: 82, poseDetectionRate: 0.95, averageLandmarkConfidence: 0.88, sampledFrames: 30, detectedFrames: 28, messages: [] },
    ...overrides,
  };
}

function makeSession(overrides: Partial<PersistedSwingSession> = {}): PersistedSwingSession {
  return {
    id: 'session-1', createdAt: Date.now() - 60000, source: 'upload', perspective: 'DTL',
    fileName: 'my_swing.mp4', analysis: makeAnalysis(), ...overrides,
  };
}

describe('SessionHistoryPanel', () => {
  const defaultProps = { onReopenSession: vi.fn() };
  beforeEach(() => { vi.clearAllMocks(); });

  it('shows loading state initially', () => {
    mockLoad.mockReturnValue(new Promise(() => {}));
    render(<SessionHistoryPanel {...defaultProps} />);
    expect(screen.getByText(/Loading sessions/)).toBeTruthy();
  });

  it('shows empty state when no sessions', async () => {
    mockLoad.mockResolvedValue([]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('No sessions yet')).toBeTruthy(); });
  });

  it('renders session cards with file name and perspective', async () => {
    mockLoad.mockResolvedValue([makeSession({ fileName: 'golf_swing.mp4', perspective: 'DTL' })]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('golf_swing.mp4')).toBeTruthy(); });
    expect(screen.getByText('DTL')).toBeTruthy();
  });

  it('displays Good quality badge', async () => {
    mockLoad.mockResolvedValue([makeSession()]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText(/Good \(82%\)/)).toBeTruthy(); });
  });

  it('shows Usable badge for mid-range quality', async () => {
    mockLoad.mockResolvedValue([makeSession({ analysis: makeAnalysis({ quality: { score: 60, poseDetectionRate: 0.7, averageLandmarkConfidence: 0.6, sampledFrames: 30, detectedFrames: 21, messages: [] } }) })]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText(/Usable \(60%\)/)).toBeTruthy(); });
  });

  it('shows Low badge for poor quality', async () => {
    mockLoad.mockResolvedValue([makeSession({ analysis: makeAnalysis({ quality: { score: 30, poseDetectionRate: 0.4, averageLandmarkConfidence: 0.3, sampledFrames: 30, detectedFrames: 12, messages: [] } }) })]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText(/Low \(30%\)/)).toBeTruthy(); });
  });

  it('calls onReopenSession with the full session when Reopen is clicked', async () => {
    const session = makeSession({ id: 's1', fileName: 'golf_swing.mp4' });
    mockLoad.mockResolvedValue([session]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('golf_swing.mp4')).toBeTruthy(); });
    fireEvent.click(screen.getByText('Reopen'));
    expect(defaultProps.onReopenSession).toHaveBeenCalledWith(session);
  });

  it('calls deleteSwingSession and removes card on Delete', async () => {
    mockDelete.mockResolvedValue(undefined);
    mockLoad.mockResolvedValue([makeSession({ id: 's-del', fileName: 'to_delete.mp4' })]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('to_delete.mp4')).toBeTruthy(); });
    fireEvent.click(screen.getByText('Delete'));
    await waitFor(() => { expect(mockDelete).toHaveBeenCalledWith('s-del'); });
    await waitFor(() => { expect(screen.queryByText('to_delete.mp4')).toBeNull(); });
  });

  it('displays tempo and spine angle metrics', async () => {
    mockLoad.mockResolvedValue([makeSession()]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText(/Tempo 2\.3/)).toBeTruthy(); });
    expect(screen.getByText(/Spine 32\.5°/)).toBeTruthy();
  });

  it('shows session count in header', async () => {
    mockLoad.mockResolvedValue([makeSession({ id: 's1' }), makeSession({ id: 's2', fileName: 'second.mp4' })]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('2 saved')).toBeTruthy(); });
  });

  it('shows error state on load failure', async () => {
    mockLoad.mockRejectedValue(new Error('DB failure'));
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('DB failure')).toBeTruthy(); });
  });

  it('shows Webcam source label', async () => {
    mockLoad.mockResolvedValue([makeSession({ source: 'recording', fileName: 'Recorded.webm' })]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('Webcam')).toBeTruthy(); });
  });

  it('shows Upload source label', async () => {
    mockLoad.mockResolvedValue([makeSession({ source: 'upload', fileName: 'upload.mp4' })]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('Upload')).toBeTruthy(); });
  });

  it('refresh button reloads sessions', async () => {
    mockLoad.mockResolvedValue([makeSession({ id: 'old1' })]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('1 saved')).toBeTruthy(); });
    mockLoad.mockResolvedValue([
      makeSession({ id: 'old1' }),
      makeSession({ id: 'new1', fileName: 'new_swing.mp4' }),
    ]);
    fireEvent.click(screen.getByText('Refresh'));
    await waitFor(() => { expect(screen.getByText('2 saved')).toBeTruthy(); });
    expect(mockLoad).toHaveBeenCalledTimes(2);
  });

  it('renders multiple session cards', async () => {
    mockLoad.mockResolvedValue([
      makeSession({ id: 's1', fileName: 'swing_1.mp4', perspective: 'DTL' }),
      makeSession({ id: 's2', fileName: 'swing_2.mp4', perspective: 'FaceOn' }),
      makeSession({ id: 's3', fileName: 'swing_3.mp4', perspective: 'DTL' }),
    ]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('swing_1.mp4')).toBeTruthy();
      expect(screen.getByText('swing_2.mp4')).toBeTruthy();
      expect(screen.getByText('swing_3.mp4')).toBeTruthy();
      expect(screen.getByText('3 saved')).toBeTruthy();
    });
  });

  it('shows pending hint when one session is selected for comparison', async () => {
    mockLoad.mockResolvedValue([makeSession({ id: 's1', fileName: 'a.mp4' })]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('a.mp4')).toBeTruthy(); });
    fireEvent.click(screen.getByText('Compare'));
    expect(screen.getByText(/1\/2 selected/)).toBeTruthy();
  });

  it('renders side-by-side comparison when two sessions are selected', async () => {
    const a = makeSession({
      id: 'sa',
      fileName: 'swing_a.mp4',
      analysis: makeAnalysis({ metrics: { ...makeAnalysis().metrics, tempoRatio: 2.1, spineAngleEstimate: 30.0 } }),
    });
    const b = makeSession({
      id: 'sb',
      fileName: 'swing_b.mp4',
      analysis: makeAnalysis({ metrics: { ...makeAnalysis().metrics, tempoRatio: 3.2, spineAngleEstimate: 34.5 } }),
    });
    mockLoad.mockResolvedValue([a, b]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('swing_a.mp4')).toBeTruthy(); });
    fireEvent.click(document.getElementById('btn-compare-sa')!);
    fireEvent.click(document.getElementById('btn-compare-sb')!);
    expect(screen.getByText('Comparison')).toBeTruthy();
    expect(screen.getByText('Tempo')).toBeTruthy();
    // Values now appear in both the metric table and the L3 delta table.
    expect(screen.getAllByText('2.1').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('3.2').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('30.0°').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('34.5°').length).toBeGreaterThanOrEqual(1);
  });

  it('clear button closes the comparison', async () => {
    mockLoad.mockResolvedValue([
      makeSession({ id: 'sa', fileName: 'swing_a.mp4' }),
      makeSession({ id: 'sb', fileName: 'swing_b.mp4' }),
    ]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('swing_a.mp4')).toBeTruthy(); });
    fireEvent.click(document.getElementById('btn-compare-sa')!);
    fireEvent.click(document.getElementById('btn-compare-sb')!);
    expect(screen.getByText('Comparison')).toBeTruthy();
    fireEvent.click(screen.getByText('Clear'));
    expect(screen.queryByText('Comparison')).toBeNull();
  });

  it('replacing a selected session with a third keeps comparison at two', async () => {
    mockLoad.mockResolvedValue([
      makeSession({ id: 's1', fileName: 'one.mp4' }),
      makeSession({ id: 's2', fileName: 'two.mp4' }),
      makeSession({ id: 's3', fileName: 'three.mp4' }),
    ]);
    render(<SessionHistoryPanel {...defaultProps} />);
    await waitFor(() => { expect(screen.getByText('one.mp4')).toBeTruthy(); });
    fireEvent.click(document.getElementById('btn-compare-s1')!);
    fireEvent.click(document.getElementById('btn-compare-s2')!);
    expect(screen.getByText('Comparison')).toBeTruthy();
    fireEvent.click(document.getElementById('btn-compare-s3')!); // s3 replaces oldest (s1)
    // Comparison should still show (still 2 selected).
    expect(screen.getByText('Comparison')).toBeTruthy();
  });
});
