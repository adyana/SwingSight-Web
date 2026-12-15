import { describe, it, expect } from 'vitest';
import request from 'supertest';

import { app } from '../../server';

// SwingSight-Web is local-only: the server exposes just the health check.
// Coaching/analysis run in the browser (see coachRules tests), so there are
// no /api/ai/* endpoints anymore — they must 404 as JSON, not crash or hang.
describe('server API', () => {
  it('GET /api/health returns ok with service info', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('swingsight-web');
    expect(res.body.ai).toBe('local-rules');
    expect(typeof res.body.timestamp).toBe('number');
  });

  it('removed AI endpoints return JSON 404', async () => {
    for (const route of ['/api/ai/analyze-swing', '/api/ai/caddy-recommend']) {
      const res = await request(app).post(route).send({ club: 'Driver' });
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    }
  });

  it('unknown API routes return JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(typeof res.body.error).toBe('string');
  });
});
