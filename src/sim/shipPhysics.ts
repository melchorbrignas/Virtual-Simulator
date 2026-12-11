import {
  BuoyMark,
  CoastalLandmark,
  CollisionAlarmState,
  EnvironmentConfig,
  FailureState,
  TrafficVessel,
  VesselProfile,
  VesselState,
  Waypoint,
} from '../types/maritime';
import { getTelegraphStep } from './vessels';

export const KNOTS_TO_MPS = 0.514444;
export const MPS_TO_KNOTS = 1 / KNOTS_TO_MPS;
export const NM_TO_METERS = 1852;
export const METERS_TO_NM = 1 / NM_TO_METERS;

// Origin reference: Manila / Singapore Strait training sector (1.265° N, 103.822° E)
export const ORIGIN_LAT = 1.265;
export const ORIGIN_LON = 103.822;
const METERS_PER_DEG_LAT = 110574;
const METERS_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

export function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

export function signedAngleDiffDeg(target: number, current: number): number {
  let diff = ((target - current + 540) % 360) - 180;
  return diff;
}

export function worldToLatLon(x: number, z: number): { lat: number; lon: number } {
  // North is -Z, East is +X
  return {
    lat: ORIGIN_LAT + -z / METERS_PER_DEG_LAT,
    lon: ORIGIN_LON + x / METERS_PER_DEG_LON,
  };
}

export function formatLatLon(lat: number, lon: number): { latStr: string; lonStr: string } {
  const latHem = lat >= 0 ? 'N' : 'S';
  const lonHem = lon >= 0 ? 'E' : 'W';
  const absLat = Math.abs(lat);
  const absLon = Math.abs(lon);
  const latDeg = Math.floor(absLat);
  const latMin = ((absLat - latDeg) * 60).toFixed(3).padStart(6, '0');
  const lonDeg = Math.floor(absLon);
  const lonMin = ((absLon - lonDeg) * 60).toFixed(3).padStart(6, '0');
  return {
    latStr: `${String(latDeg).padStart(2, '0')}° ${latMin}' ${latHem}`,
    lonStr: `${String(lonDeg).padStart(3, '0')}° ${lonMin}' ${lonHem}`,
  };
}

export function computeWaterDepth(
  x: number,
  z: number,
  envId: EnvironmentConfig['environmentId'],
  landmarks: CoastalLandmark[]
): number {
  let baseDepth = 85;
  if (envId === 'coastal') baseDepth = 34;
  else if (envId === 'harbor_approach') baseDepth = 22;
  else if (envId === 'port_entrance') baseDepth = 16.5;
  else if (envId === 'narrow_channel') baseDepth = 15.2;
  else if (envId === 'anchorage') baseDepth = 26;
  else if (envId === 'restricted_visibility') baseDepth = 42;

  // Shoal & coastal shelf proximity reduces water depth
  for (const lm of landmarks) {
    const dist = Math.hypot(x - lm.x, z - lm.z);
    const shelfRadius = lm.radiusM + 420;
    if (dist < shelfRadius) {
      const factor = Math.max(0, (dist - lm.radiusM) / 420);
      const localDepth = lm.type === 'shoal' ? 7 + factor * 12 : 4 + factor * baseDepth;
      baseDepth = Math.min(baseDepth, localDepth);
    }
  }
  return Math.max(4, baseDepth);
}

export function stepShipPhysics(
  state: VesselState,
  profile: VesselProfile,
  env: EnvironmentConfig,
  failures: FailureState,
  waypoints: Waypoint[],
  activeWpIdx: number,
  landmarks: CoastalLandmark[],
  dt: number
): VesselState {
  const clampedDt = Math.min(dt, 0.1);
  const next = { ...state };
  next.simTimeSec += clampedDt;

  // 1. Engine Telegraph & RPM spooling (with inertia & failure mode)
  const step = getTelegraphStep(next.telegraphOrder);
  next.targetRpm = failures.engineFailure ? 0 : step.targetRpmRatio * profile.maxRpm;
  const rpmRate = failures.engineFailure ? 14 : 10.5;
  const rpmDiff = next.targetRpm - next.engineRpm;
  if (Math.abs(rpmDiff) < rpmRate * clampedDt) {
    next.engineRpm = next.targetRpm;
  } else {
    next.engineRpm += Math.sign(rpmDiff) * rpmRate * clampedDt;
  }

  // 2. Autopilot or Manual Helm -> Commanded Rudder
  if (next.autopilotEnabled && !failures.steeringFailure) {
    const hdgErr = signedAngleDiffDeg(next.autopilotHeadingDeg, next.headingDeg);
    const desiredRudder = Math.max(
      -20,
      Math.min(20, hdgErr * 0.9 - (next.rotDegPerMin / 60) * 3.5)
    );
    next.commandedRudderDeg = desiredRudder;
    next.wheelAngleDeg = (desiredRudder / profile.maxRudderDeg) * 360;
  } else {
    next.commandedRudderDeg = (next.wheelAngleDeg / 360) * profile.maxRudderDeg;
  }

  // 3. Hydraulic Rudder Servo (or Steering Gear Jam)
  const targetRudder = failures.steeringFailure
    ? failures.jammedRudderDeg
    : next.commandedRudderDeg;
  const rudderDiff = targetRudder - next.rudderAngleDeg;
  const maxStep = profile.rudderRateDegPerSec * clampedDt;
  if (Math.abs(rudderDiff) <= maxStep) {
    next.rudderAngleDeg = targetRudder;
  } else {
    next.rudderAngleDeg += Math.sign(rudderDiff) * maxStep;
  }

  // 4. Water depth & shallow water effect (squat + speed reduction)
  next.waterDepthM = computeWaterDepth(next.x, next.z, env.environmentId, landmarks);
  next.depthUnderKeelM = Math.max(0.2, next.waterDepthM - profile.draftMeters);
  const ukcRatio = next.depthUnderKeelM / profile.draftMeters;
  const shallowFactor = ukcRatio < 0.8 ? 0.78 + 0.22 * (ukcRatio / 0.8) : 1.0;

  // 5. Longitudinal Surge Hydrodynamics (STW)
  // Equilibrium STW proportional to RPM ratio, with astern efficiency at ~65%
  const rpmRatio = next.engineRpm / profile.maxRpm;
  const asternEfficiency = rpmRatio < 0 ? 0.65 : 1.0;
  const targetStwKnots =
    rpmRatio * profile.maxSpeedKnots * asternEfficiency * shallowFactor;

  // Wave added resistance & headwind drag
  const headRad = (next.headingDeg * Math.PI) / 180;
  const windRelRad = ((env.windDirectionDeg - next.headingDeg) * Math.PI) / 180;
  const windAlongKnots = -Math.cos(windRelRad) * env.windSpeedKnots * 0.025;
  const waveResistance = env.waveHeightM * 0.14;

  // Rudder drag slightly slows vessel during hard turns
  const rudderDrag = (Math.abs(next.rudderAngleDeg) / profile.maxRudderDeg) * 0.16;
  const effectiveTargetStw =
    targetStwKnots * (1 - rudderDrag) + windAlongKnots - Math.sign(next.stwKnots) * waveResistance * 0.25;

  // Asymmetric inertia: ships accelerate faster under power than they coast to a stop
  const isCoastOrReverse = Math.abs(effectiveTargetStw) < Math.abs(next.stwKnots);
  const tau = isCoastOrReverse ? profile.surgeInertia * 1.45 : profile.surgeInertia;
  const surgeAlpha = 1 - Math.exp(-clampedDt / tau);
  next.stwKnots += (effectiveTargetStw - next.stwKnots) * surgeAlpha;

  // 6. Yaw Dynamics (Rate of Turn)
  // Turning moment comes from water flow over rudder (STW + prop wash) + bow thruster
  const stwMps = next.stwKnots * KNOTS_TO_MPS;
  const propWashMps = Math.max(0, rpmRatio) * 3.4;
  const effectiveFlow = Math.abs(stwMps) + propWashMps * 0.45;
  const flowFactor = Math.min(1.25, effectiveFlow / (profile.maxSpeedKnots * KNOTS_TO_MPS * 0.65));

  const rudderNorm = next.rudderAngleDeg / profile.maxRudderDeg;
  // Reversing flips rudder moment sign unless driven by propwash
  const flowDir = stwMps >= -0.3 ? 1 : -0.7;
  const rudderTurnDegPerSec =
    rudderNorm * flowFactor * flowDir * 1.38 * profile.yawAuthority * (ukcRatio < 0.5 ? 0.8 : 1.0);

  // Bow thruster creates yaw moment strongest at low speeds
  const bowEffectiveness = Math.max(0.15, 1 - Math.abs(next.stwKnots) / 7.5);
  const bowTurnDegPerSec = (next.bowThrusterPct / 100) * 0.95 * bowEffectiveness;

  // Wind weathervane effect on superstructure
  const windCrossFactor = Math.sin(windRelRad) * (env.windSpeedKnots / 35) * 0.12;

  const targetRotDegPerSec = rudderTurnDegPerSec + bowTurnDegPerSec + windCrossFactor;
  const currentRotDegPerSec = next.rotDegPerMin / 60;
  const yawAlpha = 1 - Math.exp(-clampedDt / (3.2 / profile.yawDamping));
  const nextRotDegPerSec =
    currentRotDegPerSec + (targetRotDegPerSec - currentRotDegPerSec) * yawAlpha;

  next.rotDegPerMin = nextRotDegPerSec * 60;
  next.headingDeg = normalizeDeg(next.headingDeg + nextRotDegPerSec * clampedDt);

  // 7. Lateral Sway (Drift during turn + Wind leeway + Bow thruster)
  const turnCentrifugalSway = -nextRotDegPerSec * 0.08 * Math.abs(stwMps);
  const windLeewayMps = Math.sin(windRelRad) * (env.windSpeedKnots * KNOTS_TO_MPS) * 0.045;
  const bowLateralMps =
    (next.bowThrusterPct / 100) * profile.bowThrusterMaxKn * KNOTS_TO_MPS * 0.45;
  const targetSway = turnCentrifugalSway + windLeewayMps + bowLateralMps;
  next.swayMps += (targetSway - next.swayMps) * (1 - Math.exp(-clampedDt / 2.8));

  // 8. Ocean Current Vector + World Velocity Integration
  // Heading 0° = North = -Z, Heading 90° = East = +X
  const fwdX = Math.sin(headRad);
  const fwdZ = -Math.cos(headRad);
  const rightX = Math.cos(headRad);
  const rightZ = Math.sin(headRad);

  const curRad = (env.currentDirectionDeg * Math.PI) / 180;
  const curMps = env.currentSpeedKnots * KNOTS_TO_MPS;
  const curVx = Math.sin(curRad) * curMps;
  const curVz = -Math.cos(curRad) * curMps;

  const vx = fwdX * stwMps + rightX * next.swayMps + curVx;
  const vz = fwdZ * stwMps + rightZ * next.swayMps + curVz;

  next.x += vx * clampedDt;
  next.z += vz * clampedDt;

  const sogMps = Math.hypot(vx, vz);
  next.sogKnots = sogMps * MPS_TO_KNOTS;
  if (sogMps > 0.08) {
    next.cogDeg = normalizeDeg((Math.atan2(vx, -vz) * 180) / Math.PI);
  } else {
    next.cogDeg = next.headingDeg;
  }

  // 9. Wave-Induced Roll, Pitch, Heave + Turn Heel
  const t = next.simTimeSec;
  const waveAmp = env.waveHeightM;
  const rollWave =
    Math.sin(t * 0.85) * 0.012 * waveAmp + Math.sin(t * 1.43 + 1.1) * 0.006 * waveAmp;
  const turnHeel = -(nextRotDegPerSec * Math.PI) / 180 * 0.45;
  next.rollRad = rollWave + turnHeel;
  next.pitchRad = Math.sin(t * 1.12 + 0.4) * 0.007 * waveAmp;
  next.heaveM = Math.sin(t * 0.95) * 0.12 * waveAmp;

  // 10. Coordinates & Route Metrics (Distance to Dest + XTE)
  const ll = worldToLatLon(next.x, next.z);
  next.latitude = ll.lat;
  next.longitude = ll.lon;

  if (waypoints.length > 0) {
    const finalWp = waypoints[waypoints.length - 1];
    next.distanceToDestNm = Math.hypot(finalWp.x - next.x, finalWp.z - next.z) * METERS_TO_NM;

    const targetWp = waypoints[Math.min(activeWpIdx, waypoints.length - 1)];
    const prevWp =
      activeWpIdx > 0
        ? waypoints[activeWpIdx - 1]
        : { x: 0, z: 0 };
    const segDx = targetWp.x - prevWp.x;
    const segDz = targetWp.z - prevWp.z;
    const segLen = Math.hypot(segDx, segDz);
    if (segLen > 1) {
      const cross = (next.x - prevWp.x) * segDz - (next.z - prevWp.z) * segDx;
      next.crossTrackErrorM = cross / segLen;
    } else {
      next.crossTrackErrorM = 0;
    }
  } else {
    next.distanceToDestNm = 0;
    next.crossTrackErrorM = 0;
  }

  return next;
}

export function stepTrafficVessels(
  traffic: TrafficVessel[],
  own: VesselState,
  dt: number
): TrafficVessel[] {
  const clampedDt = Math.min(dt, 0.1);
  const ownRad = (own.headingDeg * Math.PI) / 180;
  const ownVx = Math.sin(ownRad) * (own.sogKnots * KNOTS_TO_MPS);
  const ownVz = -Math.cos(ownRad) * (own.sogKnots * KNOTS_TO_MPS);

  return traffic.map((v) => {
    const rad = (v.headingDeg * Math.PI) / 180;
    const speedMps = v.speedKnots * KNOTS_TO_MPS;
    const vx = Math.sin(rad) * speedMps;
    const vz = -Math.cos(rad) * speedMps;

    const nx = v.x + vx * clampedDt;
    const nz = v.z + vz * clampedDt;

    // Relative vector from own ship to target
    const rx = nx - own.x;
    const rz = nz - own.z;
    const distM = Math.hypot(rx, rz);
    const rangeNm = distM * METERS_TO_NM;
    const bearingDeg = normalizeDeg((Math.atan2(rx, -rz) * 180) / Math.PI);

    // Relative velocity for CPA & TCPA
    const rvx = vx - ownVx;
    const rvz = vz - ownVz;
    const rvSq = rvx * rvx + rvz * rvz;

    let tcpaSec = 0;
    let cpaM = distM;
    if (rvSq > 0.01) {
      tcpaSec = -(rx * rvx + rz * rvz) / rvSq;
      if (tcpaSec > 0) {
        cpaM = Math.hypot(rx + rvx * tcpaSec, rz + rvz * tcpaSec);
      } else {
        tcpaSec = 0;
      }
    }

    const cpaNm = cpaM * METERS_TO_NM;
    const tcpaMin = tcpaSec / 60;

    let collisionRisk: TrafficVessel['collisionRisk'] = 'safe';
    if (rangeNm < 0.35 || (cpaNm < 0.35 && tcpaMin > 0 && tcpaMin < 15)) {
      collisionRisk = 'danger';
    } else if (rangeNm < 0.8 || (cpaNm < 0.7 && tcpaMin > 0 && tcpaMin < 20)) {
      collisionRisk = 'caution';
    }

    return {
      ...v,
      x: nx,
      z: nz,
      rangeNm,
      bearingDeg,
      cpaNm,
      tcpaMin,
      collisionRisk,
    };
  });
}

export function detectCollisionHazard(
  own: VesselState,
  profile: VesselProfile,
  traffic: TrafficVessel[],
  landmarks: CoastalLandmark[],
  buoys: BuoyMark[]
): CollisionAlarmState | null {
  let bestHazard: CollisionAlarmState | null = null;
  const ownHalfLen = profile.lengthMeters * 0.45;
  const cogRad = (own.cogDeg * Math.PI) / 180;
  const ownDirX = Math.sin(cogRad);
  const ownDirZ = -Math.cos(cogRad);

  const consider = (candidate: CollisionAlarmState) => {
    if (!bestHazard) {
      bestHazard = candidate;
      return;
    }
    if (candidate.severity === 'imminent' && bestHazard.severity !== 'imminent') {
      bestHazard = candidate;
    } else if (
      candidate.severity === bestHazard.severity &&
      candidate.distanceMeters < bestHazard.distanceMeters
    ) {
      bestHazard = candidate;
    }
  };

  // 1. Check Traffic Vessels
  for (const t of traffic) {
    const distM = t.rangeNm * NM_TO_METERS;
    const clearanceM = Math.max(0, distM - ownHalfLen - t.lengthM * 0.45);
    const isImminent =
      clearanceM < 220 ||
      (t.cpaNm < 0.22 && t.tcpaMin > 0 && t.tcpaMin < 4.5 && Math.abs(own.sogKnots) > 1.0);

    if (isImminent) {
      consider({
        key: `vessel:${t.id}:imminent`,
        severity: 'imminent',
        sourceType: 'vessel',
        targetName: t.name,
        distanceMeters: clearanceM,
        bearingDeg: t.bearingDeg,
        cpaNm: t.cpaNm,
        tcpaMin: t.tcpaMin,
        message: `Imminent collision risk with ${t.name} (${Math.round(clearanceM)} m clear, CPA ${t.cpaNm.toFixed(2)} NM, TCPA ${t.tcpaMin.toFixed(1)} min).`,
      });
    } else if (t.collisionRisk === 'danger') {
      consider({
        key: `vessel:${t.id}:warning`,
        severity: 'warning',
        sourceType: 'vessel',
        targetName: t.name,
        distanceMeters: clearanceM,
        bearingDeg: t.bearingDeg,
        cpaNm: t.cpaNm,
        tcpaMin: t.tcpaMin,
        message: `Close-quarters CPA alert with ${t.name} (BRG ${Math.round(t.bearingDeg).toString().padStart(3, '0')}°, CPA ${t.cpaNm.toFixed(2)} NM).`,
      });
    }
  }

  // 2. Check Coastal Landmarks, Breakwaters, Islands & Shoals
  for (const lm of landmarks) {
    const dx = lm.x - own.x;
    const dz = lm.z - own.z;
    const centerDist = Math.hypot(dx, dz);
    const clearanceM = Math.max(0, centerDist - lm.radiusM - ownHalfLen);
    const bearingDeg = normalizeDeg((Math.atan2(dx, -dz) * 180) / Math.PI);
    const closingDot = centerDist > 1 ? (dx * ownDirX + dz * ownDirZ) / centerDist : 1;
    const isClosing = own.sogKnots > 0.6 && closingDot > 0.25;

    if (clearanceM < 160 || (clearanceM < 320 && isClosing && own.sogKnots > 6)) {
      consider({
        key: `landmark:${lm.id}:imminent`,
        severity: 'imminent',
        sourceType: lm.type === 'shoal' ? 'shoal' : 'landmark',
        targetName: lm.name,
        distanceMeters: clearanceM,
        bearingDeg,
        message: `Imminent ${lm.type === 'shoal' ? 'grounding' : 'allision'} hazard: ${lm.name} at ${Math.round(clearanceM)} m (BRG ${Math.round(bearingDeg).toString().padStart(3, '0')}°).`,
      });
    } else if (clearanceM < 380 && isClosing) {
      consider({
        key: `landmark:${lm.id}:warning`,
        severity: 'warning',
        sourceType: lm.type === 'shoal' ? 'shoal' : 'landmark',
        targetName: lm.name,
        distanceMeters: clearanceM,
        bearingDeg,
        message: `Approaching ${lm.name} (${Math.round(clearanceM)} m clear). Alter course or reduce speed.`,
      });
    }
  }

  // 3. Check Shallow Water / Under-Keel Clearance Grounding
  if (own.depthUnderKeelM < 1.8) {
    consider({
      key: `ukc:imminent`,
      severity: 'imminent',
      sourceType: 'shoal',
      targetName: 'Shallow Seabed',
      distanceMeters: own.depthUnderKeelM,
      bearingDeg: own.headingDeg,
      message: `Critical Under-Keel Clearance (${own.depthUnderKeelM.toFixed(1)} m) — grounding imminent.`,
    });
  }

  // 4. Check Buoy Collision Proximity
  for (const b of buoys) {
    const dx = b.x - own.x;
    const dz = b.z - own.z;
    const dist = Math.hypot(dx, dz);
    const clearanceM = Math.max(0, dist - ownHalfLen * 0.7);
    if (clearanceM < 75) {
      const bearingDeg = normalizeDeg((Math.atan2(dx, -dz) * 180) / Math.PI);
      consider({
        key: `buoy:${b.id}:warning`,
        severity: 'warning',
        sourceType: 'buoy',
        targetName: b.name,
        distanceMeters: clearanceM,
        bearingDeg,
        message: `Close proximity to seamark ${b.name} (${Math.round(clearanceM)} m).`,
      });
    }
  }

  return bestHazard;
}

