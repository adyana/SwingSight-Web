/**
 * Local rule-based coaching engine.
 *
 * SwingSight-Web is local-only: coaching insights are produced by these
 * deterministic rules from shot telemetry + (optional) browser pose
 * analysis. There is no network AI call, no API key, and no server round
 * trip — the same code path runs identically online and offline.
 */
import type { ShotTelemetry, CoachAnalysisResult, CaddyRecommendation } from '../types/golf';
import type { SwingAnalysisResult } from '../types/swingAnalysis';
import { fmtDist, fmtHeightFt, fmtSpeed, distValue, distUnitLabel, type DistanceUnit } from './units';

/** Build a coaching analysis from telemetry, enhanced by pose data when present. */
export function buildLocalAnalysis(
  shot: ShotTelemetry,
  poseAnalysis?: SwingAnalysisResult | null,
  distanceUnit: DistanceUnit = 'yd',
): CoachAnalysisResult {
  const pa = poseAnalysis ?? null;
  const poseTempo = pa?.metrics.tempoRatio;
  const effectiveTempo = poseTempo ?? shot.biomechanics.tempoRatio;
  const centerShiftHigh = pa != null && pa.metrics.centerShiftProxy != null && pa.metrics.centerShiftProxy > 5;
  const headMoveHigh = pa != null && pa.metrics.headMovementProxy != null && pa.metrics.headMovementProxy > 6;
  const lowQuality = pa != null && pa.quality.score < 50;

  // Strengths: launch data + pose
  const strengths: string[] = [
    `Smash factor efficiency measured at ${shot.smashFactor} (solid face contact)`,
    `Launch angle of ${shot.launchAngle}° matches optimal flight window for ${shot.club.shortName}`,
    `Apex height of ${fmtHeightFt(shot.apexHeight, distanceUnit)} provides ample landing descent control`,
  ];
  if (pa != null && pa.quality.score >= 75) {
    strengths.push(`Pose detection quality high (${pa.quality.score}%) — ${pa.phases.length} swing phases confidently identified`);
  }
  if (pa?.metrics.spineAngleEstimate != null) {
    strengths.push(`Spine angle estimate of ${pa.metrics.spineAngleEstimate.toFixed(1)}° from vertical — ${pa.metrics.spineAngleEstimate < 40 ? 'within tour range' : 'more forward bend than tour-typical — check camera angle (best from down-the-line)'}`);
  }

  // Leaks: launch data + pose stability flags
  const leaks: string[] = [
    shot.swingPath > 3.0
      ? 'Excessive in-to-out path (+3.0°+) risks over-hooking under pressure'
      : shot.swingPath < -2.5
        ? 'Out-to-in swing path reduces forward energy transfer and induces slice spin'
        : 'Face-to-path alignment requires tighter control at high speed',
    Math.abs(shot.faceToPath) > 2.0
      ? `Face-to-path divergence of ${shot.faceToPath}° is the primary cause of lateral curvature`
      : 'Minor rotational stalling through transition',
  ];
  if (centerShiftHigh) {
    leaks.push(`Excessive lateral center-of-mass shift detected (${pa!.metrics.centerShiftProxy!.toFixed(1)}%) — sway causes inconsistent low-point`);
  }
  if (headMoveHigh) {
    leaks.push(`Significant head movement detected (${pa!.metrics.headMovementProxy!.toFixed(1)}%) — head movement can pull the swing arc off-plane`);
  }

  // Biomechanics feedback: prefer pose tempo when measured
  let biomechFb = '';
  if (poseTempo != null) {
    const tempoDelta = poseTempo - 3.0;
    const tempoNote = Math.abs(tempoDelta) < 0.3
      ? 'Your pose-detected tempo is well within the PGA Tour benchmark (~3.0:1).'
      : tempoDelta > 0
        ? `Your tempo (${poseTempo.toFixed(1)}:1) is slightly slower than PGA benchmark — condense the transition.`
        : `Your tempo (${poseTempo.toFixed(1)}:1) is slightly fast — slow the backswing fractionally.`;
    biomechFb = `${tempoNote} Pelvis clearing at ${shot.biomechanics.impactHipTurn}°`;
    if (pa?.metrics.shoulderTiltEstimate != null) biomechFb += ` with shoulder tilt ~${pa.metrics.shoulderTiltEstimate.toFixed(1)}°`;
    biomechFb += '. Maintain posture and let the arms drop on-plane without early extension.';
  } else {
    biomechFb = `Your tempo ratio of ${shot.biomechanics.tempoRatio.toFixed(1)}:1 is near the PGA standard. Ensure your pelvis clears smoothly into impact (${shot.biomechanics.impactHipTurn}°) so the arms can drop on-plane without early extension.`;
  }
  if (lowQuality) biomechFb += ` Note: pose tracking confidence moderate (${pa!.quality.score}%) — re-record with a clearer full-body view.`;

  return {
    summary: pa != null
      ? `Your ${shot.club.name} swing (${pa.perspective} camera): simulated flight uses ${fmtSpeed(shot.clubheadSpeed, distanceUnit, 0)} clubhead speed for ${fmtDist(shot.carryDistance, distanceUnit)} carry (entered/estimated — not measured from video). Pose quality: ${pa.quality.score}%.`
      : `Your ${shot.club.name} delivery (simulated from entered delivery inputs): ${fmtSpeed(shot.clubheadSpeed, distanceUnit, 0)} clubhead speed, ${fmtDist(shot.carryDistance, distanceUnit)} carry, ${shot.curveType} flight path.`,
    shotShapeClassification: `${shot.curveType} Delivery (${shot.launchAngle}° Launch / ${shot.spinRate} RPM)`,
    strengths,
    leaks,
    biomechanicsFeedback: biomechFb,
    drills: [
      {
        name: 'Gate Alignment Stick Drill',
        focus: 'Delivery Path & Face Control',
        instructions: 'Place an alignment rod 4 inches outside the ball line angled at 2° to groove a neutral downswing path.',
      },
      {
        name: 'Pause at the Top Tempo Drill',
        focus: 'Kinematic Sequencing',
        instructions: `Make full shoulder turn backswings, pause at P4, and lead with left hip. Target tempo ~3.0:1 (yours: ${effectiveTempo.toFixed(1)}:1).`,
      },
      ...(centerShiftHigh || headMoveHigh
        ? [{
            name: 'Tee-Line Stability Drill',
            focus: 'Center of Mass Control',
            instructions: 'Place alignment rods in a hip-width gate. Practice swings must keep your hip edges within the gate through impact — limits lateral sway and head movement.',
          }]
        : []),
    ],
    pgaTourComparison: `Your ball speed of ${fmtSpeed(shot.ballSpeed, distanceUnit)} produces ${fmtDist(shot.carryDistance, distanceUnit)} carry. Optimizing attack angle to +3.0° on driver can unlock ${distValue(10, distanceUnit, 0)}–${distValue(15, distanceUnit, 0)} additional ${distUnitLabel(distanceUnit)}${pa != null ? `. Pose data confirms ${pa.phases.length} swing phases detected — solid biomechanical foundation.` : '.'}`,
  };
}

export interface CaddyInputs {
  targetDistanceYards: number;
  windSpeedMph: number;
  windDirection: string;
  elevationFeet: number;
}

/**
 * Rule-based plays-like calculation:
 * - headwind adds ~1.2 yd per mph, tailwind removes ~0.8 yd per mph,
 *   pure crosswind ~0.3 yd per mph (distance effect is small)
 * - uphill adds ~1 yd per 3 ft of elevation gain
 */
export function buildCaddyRecommendation(input: CaddyInputs, distanceUnit: DistanceUnit = 'yd'): CaddyRecommendation {
  const { targetDistanceYards, windSpeedMph, windDirection, elevationFeet } = input;
  const dir = windDirection.toLowerCase();
  let windAdj: number;
  if (dir.includes('tailwind')) windAdj = -windSpeedMph * 0.8;
  else if (dir.includes('headwind')) windAdj = windSpeedMph * 1.2;
  else windAdj = windSpeedMph * 0.3; // crosswind: minor distance effect
  const elevAdj = elevationFeet / 3;
  const playsLike = Math.round(targetDistanceYards + windAdj + elevAdj);
  const aimNote = dir.includes('left-to-right')
    ? 'aim left of the pin to allow for rightward wind drift'
    : dir.includes('right-to-left')
      ? 'aim right of the pin to allow for leftward wind drift'
      : 'aim at the center of the green';
  return {
    playsLikeDistance: playsLike,
    recommendedClub: playsLike > 180 ? '5-Iron' : playsLike > 165 ? '6-Iron' : '7-Iron',
    trajectoryStyle: 'Smooth 3/4 knockdown punch with low spin',
    aimOffset: `Aim offset: ${aimNote}`,
    strategyNote: `The ${fmtSpeed(windSpeedMph, distanceUnit, 0)} wind (${windDirection}) and ${fmtHeightFt(elevationFeet, distanceUnit, 0)} elevation change cause the target to play like ${fmtDist(playsLike, distanceUnit, 0)}. Club up and make a smooth 80% tempo swing.`,
  };
}
