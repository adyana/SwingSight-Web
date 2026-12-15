import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';

dotenv.config({ path: '.env.local' });
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT ?? 3000);

// SwingSight-Web is local-only: coaching runs in the browser (coachRules.ts),
// so the server only provides the health check and static hosting.
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now(), service: 'swingsight-web', ai: 'local-rules' });
});

// Unknown API routes return JSON 404s instead of the SPA shell.
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: `Unknown API route: ${req.method} ${req.path}` });
});

// Vite middleware / static files
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    // SPA fallback: serve index.html for any other path (tab-based router has
    // no URL routes, but this still covers deep links and refreshes). Express 4
    // path-to-regexp treats '*' as a universal wildcard; 'path*' variants only
    // match paths ending in the literal suffix, which silently 404s otherwise.
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Golf Swing Analyzer Server running on http://localhost:${PORT}`);
  });
}

// Only start the listener when this module is executed directly (not when
// imported by the test suite), so the Express app can be tested in isolation.
// Works for both the dev entry (`tsx server.ts`) and the bundled production
// entry (`node dist/server.cjs`), independent of module format.
const isDirectRun = !!process.argv[1] && (
  path.resolve(process.argv[1]).endsWith('server.ts') ||
  path.resolve(process.argv[1]).endsWith('server.cjs')
);

export { app };

if (isDirectRun) {
  startServer();
}
