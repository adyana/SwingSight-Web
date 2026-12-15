/**
 * SwingSight Web — Golf Swing Analyzer & 3D Shot Tracer Data Types
 */

export type ClubCategory = 'wood' | 'iron' | 'wedge' | 'hybrid';

export interface ClubSpec {
  id: string;
  name: string;
  shortName: string;
  category: ClubCategory;
  defaultLoft: number; // degrees
  defaultSpeed: number; // mph
  defaultAttackAngle: number; // degrees
  defaultSmashFactor: number;
  defaultSpin: number; // RPM
  color: string;
}

export interface TrajectoryPoint {
  x: number; // Lateral deviation (yards, + right, - left)
  y: number; // Height / Altitude (feet)
  z: number; // Forward downrange distance (yards)
  t: number; // Elapsed time (seconds)
  speed: number; // Current speed (mph)
}

export type TracerColorTheme = 'emerald' | 'cyan' | 'gold' | 'crimson' | 'violet';

export interface TracerThemeConfig {
  id: TracerColorTheme;
  name: string;
  primaryColor: string;
  glowColor: string;
  hex: string;
  threeColor: number;
  tailwindBorder: string;
  tailwindBg: string;
  tailwindText: string;
}

export interface BiomechanicsPhaseData {
  phaseId: 'P1' | 'P4' | 'P7' | 'P8';
  phaseName: string;
  spineAngle: number; // deg
  shoulderTurn: number; // deg
  hipTurn: number; // deg
  wristHinge: number; // deg
  leadWeightPct: number; // % (0 - 100)
  shaftLean: number; // deg
  headPositionX: number; // offset
  headPositionY: number;
}

export interface BiomechanicsTelemetry {
  addressSpine: number;
  shoulderTurn: number;
  hipTurnTop: number;
  impactHipTurn: number;
  shaftLean: number;
  weightTransferLead: number;
  wristHingeTop: number;
  tempoRatio: number; // e.g. 3.0:1
  backswingTimeSec: number;
  downswingTimeSec: number;
}

export interface ShotTelemetry {
  id: string;
  timestamp: number;
  shotName: string;
  club: ClubSpec;
  
  // Launch Delivery Inputs & Results
  clubheadSpeed: number; // mph
  ballSpeed: number; // mph
  smashFactor: number; // ratio (e.g. 1.48)
  launchAngle: number; // deg (e.g. 11.5)
  launchDirection: number; // deg azimuth (- left, + right)
  spinRate: number; // total RPM
  backspin: number; // RPM
  sidespin: number; // RPM (- left/draw, + right/fade)
  attackAngle: number; // deg (- down, + up)
  swingPath: number; // deg (- out-to-in, + in-to-out)
  faceAngle: number; // deg (- closed, + open)
  faceToPath: number; // faceAngle - swingPath
  dynamicLoft: number; // deg
  
  // Flight Results
  carryDistance: number; // yards
  totalDistance: number; // yards
  apexHeight: number; // feet
  hangTime: number; // seconds
  lateralDeviation: number; // yards (- left, + right)
  landingAngle: number; // deg
  curveType: 'Straight' | 'Draw' | 'Fade' | 'Hook' | 'Slice' | 'Push' | 'Pull';
  
  // 3D Path coordinates
  trajectoryPoints: TrajectoryPoint[];
  
  // Biomechanics
  biomechanics: BiomechanicsTelemetry;
}

export interface ShotPreset {
  id: string;
  name: string;
  description: string;
  clubId: string;
  clubheadSpeed: number;
  attackAngle: number;
  swingPath: number;
  faceAngle: number;
  tag: string;
}

/** Coaching analysis produced locally by rule-based engine (coachRules.ts). */
export interface CoachAnalysisResult {
  summary: string;
  shotShapeClassification: string;
  strengths: string[];
  leaks: string[];
  biomechanicsFeedback: string;
  drills: Array<{
    name: string;
    focus: string;
    instructions: string;
  }>;
  pgaTourComparison: string;
}

/** Caddy recommendation produced locally by rule-based engine (coachRules.ts). */
export interface CaddyRecommendation {
  playsLikeDistance: number;
  recommendedClub: string;
  trajectoryStyle: string;
  aimOffset: string;
  strategyNote: string;
}

export interface ClubMatrixRow {
  club: ClubSpec;
  shotsCount: number;
  avgCarry: number;
  avgTotal: number;
  avgBallSpeed: number;
  avgLaunchAngle: number;
  avgSpinRate: number;
  dispersionYards: number;
}
