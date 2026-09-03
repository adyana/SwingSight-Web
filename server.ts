import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config({ path: '.env.local' });
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT ?? 3000);

app.use(express.json({ limit: '10mb' }));

// Lazy init for Gemini API
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

/* ------------------------------------------------------------------ */
/*  Request validation helpers                                          */
/* ------------------------------------------------------------------ */

type PayloadValidation = { ok: true } | { ok: false; error: string };

function validateAnalyzeSwingPayload(body: unknown): PayloadValidation {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;
  if (!b.club) {
    return { ok: false, error: 'Missing required field: club.' };
  }
  if (
    b.clubheadSpeed !== undefined &&
    (typeof b.clubheadSpeed !== 'number' || !Number.isFinite(b.clubheadSpeed))
  ) {
    return { ok: false, error: 'clubheadSpeed must be a finite number.' };
  }
  if (typeof b.clubheadSpeed === 'number' && b.clubheadSpeed < 0) {
    return { ok: false, error: 'clubheadSpeed must be non-negative.' };
  }
  return { ok: true };
}

function validateCaddyPayload(body: unknown): PayloadValidation {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;
  const target = b.targetDistanceYards;
  if (
    target === undefined ||
    target === null ||
    typeof target !== 'number' ||
    !Number.isFinite(target) ||
    target <= 0
  ) {
    return { ok: false, error: 'targetDistanceYards must be a positive number.' };
  }
  return { ok: true };
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// AI Swing Analysis Endpoint
app.post('/api/ai/analyze-swing', async (req, res) => {
  try {
    const validation = validateAnalyzeSwingPayload(req.body);
    if (validation.ok === false) {
      res.status(400).json({ success: false, error: validation.error });
      return;
    }
    const {
      club,
      clubheadSpeed,
      ballSpeed,
      smashFactor,
      launchAngle,
      spinRate,
      attackAngle,
      swingPath,
      faceAngle,
      faceToPath,
      tempoRatio,
      carryDistance,
      totalDistance,
      apexHeight,
      lateralDeviation,
      biomechanics,
      poseAnalysis,
    } = req.body;

    const ai = getGeminiClient();

    const prompt = `You are a PGA Master Teaching Professional and TrackMan/FlightScope Master Ball Flight Specialist.
Analyze the following golf shot and swing telemetry data:

=== SHOT TELEMETRY ===
- Club: ${club?.name || club?.shortName || club || 'Driver'}
- Clubhead Speed: ${clubheadSpeed} mph
- Ball Speed: ${ballSpeed} mph
- Smash Factor: ${smashFactor}
- Launch Angle: ${launchAngle}°
- Spin Rate: ${spinRate} RPM
- Attack Angle: ${attackAngle}° (${attackAngle > 0 ? 'Upward' : 'Downward'})
- Swing Path: ${swingPath}° (${swingPath > 0 ? 'In-to-Out (Push/Draw)' : swingPath < 0 ? 'Out-to-In (Fade/Slice)' : 'Neutral'})
- Face Angle: ${faceAngle}° (${faceAngle > 0 ? 'Open' : faceAngle < 0 ? 'Closed' : 'Square'})
- Face-to-Path: ${faceToPath}°
- Tempo Ratio: ${tempoRatio ?? biomechanics?.tempoRatio ?? 'not available'}:1 (PGA Tour Benchmark is approximately 3.0:1)
- Carry Distance: ${carryDistance} yds
- Total Distance: ${totalDistance} yds
- Apex Height: ${apexHeight} ft
- Lateral Deviation: ${lateralDeviation > 0 ? `${lateralDeviation} yds Right` : lateralDeviation < 0 ? `${Math.abs(lateralDeviation)} yds Left` : 'Dead Straight'}

=== BIOMECHANICS TELEMETRY ===
- Address Spine Tilt: ${biomechanics?.addressSpine || '28'}°
- Top Shoulder Turn: ${biomechanics?.shoulderTurn || '92'}°
- Top Hip Turn: ${biomechanics?.hipTurnTop || '44'}°
- Impact Hip Rotation: ${biomechanics?.impactHipTurn || '38'}° (Tour avg: 36-45°)
- Shaft Lean at Impact: ${biomechanics?.shaftLean || '8.5'}°
- Weight Transfer Impact: ${biomechanics?.weightTransferLead || '78'}% Lead Foot
${poseAnalysis ? `\n=== BROWSER POSE ANALYSIS (MediaPipe) ===
- Source: ${poseAnalysis.perspective} camera perspective
- Duration: ${poseAnalysis.durationSec.toFixed(1)}s
- Pose Detection Rate: ${poseAnalysis.quality.poseDetectionRate.toFixed(0)}%
- Average Confidence: ${poseAnalysis.quality.averageLandmarkConfidence.toFixed(0)}%
- Pose-Detected Tempo: ${poseAnalysis.metrics.tempoRatio?.toFixed(2) ?? 'N/A'}:1
- Spine Angle Estimate: ${poseAnalysis.metrics.spineAngleEstimate?.toFixed(1) ?? 'N/A'}°
- Shoulder Tilt Estimate: ${poseAnalysis.metrics.shoulderTiltEstimate?.toFixed(1) ?? 'N/A'}°
- Center-of-Mass Shift Proxy: ${poseAnalysis.metrics.centerShiftProxy != null ? `${poseAnalysis.metrics.centerShiftProxy.toFixed(1)}%` : 'N/A'}
- Head Movement Proxy: ${poseAnalysis.metrics.headMovementProxy != null ? `${poseAnalysis.metrics.headMovementProxy.toFixed(1)}%` : 'N/A'}
- Swing Phases Detected: ${poseAnalysis.phases.map(p => `${p.id} (${(p.confidence * 100).toFixed(0)}% conf @ ${p.timeSec}s)`).join(', ')}
- Quality Score: ${poseAnalysis.quality.score}/100
- Quality Notes: ${poseAnalysis.quality.messages.join('; ')}
\nNOTE: Pose metrics are browser-local approximations. Prioritize this data for body-sequence and tempo insights where available, but cross-reference with the modeled biomechanics above.` : ''}

Please return a comprehensive, highly professional, encouraging analysis formatted in JSON:
{
  "summary": "1-2 sentence executive assessment of the shot quality and ball flight trajectory",
  "shotShapeClassification": "e.g. High Push Draw, Piercing Tour Fade, Low Stinger, Pull Hook, Wipe Slice, etc.",
  "strengths": ["list of 2-3 specific launch or kinematic numbers that are dialed in"],
  "leaks": ["list of 2-3 specific energy leaks, face control faults, or delivery inconsistencies"],
  "biomechanicsFeedback": "Detailed breakdown of the body rotation, sequence, tempo ratio, and kinematic chain",
  "drills": [
    {
      "name": "Drill Name",
      "focus": "What it fixes (e.g. Swing Path / Face Control / Weight Shift)",
      "instructions": "Step-by-step cue to practice on the range"
    }
  ],
  "pgaTourComparison": "How this specific delivery compares against PGA Tour averages for this club"
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.7-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text || '{}';
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }

    res.json({ success: true, analysis: parsed });
  } catch (error: any) {
    console.error('Error in /api/ai/analyze-swing:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to generate swing analysis',
      fallback: {
        summary: 'Your delivery exhibits solid speed potential with manageable dispersion.',
        shotShapeClassification: 'Controlled Trajectory',
        strengths: ['Consistent smash factor efficiency', 'Solid swing speed output'],
        leaks: ['Minor face-to-path divergence at impact', 'Slight early extension before release'],
        biomechanicsFeedback: 'Maintain posture through transition and allow the pelvis to open naturally toward the target.',
        drills: [
          {
            name: 'Alignment Stick Gate Drill',
            focus: 'Delivery Path & Face Angle',
            instructions: 'Place an alignment stick 4 inches outside the ball line pointing 2 degrees right of target to groove an inside-out path.'
          }
        ],
        pgaTourComparison: 'Speed is in the amateur competitive tier; optimizing attack angle will unlock 12+ carry yards.'
      }
    });
  }
});

// AI Caddy / Wind & Course Strategy Endpoint
app.post('/api/ai/caddy-recommend', async (req, res) => {
  try {
    const validation = validateCaddyPayload(req.body);
    if (validation.ok === false) {
      res.status(400).json({ success: false, error: validation.error });
      return;
    }
    const {
      targetDistanceYards,
      windSpeedMph,
      windDirection,
      elevationFeet,
      temperatureF,
      altitudeFeet,
      lieCondition,
    } = req.body;

    const ai = getGeminiClient();

    const prompt = `You are a PGA Tour Caddy. Calculate the effective playing yardage and recommend the exact club & shot strategy.
Conditions:
- Target Flag Distance: ${targetDistanceYards} yards
- Wind: ${windSpeedMph} mph from ${windDirection || 'Headwind'}
- Elevation: ${elevationFeet > 0 ? `+${elevationFeet} ft uphill` : `${elevationFeet} ft downhill`}
- Temperature: ${temperatureF || 72}°F
- Altitude: ${altitudeFeet || 0} ft above sea level
- Lie Condition: ${lieCondition || 'Fairway Tight Lie'}

Provide JSON output:
{
  "playsLikeDistance": number (adjusted yards),
  "recommendedClub": "e.g. 7 Iron or 8 Iron",
  "trajectoryStyle": "e.g. Knockdown 3/4 punch, Full high soft-landing fade",
  "aimOffset": "e.g. 4 yards left of pin to ride left-to-right crosswind",
  "strategyNote": "Detailed caddy advice on landing spot and spin control"
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.7-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ success: true, recommendation: parsed });
  } catch (error: any) {
    console.error('Error in /api/ai/caddy-recommend:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      recommendation: {
        playsLikeDistance: req.body.targetDistanceYards || 150,
        recommendedClub: '7 Iron',
        trajectoryStyle: 'Smooth 3/4 Stock Shot',
        aimOffset: 'Direct at center of green',
        strategyNote: 'Standard clubbing based on moderate conditions.'
      }
    });
  }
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
    app.get('*', (req, res) => {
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

export { app, getGeminiClient, validateAnalyzeSwingPayload, validateCaddyPayload };

if (isDirectRun) {
  startServer();
}
