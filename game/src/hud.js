// Screen-space interface: one job — everything the player reads while
// racing, kept off the road. Lap, position, speed, boost, lanterns,
// minimap, countdown, menus and the results table. All canvas-drawn, so
// a screenshot shows exactly what the player sees.

import { TRACK } from './track.js';
import { RACE, PLAYER_CARS, HUD_COLORS } from './config.js';
import { formatTime } from './random.js';

const W = 1280;
const H = 720;

// Shared hit areas, so main.js can click the same buttons hud.js draws.
export const MENU_LAYOUT = {
  carCards: PLAYER_CARS.map((_, i) => ({ x: 290 + i * 240, y: 400, w: 210, h: 120 })),
  start: { x: 490, y: 550, w: 300, h: 64 },
};
export const RESULTS_LAYOUT = {
  again: { x: 490, y: 600, w: 300, h: 56 },
};

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(12, 16, 40, ${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 176, 46, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = '700') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

export function drawHUD(ctx, g) {
  const p = g.player;
  // --- top-left: lap + position + times ---
  panel(ctx, 20, 18, 250, 118);
  text(ctx, `LAP ${Math.min(p.lap, RACE.laps)}/${RACE.laps}`, 38, 56, 27, HUD_COLORS.ink);
  text(ctx, `P${p.position} / 6`, 38, 94, 22, HUD_COLORS.gold);
  text(ctx, formatTime(g.raceMs), 250, 56, 18, HUD_COLORS.ink, 'right');
  text(ctx, `BEST ${formatTime(p.bestLapMs)}`, 250, 94, 14, HUD_COLORS.dim, 'right');
  if (p.lastLapMs) text(ctx, `LAST ${formatTime(p.lastLapMs)}`, 250, 118, 14, HUD_COLORS.dim, 'right');

  // --- top-right: minimap, the whole track shape at a glance ---
  drawMinimap(ctx, g.cars, p);

  // --- bottom-right: speed, big enough to read at a glance ---
  const kmh = Math.round(p.speed * 0.55);
  panel(ctx, W - 230, H - 118, 210, 100);
  text(ctx, String(kmh), W - 92, H - 48, 52, HUD_COLORS.ink, 'right');
  text(ctx, 'km/h', W - 82, H - 48, 16, HUD_COLORS.dim, 'left');
  text(ctx, p.boosting ? 'BOOST!' : p.drifting ? 'DRIFT!' : 'LANTERN RUSH', W - 130, H - 96, 15, p.boosting ? '#ff9a2e' : HUD_COLORS.dim, 'center');

  // --- bottom-left: boost meter + lanterns collected this lap ---
  panel(ctx, 20, H - 118, 300, 100);
  text(ctx, 'BOOST  [SPACE]', 38, H - 88, 14, HUD_COLORS.dim);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(38, H - 76, 264, 16, 8);
  ctx.fill();
  const bw = 264 * p.boost;
  const grad = ctx.createLinearGradient(38, 0, 302, 0);
  grad.addColorStop(0, '#ff7a28');
  grad.addColorStop(1, '#ffd97a');
  ctx.fillStyle = grad;
  if (bw > 2) {
    ctx.beginPath();
    ctx.roundRect(38, H - 76, bw, 16, 8);
    ctx.fill();
  }
  text(ctx, `Lanterns ${g.lanternsThisLap} / ${RACE.lanternsPerLap}`, 38, H - 34, 16, HUD_COLORS.gold);

  // --- centre messages ---
  if (g.banner) {
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(g.banner, W / 2 + 3, 203);
    ctx.fillStyle = HUD_COLORS.ink;
    ctx.fillText(g.banner, W / 2, 200);
  }
  if (g.countdown > 0) {
    const n = Math.ceil(g.countdown);
    text(ctx, n > 0 ? String(n) : 'GO!', W / 2, 330, 120, n > 0 ? HUD_COLORS.red : HUD_COLORS.green, 'center');
  }
  if (g.phase === 'paused') {
    ctx.fillStyle = 'rgba(6, 8, 20, 0.6)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, 330, 56, HUD_COLORS.ink, 'center');
    text(ctx, 'P — resume   ·   R — restart   ·   M — sound', W / 2, 380, 20, HUD_COLORS.dim, 'center');
  }
}

function drawMinimap(ctx, cars, player) {
  const mw = 220;
  const mh = 132;
  const x0 = W - mw - 20;
  const y0 = 18;
  panel(ctx, x0, y0, mw, mh);
  const sx = (mw - 24) / RACE.worldWidth;
  const sy = (mh - 24) / RACE.worldHeight;
  const s = Math.min(sx, sy);
  const ox = x0 + 12 + ((mw - 24) - RACE.worldWidth * s) / 2;
  const oy = y0 + 12 + ((mh - 24) - RACE.worldHeight * s) / 2;
  ctx.strokeStyle = 'rgba(255, 246, 224, 0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  TRACK.samples.forEach((pt, i) => {
    const px = ox + pt.x * s;
    const py = oy + pt.y * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const st = TRACK.samples[0];
  ctx.fillStyle = '#fff';
  ctx.fillRect(ox + st.x * s - 4, oy + st.y * s - 2, 8, 4);
  for (const car of cars) {
    ctx.fillStyle = car.racer.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car === player ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

export function drawMenu(ctx, selectedCar, bestNote) {
  ctx.fillStyle = 'rgba(6, 8, 20, 0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'LANTERN RUSH', W / 2, 150, 72, HUD_COLORS.gold, 'center');
  text(ctx, '9 Lanterns  ·  3 Laps  ·  6 Racers  ·  12 Corners', W / 2, 200, 26, HUD_COLORS.ink, 'center');
  text(ctx, 'A night race through the lantern festival. Drift the corners to charge', W / 2, 246, 19, HUD_COLORS.dim, 'center');
  text(ctx, 'your boost, catch the lantern flames on the racing line, beat 5 rivals.', W / 2, 274, 19, HUD_COLORS.dim, 'center');
  // Car cards.
  PLAYER_CARS.forEach((car, i) => {
    const r = MENU_LAYOUT.carCards[i];
    const sel = i === selectedCar;
    ctx.fillStyle = sel ? 'rgba(255, 176, 46, 0.22)' : HUD_COLORS.panel;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 12);
    ctx.fill();
    ctx.strokeStyle = sel ? HUD_COLORS.gold : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = sel ? 3 : 1.5;
    ctx.stroke();
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.ellipse(r.x + r.w / 2, r.y + 34, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, car.name, r.x + r.w / 2, r.y + 74, 22, HUD_COLORS.ink, 'center');
    text(ctx, car.blurb, r.x + r.w / 2, r.y + 100, 12, HUD_COLORS.dim, 'center');
  });
  // Start button.
  const b = MENU_LAYOUT.start;
  ctx.fillStyle = HUD_COLORS.gold;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 14);
  ctx.fill();
  text(ctx, 'START RACE', W / 2, b.y + 42, 28, '#1a1206', 'center');
  text(ctx, 'WASD / arrows — drive · SPACE — boost · P — pause · R — restart', W / 2, 660, 16, HUD_COLORS.dim, 'center');
  if (bestNote) text(ctx, bestNote, W / 2, 630, 16, HUD_COLORS.gold, 'center');
}

export function drawResults(ctx, standings, player, totalMs) {
  ctx.fillStyle = 'rgba(6, 8, 20, 0.72)';
  ctx.fillRect(0, 0, W, H);
  const you = standings.findIndex((c) => c === player);
  text(ctx, you === 0 ? 'YOU WIN THE LANTERN RUSH!' : `P${you + 1} — THE LANTERN RUSH`, W / 2, 110, 44, HUD_COLORS.gold, 'center');
  text(ctx, `Your time ${formatTime(totalMs)}  ·  Best lap ${formatTime(player.bestLapMs)}  ·  ${player.lanterns} lanterns`, W / 2, 150, 19, HUD_COLORS.ink, 'center');
  panel(ctx, 340, 180, 600, 380, 0.85);
  text(ctx, 'POS   DRIVER', 380, 220, 18, HUD_COLORS.dim);
  text(ctx, 'TIME', 900, 220, 18, HUD_COLORS.dim, 'right');
  standings.forEach((car, i) => {
    const y = 258 + i * 52;
    const isYou = car === player;
    if (isYou) {
      ctx.fillStyle = 'rgba(255, 176, 46, 0.18)';
      ctx.beginPath();
      ctx.roundRect(356, y - 28, 568, 44, 8);
      ctx.fill();
    }
    ctx.fillStyle = car.racer.color;
    ctx.beginPath();
    ctx.arc(384, y - 8, 9, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${i + 1}`, 420, y, 22, HUD_COLORS.ink);
    text(ctx, `${car.racer.name}${isYou ? '  (YOU)' : ''}`, 470, y, 22, isYou ? HUD_COLORS.gold : HUD_COLORS.ink);
    text(ctx, car.finished ? formatTime(car.finishMs - car.raceStartMs) : `LAP ${car.lap}/3`, 900, y, 20, HUD_COLORS.dim, 'right');
  });
  const b = RESULTS_LAYOUT.again;
  ctx.fillStyle = HUD_COLORS.gold;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  text(ctx, 'RACE AGAIN  (R)', W / 2, b.y + 37, 22, '#1a1206', 'center');
}
