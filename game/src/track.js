// The festival circuit: a closed loop built from the control points in
// config.js, sampled into a dense centreline so cars, AI and the minimap
// all share one notion of "where on the track". One job: geometry.

import { CONTROL_POINTS, RACE } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Dense centreline samples: {x, y, angle, dist, curve} — dist is metres
// along the lap from the start line, curve is signed curvature ahead.
function buildSamples() {
  const pts = CONTROL_POINTS;
  const raw = [];
  const perSeg = 64;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    for (let s = 0; s < perSeg; s++) raw.push(catmullRom(p0, p1, p2, p3, s / perSeg));
  }
  // Resample to roughly even spacing so "distance along track" is honest.
  const samples = [];
  let dist = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const seg = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    samples.push({ x: a[0], y: a[1], angle, dist, curve: 0 });
    dist += seg;
  }
  const lapLength = dist;
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 3 + samples.length) % samples.length];
    const next = samples[(i + 3) % samples.length];
    let d = next.angle - prev.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = d;
    samples[i].dist = (samples[i].dist / lapLength) * lapLength;
  }
  return { samples, lapLength };
}

const { samples, lapLength } = buildSamples();

export const TRACK = {
  samples,
  lapLength,
  count: samples.length,
  start: samples[0],
};

// Nearest centreline sample to a world point, searching a window around
// the last known index (cars move a little per frame, so this stays fast).
export function nearestSample(x, y, hint) {
  const n = samples.length;
  let best = hint | 0;
  let bestD = Infinity;
  const window = 48;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % n) + n) % n;
    const s = samples[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the window lost the car (teleport / reset), fall back to a full scan.
  if (bestD > RACE.halfWidth * RACE.halfWidth * 9) {
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const dx = s.x - x;
      const dy = s.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Point on the centreline `ahead` metres past sample `index`, plus a
// lateral offset (positive = left of travel direction).
export function pointAhead(index, ahead, lateral = 0) {
  const n = samples.length;
  const step = lapLength / n;
  const steps = Math.round(ahead / step);
  const s = samples[(((index + steps) % n) + n) % n];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  return { x: s.x + nx * lateral, y: s.y + ny * lateral, angle: s.angle, curve: s.curve };
}

// The 9 lantern flames of a lap, spread along the racing line so the
// fastest line collects them: on straights, at corner entries, at exits.
export function lanternSpots() {
  const fractions = [0.06, 0.16, 0.27, 0.36, 0.47, 0.58, 0.68, 0.79, 0.9];
  return fractions.map((f, i) => {
    const idx = Math.floor(f * samples.length) % samples.length;
    const s = samples[idx];
    // Alternate sides of the racing line so collecting them all means
    // actually driving the line, not just holding the centre.
    const lateral = i % 2 === 0 ? -34 : 34;
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    return { x: s.x + nx * lateral, y: s.y + ny * lateral, taken: false, pulse: i * 0.7 };
  });
}

// Checkpoints: a lap only counts after the car has passed the far side
// of the circuit, so cutting the infield never scores.
export const CHECKPOINTS = [0.25, 0.5, 0.75].map((f) => Math.floor(f * samples.length));
