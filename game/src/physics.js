// Arcade car physics: one job — move a car honestly. Acceleration,
// braking and reverse, steering that bites less the faster you go,
// off-track drag, drift (hard steering at speed slides the tail and
// charges boost), boost, car-to-car nudges, and lap/checkpoint progress.

import { TRACK, nearestSample, CHECKPOINTS } from './track.js';
import { RACE } from './config.js';
import { clamp, angleDiff } from './random.js';

export function makeCar(racer, carSpec, gridIndex) {
  const start = TRACK.start;
  // Grid: two columns behind the start line, staggered like a real grid.
  const back = 70 + Math.floor(gridIndex / 2) * 95;
  const side = gridIndex % 2 === 0 ? -42 : 42;
  const nx = Math.cos(start.angle + Math.PI / 2);
  const ny = Math.sin(start.angle + Math.PI / 2);
  return {
    racer,
    spec: carSpec,
    x: start.x - Math.cos(start.angle) * back + nx * side,
    y: start.y - Math.sin(start.angle) * back + ny * side,
    heading: start.angle,
    velX: 0,
    velY: 0,
    speed: 0,
    sampleIndex: 0,
    offTrack: false,
    drifting: false,
    driftTime: 0,
    boost: 0.35, // start with a little charge, not a full tank
    boosting: false,
    boostTimer: 0,
    lap: 1,
    progress: 0, // metres along the whole race, continuous: negative
    // before the start line, lapLength per lap after it
    rawDist: 0,
    lapsDone: 0,
    checkpoints: 0,
    cpFlags: [false, false, false],
    lapStartMs: 0,
    lastLapMs: 0,
    bestLapMs: Infinity,
    totalMs: 0,
    finished: false,
    finishMs: 0,
    position: gridIndex + 1,
    lanterns: 0,
    spin: 0,
    scrape: 0, // 0..1, how hard the car is scraping a wall/edge right now
  };
  // The grid sits behind the start line: rawDist starts negative so the
  // first crossing of the line begins lap 1 instead of completing it.
  car.rawDist = -back;
  car.progress = car.rawDist;
  // Nearest sample to the grid slot, so the first frame does not jump.
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < TRACK.samples.length; i++) {
    const s = TRACK.samples[i];
    const d = (s.x - car.x) ** 2 + (s.y - car.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  car.sampleIndex = best;
  return car;
}

// input: {throttle 0..1, brake 0..1, steer -1..1, boost bool}
// dt in seconds. Returns events: {drifted, scraped} for sound/particles.
export function stepCar(car, input, dt, nowMs) {
  const events = { drifted: false, scraped: false };
  const spec = car.spec;
  const forwardX = Math.cos(car.heading);
  const forwardY = Math.sin(car.heading);
  const fwdSpeed = car.velX * forwardX + car.velY * forwardY;

  // --- longitudinal ---
  let accel = 0;
  if (input.throttle > 0) accel += spec.accel * input.throttle;
  if (input.brake > 0) {
    accel -= fwdSpeed > 20 ? spec.accel * 1.6 * input.brake : spec.accel * 0.55 * input.brake;
  }
  // Drag grows with speed; boost raises the ceiling for a short burst.
  const top = car.boosting ? spec.topSpeed * 1.38 : spec.topSpeed;
  const drag = 0.22 + (fwdSpeed / top) * 0.55;
  accel -= fwdSpeed * drag * 0.55;

  // --- steering: sharper when slow, lazier when fast; grip tunes it ---
  const steerAuthority = (2.6 / (1 + Math.abs(fwdSpeed) / 260)) * spec.grip;
  const steer = clamp(input.steer, -1, 1);
  car.heading += steer * steerAuthority * dt * clamp(Math.abs(fwdSpeed) / 60, 0, 1) * Math.sign(fwdSpeed || 1);

  // --- drift: hard steering at speed breaks the tail loose ---
  const wantDrift = Math.abs(steer) > 0.72 && Math.abs(fwdSpeed) > 300;
  if (wantDrift && !car.drifting) {
    car.drifting = true;
    car.driftTime = 0;
  } else if (!wantDrift && car.drifting) {
    car.drifting = false;
  }
  if (car.drifting) {
    car.driftTime += dt;
    car.boost = clamp(car.boost + dt * 0.16 * spec.driftGain, 0, 1);
    events.drifted = true;
  }

  // --- boost ---
  if (input.boost && car.boost > 0.05 && !car.boosting) {
    car.boosting = true;
    car.boostTimer = 0;
  }
  if (car.boosting) {
    car.boostTimer += dt;
    car.boost = clamp(car.boost - dt * 0.34, 0, 1);
    accel += 420;
    if (car.boostTimer > 1.6 || car.boost <= 0) car.boosting = false;
  }

  // --- integrate velocity along the heading, with drift slide ---
  const newFwd = clamp(fwdSpeed + accel * dt, -170, top);
  const gripFactor = car.drifting ? 0.86 : 0.96; // drifting keeps old slide
  const latX = -forwardY;
  const latY = forwardX;
  const latSpeed = car.velX * latX + car.velY * latY;
  const keptLat = latSpeed * Math.pow(gripFactor, dt * 60);
  car.velX = forwardX * newFwd + latX * keptLat;
  car.velY = forwardY * newFwd + latY * keptLat;
  car.x += car.velX * dt;
  car.y += car.velY * dt;
  car.speed = Math.hypot(car.velX, car.velY);

  // --- track position, off-track drag, edge scrape ---
  const near = nearestSample(car.x, car.y, car.sampleIndex);
  // Unwrapped step along the centreline, for the lap accounting below.
  // (Computed here, before sampleIndex is overwritten.)
  const n0 = TRACK.samples.length;
  let di0 = near.index - car.sampleIndex;
  if (di0 > n0 / 2) di0 -= n0;
  if (di0 < -n0 / 2) di0 += n0;
  car.sampleStep = di0;
  car.sampleIndex = near.index;
  car.offTrack = near.dist > RACE.halfWidth;
  if (car.offTrack) {
    car.velX *= Math.pow(0.35, dt);
    car.velY *= Math.pow(0.35, dt);
    if (near.dist > RACE.halfWidth + 26) {
      // Soft wall: push back onto the grass, with a scrape, not a stop.
      const s = TRACK.samples[near.index];
      const push = (near.dist - (RACE.halfWidth + 26)) * 0.12;
      car.x += ((s.x - car.x) / near.dist) * push;
      car.y += ((s.y - car.y) / near.dist) * push;
      car.scrape = clamp(car.scrape + dt * 3, 0, 1);
      events.scraped = true;
    }
  } else {
    car.scrape = clamp(car.scrape - dt * 2, 0, 1);
  }

  // --- lap / checkpoint progress, on a continuous distance ---
  // Unwrap the sample index so distance never jumps at the start line.
  const n = TRACK.samples.length;
  car.rawDist += (car.sampleStep || 0) * (TRACK.lapLength / n);
  car.progress = car.rawDist;
  // Checkpoints: a lap only counts after passing the far side, so
  // cutting the infield never scores. A checkpoint is earned only when
  // the car actually crosses its distance during the lap — the grid
  // sits past all three on the previous lap's ruler, so the first frame
  // must not grant them.
  const lapBase = Math.floor(car.rawDist / TRACK.lapLength) * TRACK.lapLength;
  const inLap = car.rawDist - lapBase;
  if (car.prevInLap === undefined) car.prevInLap = inLap;
  CHECKPOINTS.forEach((cp, i) => {
    const thr = (cp / n) * TRACK.lapLength;
    if (!car.cpFlags[i] && car.prevInLap < thr && inLap >= thr) {
      car.cpFlags[i] = true;
      car.checkpoints = i + 1;
    }
  });
  car.prevInLap = inLap;
  // Crossed a lap boundary with all checkpoints: exactly one lap counts.
  // (A cut that skips a boundary never banks two laps at once.)
  const lapsNow = Math.floor(car.rawDist / TRACK.lapLength);
  if (lapsNow > car.lapsDone && car.checkpoints >= 3) {
    const lapMs = nowMs - car.lapStartMs;
    car.lastLapMs = lapMs;
    if (lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    car.lapsDone += 1;
    car.lap = Math.min(car.lapsDone + 1, RACE.laps);
    car.lapStartMs = nowMs;
    car.checkpoints = 0;
    car.cpFlags = [false, false, false];
    if (car.lapsDone >= RACE.laps) {
      car.finished = true;
      car.finishMs = nowMs;
      car.lap = RACE.laps;
    }
  }
  return events;
}

// Simple circle nudge between two cars so the field can rub, not pass
// through each other. Call for every pair, once a frame.
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 56;
  if (d > 0.01 && d < min) {
    const push = (min - d) / 2;
    const ux = dx / d;
    const uy = dy / d;
    a.x -= ux * push;
    a.y -= uy * push;
    b.x += ux * push;
    b.y += uy * push;
    const swap = 0.5;
    const avx = a.velX;
    const avy = a.velY;
    a.velX = a.velX * (1 - swap) + b.velX * swap;
    a.velY = a.velY * (1 - swap) + b.velY * swap;
    b.velX = b.velX * (1 - swap) + avx * swap;
    b.velY = b.velY * (1 - swap) + avy * swap;
  }
}
