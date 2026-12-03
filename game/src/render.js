// Canvas drawing: one job — make the night festival circuit readable at
// a glance. Asphalt you can follow, lanterns that glow, six cars told
// apart by silhouette, drift smoke and boost flame you can see without
// sound. No images, no fonts from the network: everything is drawn.

import { TRACK } from './track.js';
import { RACE } from './config.js';
import { mulberry32 } from './random.js';

const rand = mulberry32(20261203);
const STARS = Array.from({ length: 260 }, () => ({
  x: rand() * RACE.worldWidth,
  y: rand() * RACE.worldHeight,
  r: 0.6 + rand() * 1.8,
  tw: rand() * Math.PI * 2,
}));
// Floating paper lanterns drifting over the infield and the hills.
const SKY_LANTERNS = Array.from({ length: 42 }, () => ({
  x: 200 + rand() * (RACE.worldWidth - 400),
  y: 150 + rand() * (RACE.worldHeight - 300),
  r: 14 + rand() * 22,
  hue: rand() < 0.7 ? 38 : 350,
  phase: rand() * Math.PI * 2,
  speed: 6 + rand() * 10,
}));

// The track as one path, built once: stroke it wide for asphalt, again
// thin for the edge lines, so the loop reads as one ribbon.
function trackPath() {
  const p = new Path2D();
  const s = TRACK.samples;
  p.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) p.lineTo(s[i].x, s[i].y);
  p.closePath();
  return p;
}
const ASPHALT = trackPath();

// Lantern posts stand just outside the edge, every ~420 m of track.
const POSTS = [];
for (let d = 0; d < TRACK.lapLength; d += 420) {
  const idx = Math.floor((d / TRACK.lapLength) * TRACK.samples.length);
  const s = TRACK.samples[idx];
  const side = idx % 2 === 0 ? 1 : -1;
  const nx = Math.cos(s.angle + Math.PI / 2) * side;
  const ny = Math.sin(s.angle + Math.PI / 2) * side;
  POSTS.push({ x: s.x + nx * (RACE.halfWidth + 42), y: s.y + ny * (RACE.halfWidth + 42), side });
}

export function drawWorld(ctx, view, cars, flames, particles, timeSec) {
  const { camX, camY, scale, shake } = view;
  ctx.save();
  ctx.translate(640 + shake.x, 360 + shake.y);
  ctx.scale(scale, scale);
  ctx.translate(-camX, -camY);

  drawGround(ctx, timeSec);
  drawTrack(ctx, timeSec);
  drawFlames(ctx, flames, timeSec);
  drawPosts(ctx, timeSec);
  for (const car of cars) drawCar(ctx, car, timeSec);
  drawParticles(ctx, particles);
  ctx.restore();
}

function drawGround(ctx, t) {
  // Night grass: deep teal, with darker patches and a soft vignette.
  ctx.fillStyle = '#0d1f1a';
  ctx.fillRect(-400, -400, RACE.worldWidth + 800, RACE.worldHeight + 800);
  ctx.fillStyle = 'rgba(255,255,255,0.015)';
  const g = mulberry32(7);
  for (let i = 0; i < 50; i++) {
    ctx.beginPath();
    ctx.arc(g() * RACE.worldWidth, g() * RACE.worldHeight, 60 + g() * 180, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stars.
  for (const s of STARS) {
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.4 + s.tw);
    ctx.fillStyle = '#ffeec2';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Distant hills ringing the circuit.
  ctx.fillStyle = '#0a1a26';
  ctx.beginPath();
  ctx.moveTo(-400, -400);
  for (let x = -400; x <= RACE.worldWidth + 400; x += 200) {
    ctx.lineTo(x, 120 + Math.sin(x * 0.004) * 90);
  }
  ctx.lineTo(RACE.worldWidth + 400, -400);
  ctx.closePath();
  ctx.fill();
  // Floating paper lanterns.
  for (const l of SKY_LANTERNS) {
    const y = l.y + Math.sin(t * 0.4 + l.phase) * 14;
    const x = l.x + Math.sin(t * 0.2 + l.phase) * 10;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, l.r * 2.4);
    glow.addColorStop(0, `hsla(${l.hue}, 90%, 65%, 0.5)`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, l.r * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `hsl(${l.hue}, 90%, 62%)`;
    ctx.beginPath();
    ctx.ellipse(x, y, l.r * 0.62, l.r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - l.r * 0.62, y - 3, l.r * 1.24, 6);
  }
}

function drawTrack(ctx, t) {
  // Asphalt ribbon.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2b3049';
  ctx.lineWidth = RACE.trackWidth;
  ctx.stroke(ASPHALT);
  ctx.strokeStyle = '#333a58';
  ctx.lineWidth = RACE.trackWidth - 26;
  ctx.stroke(ASPHALT);
  // Centre dashes, faint, so the eye follows the line.
  ctx.strokeStyle = 'rgba(255, 246, 224, 0.16)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.stroke(ASPHALT);
  ctx.setLineDash([]);
  // Edge lines.
  ctx.strokeStyle = 'rgba(255, 246, 224, 0.75)';
  ctx.lineWidth = 5;
  ctx.stroke(ASPHALT);
  // Red-white kerbs where the track bends hard.
  const s = TRACK.samples;
  for (let i = 0; i < s.length; i += 2) {
    if (Math.abs(s[i].curve) > 0.045) {
      ctx.strokeStyle = i % 4 < 2 ? '#e14b4b' : '#f2ede0';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(s[i].x, s[i].y);
      const j = (i + 2) % s.length;
      ctx.lineTo(s[j].x, s[j].y);
      ctx.stroke();
    }
  }
  drawStartLine(ctx);
}

function drawStartLine(ctx) {
  const s = TRACK.samples[0];
  const fx = Math.cos(s.angle);
  const fy = Math.sin(s.angle);
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  const cell = 22;
  const rows = 2;
  const cols = Math.floor(RACE.trackWidth / cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = s.x + fx * (r * cell - cell) + nx * (c * cell - RACE.trackWidth / 2);
      const py = s.y + fy * (r * cell - cell) + ny * (c * cell - RACE.trackWidth / 2);
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f2ede0' : '#14161f';
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(s.angle);
      ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
      ctx.restore();
    }
  }
}

function drawFlames(ctx, flames, t) {
  for (const f of flames) {
    if (f.taken) continue;
    const pulse = 1 + 0.18 * Math.sin(t * 3 + f.pulse);
    const glow = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, 46 * pulse);
    glow.addColorStop(0, 'rgba(255, 176, 46, 0.85)');
    glow.addColorStop(0.4, 'rgba(255, 120, 40, 0.35)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 46 * pulse, 0, Math.PI * 2);
    ctx.fill();
    // Little flame teardrop.
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 4, 9, 13 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7a28';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y + 2, 6, 8 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPosts(ctx, t) {
  for (const p of POSTS) {
    const flicker = 0.85 + 0.15 * Math.sin(t * 2.2 + p.x * 0.01);
    const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 70);
    glow.addColorStop(0, `rgba(255, 176, 46, ${0.34 * flicker})`);
    glow.addColorStop(1, 'rgba(255, 176, 46, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2c1a';
    ctx.fillRect(p.x - 3, p.y - 6, 6, 26);
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 12, 12, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(p.x - 12, p.y - 15, 24, 5);
  }
}

function drawCar(ctx, car, t) {
  const { x, y, heading } = car;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  // Headlight beam, so speed reads even without sound.
  const beam = ctx.createLinearGradient(28, 0, 190, 0);
  beam.addColorStop(0, 'rgba(255, 240, 190, 0.20)');
  beam.addColorStop(1, 'rgba(255, 240, 190, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(24, -10);
  ctx.lineTo(190, -46);
  ctx.lineTo(190, 46);
  ctx.lineTo(24, 10);
  ctx.closePath();
  ctx.fill();
  // Boost flame.
  if (car.boosting) {
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath();
    ctx.moveTo(-28, -9);
    ctx.lineTo(-28 - 26 - Math.random() * 18, 0);
    ctx.lineTo(-28, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.moveTo(-28, -5);
    ctx.lineTo(-28 - 16 - Math.random() * 10, 0);
    ctx.lineTo(-28, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Body by silhouette: lantern (rounded), dart (pointed), wedge (angular).
  const c = car.racer.color;
  const a = car.racer.accent;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 30, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (car.racer.body === 'dart') {
    ctx.moveTo(32, 0);
    ctx.lineTo(12, -13);
    ctx.lineTo(-26, -12);
    ctx.lineTo(-30, 0);
    ctx.lineTo(-26, 12);
    ctx.lineTo(12, 13);
  } else if (car.racer.body === 'wedge') {
    ctx.moveTo(30, -6);
    ctx.lineTo(30, 6);
    ctx.lineTo(-18, 14);
    ctx.lineTo(-30, 8);
    ctx.lineTo(-30, -8);
    ctx.lineTo(-18, -14);
  } else {
    ctx.moveTo(26, 0);
    ctx.quadraticCurveTo(28, -14, 8, -14);
    ctx.lineTo(-20, -14);
    ctx.quadraticCurveTo(-30, -14, -30, 0);
    ctx.quadraticCurveTo(-30, 14, -20, 14);
    ctx.lineTo(8, 14);
    ctx.quadraticCurveTo(28, 14, 26, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cabin + roof lantern.
  ctx.fillStyle = 'rgba(10, 16, 34, 0.85)';
  ctx.beginPath();
  ctx.ellipse(-2, 0, 11, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = a;
  ctx.beginPath();
  ctx.arc(-2, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#101018';
  for (const [wx, wy] of [[18, -14], [18, 14], [-18, -14], [-18, 14]]) {
    ctx.fillRect(wx - 6, wy - 3.5, 12, 7);
  }
  // Brake lights.
  if (car.braking) {
    ctx.fillStyle = '#ff2e2e';
    ctx.fillRect(-31, -10, 4, 6);
    ctx.fillRect(-31, 4, 4, 6);
  }
  // Player marker: a small gold chevron above the car.
  if (!car.racer.ai) {
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.moveTo(0, -30 - Math.sin(t * 5) * 2);
    ctx.lineTo(-7, -40 - Math.sin(t * 5) * 2);
    ctx.lineTo(7, -40 - Math.sin(t * 5) * 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 + (1 - p.life / p.maxLife) * 1.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
