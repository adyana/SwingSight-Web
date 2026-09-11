import { ClubSpec, ShotTelemetry, TrajectoryPoint, BiomechanicsTelemetry } from '../types/golf';

export interface FlightInputParams {
  club: ClubSpec;
  clubheadSpeed: number; // mph
  attackAngle: number; // deg
  swingPath: number; // deg (- out-to-in, + in-to-out)
  faceAngle: number; // deg (- closed, + open)
  windSpeedMph?: number;
  windDirectionDeg?: number;
  tempF?: number;
  shotName?: string;
  tempoRatio?: number; // backswing:downswing (e.g. 3.0)
  biomechanics?: Partial<BiomechanicsTelemetry>;
}

/**
 * Aerodynamic 3D Ball Flight Simulation Engine
 */
export function calculateShotFlight(params: FlightInputParams): ShotTelemetry {
  const { club, clubheadSpeed, attackAngle, swingPath, faceAngle } = params;

  // 1. Smash Factor calculation based on strike efficiency and clubhead speed
  let smashFactor = club.defaultSmashFactor;
  // Off-center penalty if face-to-path is high
  const faceToPath = faceAngle - swingPath;
  const deliveryDivergence = Math.abs(faceToPath) + Math.abs(attackAngle - club.defaultAttackAngle) * 0.4;
  smashFactor = Math.max(1.10, smashFactor - deliveryDivergence * 0.008);

  // 2. Ball Speed (mph)
  const ballSpeed = parseFloat((clubheadSpeed * smashFactor).toFixed(1));

  // 3. Dynamic Loft & Launch Angle (degrees)
  // 80% face angle / dynamic loft influence + 20% attack angle
  const dynamicLoft = Math.max(
    5.0,
    club.defaultLoft + attackAngle * 0.35 - (club.category === 'iron' ? 2.5 : 0.5)
  );
  
  let launchAngle = dynamicLoft * 0.75 + attackAngle * 0.25;
  launchAngle = Math.max(4.0, Math.min(52.0, parseFloat(launchAngle.toFixed(1))));

  // 4. Launch Direction (Azimuth degrees): 85% face angle + 15% swing path (D-Plane rule)
  const launchDirection = parseFloat((0.85 * faceAngle + 0.15 * swingPath).toFixed(1));

  // 5. Spin Rates (Backspin & Sidespin in RPM)
  // Backspin increases with dynamic loft and negative attack angle
  let backspin = club.defaultSpin + (club.defaultAttackAngle - attackAngle) * 220 + (dynamicLoft - club.defaultLoft) * 75;
  // Speed scaling
  backspin = backspin * (clubheadSpeed / club.defaultSpeed);
  backspin = Math.max(1200, Math.min(13000, Math.round(backspin)));

  // Sidespin: D-plane tilt caused by Face-to-Path divergence
  // Negative = draw/hook (curves left), Positive = fade/slice (curves right)
  const sidespin = Math.round(faceToPath * (240 + (ballSpeed * 0.8)));
  const totalSpin = Math.round(Math.sqrt(backspin * backspin + sidespin * sidespin));

  // 6. 3D Aerodynamic Flight Numerical Integration (Runge-Kutta / Step integrator)
  const FEET_TO_YARDS = 1.0 / 3.0;
  const FT_PER_SEC_PER_MPH = 1.46667;

  // Initial velocity vector in ft/s
  const v0_ft_s = ballSpeed * FT_PER_SEC_PER_MPH;
  const launchAngleRad = (launchAngle * Math.PI) / 180;
  const launchDirRad = (launchDirection * Math.PI) / 180;

  let vx = v0_ft_s * Math.cos(launchAngleRad) * Math.sin(launchDirRad); // lateral (+ right, - left)
  let vy = v0_ft_s * Math.sin(launchAngleRad); // vertical up
  let vz = v0_ft_s * Math.cos(launchAngleRad) * Math.cos(launchDirRad); // downrange

  let posX_ft = 0;
  let posY_ft = 0.25; // Tee height (ft)
  let posZ_ft = 0;

  const dt = 0.035; // time step (s)
  let t = 0;
  const g = 32.174; // gravity ft/s^2
  let currentBackspin = backspin;
  let currentSidespin = sidespin;

  const trajectoryPoints: TrajectoryPoint[] = [
    {
      x: 0,
      y: parseFloat(posY_ft.toFixed(1)),
      z: 0,
      t: 0,
      speed: ballSpeed,
    },
  ];

  let maxAltitude_ft = posY_ft;
  let hitGround = false;
  let hangTime = 0;

  // Aerodynamic constants for standard dimpled golf ball
  const ballMass_lbs = 0.1012; // 45.93g
  const ballRadius_ft = 0.069; // 1.68 inches diameter
  const ballArea_sqft = Math.PI * ballRadius_ft * ballRadius_ft;
  // Air density in SLUGS/ft³ (mass density) at sea level 59°F.
  // 0.0765 lbm/ft³ divided by gravity → 0.002378 slugs/ft³.
  // Using the weight density directly (0.0765) would inflate forces 32×,
  // causing the ball to decelerate almost instantly (~15yd carry).
  const airDensity = 0.0765 / g; // slugs/ft³

  while (!hitGround && t < 12.0) {
    t += dt;

    const currentV_ft_s = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const speedMph = currentV_ft_s / FT_PER_SEC_PER_MPH;

    // Drag coefficient Cd (dimpled ball transition regime)
    const reynolds = (currentV_ft_s * 2 * ballRadius_ft) / 0.000157;
    let cd = 0.22 + 0.12 / (1 + Math.exp((reynolds - 80000) / 25000));
    cd = Math.min(0.45, Math.max(0.20, cd));

    const dragForce = 0.5 * airDensity * ballArea_sqft * cd * currentV_ft_s * currentV_ft_s;
    const dragDecel = (dragForce * g) / (ballMass_lbs * currentV_ft_s);

    // Lift coefficient Cl from backspin (Magnus effect)
    // Boost factor (0.42) calibrates the simplified spin model toward real
    // Trackman carry distances for a 114mph driver (~277yd) without
    // over-lofting short-iron apex heights.
    const spinFactor = (currentBackspin * 2 * Math.PI * ballRadius_ft) / (60 * currentV_ft_s);
    const cl = Math.min(0.40, Math.max(0.05, 0.42 * Math.pow(spinFactor, 0.4)));
    const liftForce = 0.5 * airDensity * ballArea_sqft * cl * currentV_ft_s * currentV_ft_s;
    const liftAccel = (liftForce * g) / ballMass_lbs;

    // Lateral Magnus Force from sidespin (Draw / Fade curvature)
    const sideSpinFactor = (currentSidespin * 2 * Math.PI * ballRadius_ft) / (60 * currentV_ft_s);
    const cs = 0.24 * Math.max(-0.45, Math.min(0.45, Math.sign(sideSpinFactor) * Math.pow(Math.abs(sideSpinFactor), 0.45)));
    const sideForce = 0.5 * airDensity * ballArea_sqft * cs * currentV_ft_s * currentV_ft_s;
    const sideAccel = (sideForce * g) / ballMass_lbs;

    // Accelerations
    const ax = -dragDecel * vx + sideAccel * (vz / currentV_ft_s);
    const ay = -g - dragDecel * vy + liftAccel * (vz / currentV_ft_s);
    const az = -dragDecel * vz;

    // Update velocities
    vx += ax * dt;
    vy += ay * dt;
    vz += az * dt;

    // Update positions
    posX_ft += vx * dt;
    posY_ft += vy * dt;
    posZ_ft += vz * dt;

    if (posY_ft > maxAltitude_ft) {
      maxAltitude_ft = posY_ft;
    }

    // Spin decays smoothly over flight
    currentBackspin *= Math.exp(-0.038 * dt);
    currentSidespin *= Math.exp(-0.042 * dt);

    // Record point in yards (x, z) and feet (y)
    trajectoryPoints.push({
      x: parseFloat((posX_ft * FEET_TO_YARDS).toFixed(2)),
      y: parseFloat(Math.max(0, posY_ft).toFixed(1)),
      z: parseFloat((posZ_ft * FEET_TO_YARDS).toFixed(2)),
      t: parseFloat(t.toFixed(2)),
      speed: parseFloat(speedMph.toFixed(1)),
    });

    if (posY_ft <= 0 && t > 0.3) {
      hitGround = true;
      hangTime = t;
      break;
    }
  }

  // Safety: ensure hangTime is never zero to prevent division-by-zero in playback ticker
  if (hangTime <= 0) {
    hangTime = t > 0 ? t : 0.5;
  }

  // 7. Carry Distance (yards) & Landing Angle
  const carryDistance = parseFloat((posZ_ft * FEET_TO_YARDS).toFixed(1));
  const lateralDeviation = parseFloat((posX_ft * FEET_TO_YARDS).toFixed(1));
  const apexHeight = parseFloat(maxAltitude_ft.toFixed(1));

  // Landing descent angle (degrees)
  const landingSpeedHoriz = Math.sqrt(vx * vx + vz * vz);
  const landingAngle = Math.round((Math.atan2(Math.abs(vy), landingSpeedHoriz) * 180) / Math.PI);

  // 8. Ground Rollout simulation
  // Shallow landing angle (Driver ~38°) rolls 20-30 yards. Steep wedge (~50°+) checks up in 2-4 yards.
  let rollMultiplier = 0.08;
  if (club.category === 'wood') {
    rollMultiplier = Math.max(0.04, 0.14 - (landingAngle - 35) * 0.005);
  } else if (club.category === 'iron') {
    rollMultiplier = Math.max(0.02, 0.06 - (landingAngle - 42) * 0.003);
  } else {
    // Wedge
    rollMultiplier = 0.015;
  }
  const rolloutYards = parseFloat((carryDistance * rollMultiplier).toFixed(1));
  const totalDistance = parseFloat((carryDistance + rolloutYards).toFixed(1));

  // Add rollout ground points to trajectory
  const lastPoint = trajectoryPoints[trajectoryPoints.length - 1];
  const rollSteps = 5;
  for (let i = 1; i <= rollSteps; i++) {
    const frac = i / rollSteps;
    trajectoryPoints.push({
      x: parseFloat((lastPoint.x + (lateralDeviation * 0.05 * frac)).toFixed(2)),
      y: 0,
      z: parseFloat((lastPoint.z + rolloutYards * frac).toFixed(2)),
      t: parseFloat((hangTime + 1.2 * frac).toFixed(2)),
      speed: parseFloat((lastPoint.speed * (1 - frac * 0.8)).toFixed(1)),
    });
  }

  // 9. Classify shot shape
  let curveType: ShotTelemetry['curveType'] = 'Straight';
  if (Math.abs(lateralDeviation) < 4.0 && Math.abs(sidespin) < 300) {
    curveType = 'Straight';
  } else if (sidespin < -700) {
    curveType = 'Hook';
  } else if (sidespin < -200) {
    curveType = 'Draw';
  } else if (sidespin > 700) {
    curveType = 'Slice';
  } else if (sidespin > 200) {
    curveType = 'Fade';
  } else if (launchDirection > 2.5) {
    curveType = 'Push';
  } else if (launchDirection < -2.5) {
    curveType = 'Pull';
  }

  // 10. Generate Biomechanics Telemetry
  const tempoRatio = params.tempoRatio || 3.0;
  const backswingTimeSec = 0.72;
  const downswingTimeSec = parseFloat((backswingTimeSec / tempoRatio).toFixed(2));

  const biomechanics: BiomechanicsTelemetry = {
    addressSpine: params.biomechanics?.addressSpine ?? 28,
    shoulderTurn: params.biomechanics?.shoulderTurn ?? (club.category === 'wood' ? 95 : 88),
    hipTurnTop: params.biomechanics?.hipTurnTop ?? 44,
    impactHipTurn: params.biomechanics?.impactHipTurn ?? (36 + swingPath * 1.5),
    shaftLean: params.biomechanics?.shaftLean ?? (club.category === 'wood' ? 1.5 : 8.5),
    weightTransferLead: params.biomechanics?.weightTransferLead ?? 82,
    wristHingeTop: params.biomechanics?.wristHingeTop ?? 92,
    tempoRatio,
    backswingTimeSec,
    downswingTimeSec,
  };

  return {
    id: `shot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: Date.now(),
    shotName: `${club.name} ${curveType}`,
    club,
    clubheadSpeed,
    ballSpeed,
    smashFactor: parseFloat(smashFactor.toFixed(2)),
    launchAngle,
    launchDirection,
    spinRate: totalSpin,
    backspin,
    sidespin,
    attackAngle,
    swingPath,
    faceAngle,
    faceToPath: parseFloat(faceToPath.toFixed(1)),
    dynamicLoft: parseFloat(dynamicLoft.toFixed(1)),
    carryDistance,
    totalDistance,
    apexHeight,
    hangTime: parseFloat(hangTime.toFixed(2)),
    lateralDeviation,
    landingAngle,
    curveType,
    trajectoryPoints,
    biomechanics,
  };
}
