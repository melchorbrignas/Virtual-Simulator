import {
  BuoyMark,
  CoastalLandmark,
  TrafficVessel,
  VesselState,
  Waypoint,
} from '../types/maritime';
import { METERS_TO_NM, NM_TO_METERS, normalizeDeg } from '../sim/shipPhysics';
import { getTelegraphStep } from '../sim/vessels';

export function drawRadarCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  own: VesselState,
  traffic: TrafficVessel[],
  landmarks: CoastalLandmark[],
  buoys: BuoyMark[],
  rangeNm: number,
  gain: number,
  seaClutter: number,
  headUp: boolean,
  sweepAngleRad: number,
  eblDeg: number,
  vrmNm: number
) {
  ctx.fillStyle = '#030b08';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const radius = Math.min(w, h) * 0.44;
  const pxPerMeter = (radius / rangeNm) * METERS_TO_NM;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  // Radar phosphor dark backdrop
  ctx.fillStyle = '#04120c';
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  // Subtle sea clutter noise near center
  const clutterCount = Math.floor(seaClutter * 120);
  ctx.fillStyle = `rgba(34, 197, 94, ${0.12 + gain * 0.2})`;
  for (let i = 0; i < clutterCount; i++) {
    const r = Math.pow(Math.random(), 2.2) * radius * 0.48;
    const a = Math.random() * Math.PI * 2;
    ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2);
  }

  const rotOffsetDeg = headUp ? -own.headingDeg : 0;

  const worldToRadar = (wx: number, wz: number) => {
    const dx = wx - own.x;
    const dz = wz - own.z;
    const distM = Math.hypot(dx, dz);
    const bearingDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
    const dispAngleRad = ((bearingDeg + rotOffsetDeg) * Math.PI) / 180;
    const rPx = distM * pxPerMeter;
    return {
      px: cx + Math.sin(dispAngleRad) * rPx,
      py: cy - Math.cos(dispAngleRad) * rPx,
      rPx,
    };
  };

  // Landmarks / Coastline Echoes
  ctx.fillStyle = `rgba(52, 211, 153, ${Math.min(0.95, 0.45 + gain * 0.5)})`;
  for (const lm of landmarks) {
    const pos = worldToRadar(lm.x, lm.z);
    const r = Math.max(3, lm.radiusM * pxPerMeter);
    ctx.beginPath();
    ctx.arc(pos.px, pos.py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Buoy Echoes
  ctx.fillStyle = '#4ade80';
  for (const b of buoys) {
    const pos = worldToRadar(b.x, b.z);
    ctx.beginPath();
    ctx.arc(pos.px, pos.py, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Range Rings
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.34)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, (radius * i) / 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Heading Line
  const hdgRad = (((own.headingDeg + rotOffsetDeg) % 360) * Math.PI) / 180;
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(hdgRad) * radius, cy - Math.cos(hdgRad) * radius);
  ctx.stroke();

  // EBL & VRM
  const eblRad = (((eblDeg + rotOffsetDeg) % 360) * Math.PI) / 180;
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(eblRad) * radius, cy - Math.cos(eblRad) * radius);
  ctx.stroke();

  const vrmPx = Math.min(radius, (vrmNm / rangeNm) * radius);
  ctx.beginPath();
  ctx.arc(cx, cy, vrmPx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Radar Sweep Glow
  const sweepGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius);
  sweepGrad.addColorStop(0, 'rgba(34, 197, 94, 0.05)');
  sweepGrad.addColorStop(1, 'rgba(34, 197, 94, 0.25)');
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.78)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(sweepAngleRad) * radius, cy - Math.cos(sweepAngleRad) * radius);
  ctx.stroke();

  // AI Traffic ARPA Targets + Velocity Vectors
  for (const t of traffic) {
    const pos = worldToRadar(t.x, t.z);
    if (pos.rPx > radius) continue;

    const color =
      t.collisionRisk === 'danger'
        ? '#ef4444'
        : t.collisionRisk === 'caution'
          ? '#f59e0b'
          : '#4ade80';

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.5;

    // Target echo & ARPA circle
    ctx.beginPath();
    ctx.arc(pos.px, pos.py, 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pos.px, pos.py, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 6-minute true/relative vector line
    const tAngleRad = ((t.headingDeg + rotOffsetDeg) * Math.PI) / 180;
    const vecLen = Math.min(36, t.speedKnots * 2.2);
    ctx.beginPath();
    ctx.moveTo(pos.px, pos.py);
    ctx.lineTo(pos.px + Math.sin(tAngleRad) * vecLen, pos.py - Math.cos(tAngleRad) * vecLen);
    ctx.stroke();
  }

  ctx.restore();

  // Compass Rim & Degree Ticks
  ctx.strokeStyle = '#166534';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  for (let deg = 0; deg < 360; deg += 10) {
    const a = ((deg + rotOffsetDeg) * Math.PI) / 180;
    const inner = deg % 30 === 0 ? radius - 7 : radius - 3;
    ctx.strokeStyle = deg % 30 === 0 ? '#4ade80' : '#15803d';
    ctx.lineWidth = deg % 30 === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
    ctx.lineTo(cx + Math.sin(a) * radius, cy - Math.cos(a) * radius);
    ctx.stroke();
  }

  // Telemetry Corners
  ctx.fillStyle = '#86efac';
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillText(`RNG ${rangeNm.toFixed(2)} NM`, 10, 18);
  ctx.fillText(headUp ? 'H-UP' : 'N-UP', 10, 34);
  ctx.fillText(`HDG ${Math.round(own.headingDeg).toString().padStart(3, '0')}°`, w - 88, 18);
  ctx.fillText(`SOG ${own.sogKnots.toFixed(1)} kn`, w - 88, 34);
}

export function drawEcdisCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  own: VesselState,
  traffic: TrafficVessel[],
  landmarks: CoastalLandmark[],
  buoys: BuoyMark[],
  waypoints: Waypoint[],
  activeWpIdx: number,
  scaleNm: number
) {
  // Deep water S-57 electronic chart palette
  ctx.fillStyle = '#0b2239';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.56;
  const pxPerMeter = (Math.min(w, h) * 0.45) / (scaleNm * NM_TO_METERS);

  const toChart = (wx: number, wz: number) => ({
    px: cx + (wx - own.x) * pxPerMeter,
    py: cy + (wz - own.z) * pxPerMeter,
  });

  // Grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  const gridStep = 500 * pxPerMeter;
  if (gridStep > 16) {
    for (let x = cx % gridStep; x < w; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = cy % gridStep; y < h; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  // Landmasses & Safety Contours
  for (const lm of landmarks) {
    const p = toChart(lm.x, lm.z);
    // 15m safety contour halo
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.arc(p.px, p.py, (lm.radiusM + 320) * pxPerMeter, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (lm.type === 'shoal') {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.beginPath();
      ctx.arc(p.px, p.py, Math.max(4, lm.radiusM * pxPerMeter), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#c2b280';
      ctx.beginPath();
      ctx.arc(p.px, p.py, Math.max(5, lm.radiusM * pxPerMeter), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(lm.name, p.px + 6, p.py - 4);
  }

  // Planned Route & Waypoints
  if (waypoints.length > 0) {
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    const startP = toChart(0, 0);
    ctx.moveTo(startP.px, startP.py);
    for (const wp of waypoints) {
      const p = toChart(wp.x, wp.z);
      ctx.lineTo(p.px, p.py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    waypoints.forEach((wp, idx) => {
      const p = toChart(wp.x, wp.z);
      const isActive = idx === activeWpIdx;
      ctx.strokeStyle = isActive ? '#facc15' : '#fb7185';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.px, p.py, isActive ? 7 : 5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = isActive ? '#fef08a' : '#fda4af';
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.fillText(wp.name, p.px + 9, p.py + 3);
    });
  }

  // Buoys
  for (const b of buoys) {
    const p = toChart(b.x, b.z);
    ctx.fillStyle = b.lightColor;
    ctx.beginPath();
    ctx.arc(p.px, p.py, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // AIS Traffic Targets
  for (const t of traffic) {
    const p = toChart(t.x, t.z);
    const rad = (t.headingDeg * Math.PI) / 180;
    ctx.save();
    ctx.translate(p.px, p.py);
    ctx.rotate(rad);
    ctx.strokeStyle =
      t.collisionRisk === 'danger'
        ? '#ef4444'
        : t.collisionRisk === 'caution'
          ? '#f59e0b'
          : '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5, 6);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // Own Ship Symbol + Heading & COG Vectors
  const ownRad = (own.headingDeg * Math.PI) / 180;
  const cogRad = (own.cogDeg * Math.PI) / 180;

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(ownRad) * 44, cy - Math.cos(ownRad) * 44);
  ctx.stroke();

  ctx.strokeStyle = '#facc15';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(cogRad) * 38, cy - Math.cos(cogRad) * 38);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ownRad);
  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(5.5, 8);
  ctx.lineTo(-5.5, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Header Overlay
  ctx.fillStyle = '#071525';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  ctx.fillText(
    `ECDIS  |  HDG ${Math.round(own.headingDeg).toString().padStart(3, '0')}°  COG ${Math.round(own.cogDeg).toString().padStart(3, '0')}°  XTE ${Math.round(own.crossTrackErrorM)}m`,
    10,
    16
  );
}

export function drawConningCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  own: VesselState
) {
  ctx.fillStyle = '#09111d';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const tele = getTelegraphStep(own.telegraphOrder);

  // Heading & ROT Block
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('GYRO HDG', 20, 28);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 40px "IBM Plex Mono", monospace';
  ctx.fillText(`${Math.round(normalizeDeg(own.headingDeg)).toString().padStart(3, '0')}°`, 20, 72);

  // Speed Block
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SOG / STW', 175, 28);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 32px "IBM Plex Mono", monospace';
  ctx.fillText(`${own.sogKnots.toFixed(1)}`, 175, 68);
  ctx.fillStyle = '#64748b';
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  ctx.fillText(`kn (STW ${own.stwKnots.toFixed(1)})`, 175, 92);

  // Engine RPM & Telegraph
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MAIN ENGINE', 345, 28);
  ctx.fillStyle = own.engineRpm < 0 ? '#f59e0b' : '#34d399';
  ctx.font = '600 32px "IBM Plex Mono", monospace';
  ctx.fillText(`${Math.round(own.engineRpm)}`, 345, 68);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(`RPM  ${tele.shortLabel}`, 345, 92);

  // Rudder Angle Indicator Bar
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('RUDDER ANGLE INDICATOR', 20, 140);

  const barX = 20;
  const barY = 156;
  const barW = w - 40;
  const barH = 24;
  ctx.fillStyle = '#111c2d';
  ctx.fillRect(barX, barY, barW, barH);
  ctx.strokeStyle = '#334155';
  ctx.strokeRect(barX, barY, barW, barH);

  const midX = barX + barW / 2;
  const rudRatio = Math.max(-1, Math.min(1, own.rudderAngleDeg / 35));
  const fillW = rudRatio * (barW / 2);
  ctx.fillStyle = own.rudderAngleDeg < -1 ? '#ef4444' : own.rudderAngleDeg > 1 ? '#22c55e' : '#38bdf8';
  if (fillW >= 0) {
    ctx.fillRect(midX, barY + 2, fillW, barH - 4);
  } else {
    ctx.fillRect(midX + fillW, barY + 2, -fillW, barH - 4);
  }
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(midX - 1, barY - 2, 2, barH + 4);

  ctx.font = '600 15px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#e2e8f0';
  const rudSide =
    Math.abs(own.rudderAngleDeg) < 0.5
      ? 'MIDSHIPS'
      : own.rudderAngleDeg < 0
        ? `PORT ${Math.abs(own.rudderAngleDeg).toFixed(1)}°`
        : `STBD ${own.rudderAngleDeg.toFixed(1)}°`;
  ctx.fillText(rudSide, 20, 208);

  ctx.fillText(`ROT ${own.rotDegPerMin >= 0 ? '+' : ''}${own.rotDegPerMin.toFixed(1)}°/min`, 200, 208);
  ctx.fillStyle = own.depthUnderKeelM < 4 ? '#ef4444' : '#38bdf8';
  ctx.fillText(`UKC ${own.depthUnderKeelM.toFixed(1)}m`, 390, 208);

  // Bottom Status Strip
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(20, 228, w - 40, 34);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(
    `COG ${Math.round(own.cogDeg).toString().padStart(3, '0')}°   BOW THRUSTER ${own.bowThrusterPct}%   AP ${own.autopilotEnabled ? 'ON' : 'OFF'}`,
    32,
    250
  );
}
