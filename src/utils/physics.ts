import { ClubSpec, ShotTelemetry, TrajectoryPoint, BiomechanicsTelemetry } from '../types/golf';

export interface FlightInputParams {
  club: ClubSpec;
  clubheadSpeed: number; // mph
  attackAngle: number; // deg
  swingPath: number; // deg (- out-to-in, + in-to-out)
  faceAngle: number; // deg (- closed, + open)
  windSpeedMph?: number; // mph
  /**
   * Compass direction the wind blows FROM, degrees clockwise from straight
   * headwind for a shot aimed downrange (+z): 0 = headwind, 90 = wind from
   * the right (pushes the ball left), 180 = tailwind, 270 = from the left.
   */
  windDirectionDeg?: number;
  tempF?: number; // air temperature °F (sea-level density model); 59°F = reference
  shotName?: string;
  tempoRatio?: number; // backswing:downswing (e.g. 3.0)
  biomechanics?: Partial<BiomechanicsTelemetry>;
}

/**
 * Aerodynamic 3D Ball Flight Simulation Engine
 *
 * Calibration (sea level, 59°F, no wind, square face/path, each club at its
 * reference speed/attack angle) targets launch-monitor reference ranges —
 * carry, launch, spin, apex and hang time per club are pinned by golden
 * tests in `__tests__/physics.test.ts` ("launch-monitor reference" suite).
 * The model is an empirically calibrated approximation, not a TrackMan
 * replacement: drag includes a spin-dependent term, lift uses a bounded
 * power law in the spin ratio, and launch/spin are anchored to each club's
 * reference delivery so default inputs reproduce reference numbers exactly.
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

  // 3. Dynamic Loft & Launch Angle (degrees) — calibrated empirical model.
  // Reference launch (at the club's default attack angle) is a category
  // linear function of loft fitted to launch-monitor reference averages:
  //   wood: 6.9 + 0.36·loft, iron/hybrid: 6.55 + 0.35·loft, wedge: 4.0 + 0.40·loft
  // Launch responds to attack-angle changes at 0.55° per degree.
  const aoaDelta = attackAngle - club.defaultAttackAngle;
  const launchBase =
    club.category === 'wood'
      ? 6.9 + 0.36 * club.defaultLoft
      : club.category === 'wedge'
        ? 4.0 + 0.4 * club.defaultLoft
        : 6.55 + 0.35 * club.defaultLoft;
  const launchAngle = Math.max(
    4.0,
    Math.min(48.0, parseFloat((launchBase + 0.55 * aoaDelta).toFixed(1))),
  );

  // Dynamic loft: shaft lean reduces it for irons/wedges (forward lean at
  // impact); a driver hit upward adds loft. Tracks attack angle at 0.65.
  const leanOffset =
    club.category === 'wood' ? (club.defaultLoft <= 11 ? -2.0 : 0) : club.category === 'wedge' ? 7.0 : 4.0;
  const dynamicLoft = Math.max(5.0, club.defaultLoft + 0.65 * aoaDelta - leanOffset);

  // 4. Launch Direction (Azimuth degrees): 85% face angle + 15% swing path (D-Plane rule)
  const launchDirection = parseFloat((0.85 * faceAngle + 0.15 * swingPath).toFixed(1));

  // 5. Spin Rates (Backspin & Sidespin in RPM)
  // Backspin is anchored to the club's reference spin: it scales with ball
  // speed relative to the reference delivery and with spin loft
  // (dynamic loft − attack angle) relative to the reference spin loft.
  const spinLoft = Math.max(5.0, dynamicLoft - attackAngle);
  const refSpinLoft = Math.max(5.0, club.defaultLoft - leanOffset - club.defaultAttackAngle);
  const refBallSpeed = club.defaultSpeed * club.defaultSmashFactor;
  // Exponent 1.0: for low-loft clubs (driver) attack angle alone swings
  // spin loft by ±30%, which must produce the large real-world spin change
  // between a downward "stinger" strike and an upward optimized strike.
  let backspin =
    club.defaultSpin * (ballSpeed / refBallSpeed) * Math.pow(spinLoft / refSpinLoft, 1.0);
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
  // Air density in SLUGS/ft³ (mass density) at sea level. Reference 59°F:
  // 0.0765 lbm/ft³ divided by gravity → 0.002378 slugs/ft³. Using the weight
  // density directly (0.0765) would inflate forces 32×, causing the ball to
  // decelerate almost instantly (~15yd carry). Temperature scales density
  // inversely with absolute temperature (sea-level pressure assumed).
  const tempF = params.tempF ?? 59;
  const airDensity = (0.0765 / g) * (518.67 / (tempF + 459.67)); // slugs/ft³

  // Wind velocity vector (ft/s) in (lateral x, vertical y, downrange z).
  // windDirectionDeg is the compass FROM direction relative to a downrange
  // heading: 0° = headwind, 90° = from the right, 180° = tailwind.
  const windSpeedFtS = (params.windSpeedMph ?? 0) * FT_PER_SEC_PER_MPH;
  const windFromRad = ((params.windDirectionDeg ?? 0) * Math.PI) / 180;
  const windX = -windSpeedFtS * Math.sin(windFromRad); // blowing toward -x when from the right
  const windZ = -windSpeedFtS * Math.cos(windFromRad); // blowing toward -z (headwind) at 0°

  while (!hitGround && t < 12.0) {
    t += dt;

    // Air-relative velocity drives all aerodynamic forces. With no wind this
    // is identical to the ball velocity (the calibrated reference case).
    const rvx = vx - windX;
    const rvy = vy;
    const rvz = vz - windZ;
    const currentV_ft_s = Math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz);
    if (currentV_ft_s < 1e-6) break;
    const speedMph = Math.sqrt(vx * vx + vy * vy + vz * vz) / FT_PER_SEC_PER_MPH;

    // Spin ratio S = ωr/v (dimensionless), used for both lift and spin-drag.
    const spinFactor = (currentBackspin * 2 * Math.PI * ballRadius_ft) / (60 * currentV_ft_s);

    // Drag coefficient Cd (dimpled ball transition regime), calibrated:
    // base curve ×1.15 plus a spin-dependent increment (spinning balls drag
    // more — this is what brings high-spin irons/wedges onto reference
    // carry distances without shortening the low-spin driver).
    const reynolds = (currentV_ft_s * 2 * ballRadius_ft) / 0.000157;
    let cd = (0.22 + 0.12 / (1 + Math.exp((reynolds - 80000) / 25000))) * 1.15 + 0.15 * spinFactor;
    cd = Math.min(0.55, Math.max(0.23, cd));

    const dragForce = 0.5 * airDensity * ballArea_sqft * cd * currentV_ft_s * currentV_ft_s;
    const dragDecel = (dragForce * g) / (ballMass_lbs * currentV_ft_s);

    // Lift coefficient Cl from backspin (Magnus effect), calibrated boost.
    const cl = Math.min(0.40, Math.max(0.05, 0.46 * Math.pow(spinFactor, 0.4)));
    const liftForce = 0.5 * airDensity * ballArea_sqft * cl * currentV_ft_s * currentV_ft_s;
    const liftAccel = (liftForce * g) / ballMass_lbs;

    // Lateral Magnus Force from sidespin (Draw / Fade curvature)
    const sideSpinFactor = (currentSidespin * 2 * Math.PI * ballRadius_ft) / (60 * currentV_ft_s);
    const cs = 0.09 * Math.max(-0.45, Math.min(0.45, Math.sign(sideSpinFactor) * Math.pow(Math.abs(sideSpinFactor), 0.45)));
    const sideForce = 0.5 * airDensity * ballArea_sqft * cs * currentV_ft_s * currentV_ft_s;
    const sideAccel = (sideForce * g) / ballMass_lbs;

    // Accelerations (drag acts along the air-relative velocity)
    const ax = -dragDecel * rvx + sideAccel * (rvz / currentV_ft_s);
    const ay = -g - dragDecel * rvy + liftAccel * (rvz / currentV_ft_s);
    const az = -dragDecel * rvz;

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
