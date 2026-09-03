import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// Mock the Gemini client so we can exercise both the success path and the
// local fallback (when Gemini is unavailable) without making network calls.
const mockGenerateContent = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = {
      generateContent: (...args: unknown[]) => mockGenerateContent(...args),
    };
  },
}));

import { app } from '../../server';

const VALID_ANALYZE = {
  club: 'Driver (1W)',
  clubheadSpeed: 114,
  ballSpeed: 168,
  smashFactor: 1.48,
  launchAngle: 11.5,
  spinRate: 2400,
  attackAngle: 3,
  swingPath: 2.5,
  faceAngle: 1,
  faceToPath: -1.5,
  carryDistance: 285,
  totalDistance: 305,
  apexHeight: 95,
  lateralDeviation: 4,
};

describe('server API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: Gemini is unavailable -> the server should emit its fallback.
    mockGenerateContent.mockRejectedValue(new Error('Gemini unavailable'));
  });

  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.timestamp).toBe('number');
  });

  /* ─── /api/ai/analyze-swing validation ─── */

  it('analyze-swing returns 400 when the body is not an object', async () => {
    const res = await request(app).post('/api/ai/analyze-swing').send('nope');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(typeof res.body.error).toBe('string');
  });

  it('analyze-swing returns 400 when club is missing', async () => {
    const res = await request(app)
      .post('/api/ai/analyze-swing')
      .send({ clubheadSpeed: 114 });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('club');
  });

  it('analyze-swing returns 400 when clubheadSpeed is not a number', async () => {
    const res = await request(app)
      .post('/api/ai/analyze-swing')
      .send({ club: 'Driver', clubheadSpeed: 'fast' });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('clubheadSpeed');
  });

  it('analyze-swing returns 400 when clubheadSpeed is negative', async () => {
    const res = await request(app)
      .post('/api/ai/analyze-swing')
      .send({ club: 'Driver', clubheadSpeed: -5 });
    expect(res.status).toBe(400);
  });

  /* ─── /api/ai/analyze-swing success / fallback ─── */

  it('analyze-swing returns structured fallback when Gemini is unavailable', async () => {
    const res = await request(app).post('/api/ai/analyze-swing').send(VALID_ANALYZE);
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    const fb = res.body.fallback;
    expect(fb).toBeTruthy();
    expect(typeof fb.summary).toBe('string');
    expect(typeof fb.shotShapeClassification).toBe('string');
    expect(Array.isArray(fb.strengths)).toBe(true);
    expect(Array.isArray(fb.leaks)).toBe(true);
    expect(typeof fb.biomechanicsFeedback).toBe('string');
    expect(Array.isArray(fb.drills)).toBe(true);
    expect(typeof fb.pgaTourComparison).toBe('string');
  });

  it('analyze-swing returns parsed analysis on Gemini success', async () => {
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({
        summary: 'Great shot',
        shotShapeClassification: 'High Push Draw',
        strengths: ['Speed'],
        leaks: ['Face control'],
        biomechanicsFeedback: 'Solid sequence',
        drills: [{ name: 'Gate Drill', focus: 'Path', instructions: 'Do it' }],
        pgaTourComparison: 'Tour competitive',
      }),
    });
    const res = await request(app).post('/api/ai/analyze-swing').send(VALID_ANALYZE);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.analysis.summary).toBe('Great shot');
  });

  /* ─── /api/ai/caddy-recommend validation ─── */

  it('caddy-recommend returns 400 when targetDistanceYards is missing', async () => {
    const res = await request(app)
      .post('/api/ai/caddy-recommend')
      .send({ windSpeedMph: 12 });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('caddy-recommend returns 400 when targetDistanceYards is not a positive number', async () => {
    const res = await request(app)
      .post('/api/ai/caddy-recommend')
      .send({ targetDistanceYards: 'one hundred' });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('targetDistanceYards');
  });

  it('caddy-recommend returns 400 when targetDistanceYards is zero', async () => {
    const res = await request(app)
      .post('/api/ai/caddy-recommend')
      .send({ targetDistanceYards: 0 });
    expect(res.status).toBe(400);
  });

  /* ─── /api/ai/caddy-recommend success / fallback ─── */

  it('caddy-recommend returns structured fallback when Gemini is unavailable', async () => {
    const res = await request(app)
      .post('/api/ai/caddy-recommend')
      .send({ targetDistanceYards: 175, windSpeedMph: 12 });
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    const rec = res.body.recommendation;
    expect(rec).toBeTruthy();
    expect(typeof rec.playsLikeDistance).toBe('number');
    expect(typeof rec.recommendedClub).toBe('string');
    expect(typeof rec.trajectoryStyle).toBe('string');
    expect(typeof rec.aimOffset).toBe('string');
    expect(typeof rec.strategyNote).toBe('string');
  });

  it('caddy-recommend returns parsed recommendation on Gemini success', async () => {
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({
        playsLikeDistance: 160,
        recommendedClub: '7 Iron',
        trajectoryStyle: 'Knockdown',
        aimOffset: '2 yards left',
        strategyNote: 'Play the front of the green.',
      }),
    });
    const res = await request(app)
      .post('/api/ai/caddy-recommend')
      .send({ targetDistanceYards: 175 });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.recommendation.recommendedClub).toBe('7 Iron');
  });
});
