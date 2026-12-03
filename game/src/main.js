// Lantern Rush — the game loop: one job — wire everything together.
// State machine (menu → countdown → racing → paused → finished), input
// (keyboard + mouse), the race step every car shares, the camera, and
// the screenshot hook (?shot=) that freezes a played scene.

import { RACE, RACERS, PLAYER_CARS } from './config.js';
import { TRACK, lanternSpots } from './track.js';
import { makeCar, stepCar, separateCars } from './physics.js';
import { makeRivalBrain, rivalInput } from './rivals.js';
import { drawWorld } from './render.js';
import { drawHUD, drawMenu, drawResults, MENU_LAYOUT, RESULTS_LAYOUT } from './hud.js';
import { makeAudio } from './audio.js';
import { setupShot } from './shots.js';
import { formatTime } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = makeAudio();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

const game = {
  phase: 'menu',
  cars: [],
  player: null,
  brains: new Map(),
  flames: [],
  particles: [],
  raceMs: 0,
  countdownMs: RACE.countdownMs,
  banner: '',
  bannerMs: 0,
  selectedCar: 0,
  lanternsThisLap: 0,
  lastLapShown: 1,
  camX: TRACK.start.x,
  camY: TRACK.start.y,
  shakeX: 0,
  shakeY: 0,
  shotMode: false,
  finishShownMs: 0,
  sessionBestMs: Infinity,
  standings: [],
};

function rivalSpec(i) {
  // Rivals share one honest spec family, tuned per driver by SKILLS.
  return { topSpeed: 545 + i * 4, accel: 335, grip: 1.0, driftGain: 1.0 };
}

game.resetRace = function (carIndex) {
  game.selectedCar = carIndex;
  game.cars = RACERS.map((racer, i) =>
    makeCar(racer, racer.ai ? rivalSpec(i) : PLAYER_CARS[carIndex], i === 0 ? 5 : i - 1),
  );
  // Grid order: rivals ahead, the player last — fight through the field.
  game.player = game.cars[0];
  game.brains = new Map();
  game.cars.forEach((car, i) => {
    if (car.racer.ai) game.brains.set(car, makeRivalBrain(i, seed + i));
    car.raceStartMs = 0;
    car.lapStartMs = 0;
  });
  game.flames = lanternSpots();
  game.particles = [];
  game.raceMs = 0;
  game.countdownMs = RACE.countdownMs;
  game.banner = '';
  game.bannerMs = 0;
  game.lanternsThisLap = 0;
  game.lastLapShown = 1;
  game.finishShownMs = 0;
  game.standings = [...game.cars];
  game.camX = game.player.x;
  game.camY = game.player.y;
};

game.computeStandings = function () {
  const done = game.cars.filter((c) => c.finished).sort((a, b) => a.finishMs - b.finishMs);
  const racing = game.cars.filter((c) => !c.finished).sort((a, b) => b.progress - a.progress);
  game.standings = [...done, ...racing];
  game.standings.forEach((c, i) => (c.position = i + 1));
};

game.spawnDriftSmoke = function (car, n) {
  const backX = car.x - Math.cos(car.heading) * 26;
  const backY = car.y - Math.sin(car.heading) * 26;
  for (let i = 0; i < n; i++) {
    game.particles.push({
      x: backX + (Math.random() - 0.5) * 20,
      y: backY + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40,
      life: 0.7,
      maxLife: 0.7,
      size: 7 + Math.random() * 8,
      color: 'rgba(200, 205, 220, 0.55)',
    });
  }
};

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    game.particles.push({
      x,
      y,
      vx: Math.cos(a) * speed * (0.4 + Math.random() * 0.6),
      vy: Math.sin(a) * speed * (0.4 + Math.random() * 0.6),
      life: 0.6,
      maxLife: 0.6,
      size: 3 + Math.random() * 4,
      color,
    });
  }
}

// One race step, shared by the live loop and the screenshot simulator.
function stepRace(dt, playerInput) {
  const nowSec = game.raceMs / 1000;
  game.raceMs += dt * 1000;
  for (const car of game.cars) {
    let input;
    if (car === game.player) {
      input = playerInput;
    } else {
      input = rivalInput(car, game.brains.get(car), game.player.progress, nowSec);
    }
    car.braking = input.brake > 0;
    const events = stepCar(car, input, dt, game.raceMs);
    if (events.drifted && Math.random() < 0.6) game.spawnDriftSmoke(car, 1);
    if (events.scraped && Math.random() < 0.5) {
      burst(car.x, car.y, '#ffd97a', 2, 120);
    }
    // Lantern flames: only the player collects them — the line is theirs.
    if (car === game.player) {
      for (const f of game.flames) {
        if (!f.taken && Math.hypot(f.x - car.x, f.y - car.y) < 46) {
          f.taken = true;
          car.boost = Math.min(1, car.boost + 0.22);
          car.lanterns += 1;
          game.lanternsThisLap += 1;
          burst(f.x, f.y, '#ffb02e', 14, 160);
          if (!game.shotMode) audio.chime();
        }
      }
      // A new lap re-lights the flames.
      if (car.lap !== game.lastLapShown) {
        game.lastLapShown = car.lap;
        game.flames = lanternSpots();
        game.lanternsThisLap = 0;
        game.banner = car.lap >= RACE.laps ? 'FINAL LAP' : `LAP ${car.lap}`;
        game.bannerMs = 1800;
        if (!game.shotMode) audio.lap();
      }
      if (car.finished && game.phase === 'racing') {
        game.banner = 'FINISH!';
        game.bannerMs = 2200;
        if (!game.shotMode) audio.finish();
        if (game.raceMs < game.sessionBestMs) game.sessionBestMs = game.raceMs;
      }
    }
  }
  for (let i = 0; i < game.cars.length; i++) {
    for (let j = i + 1; j < game.cars.length; j++) separateCars(game.cars[i], game.cars[j]);
  }
  game.computeStandings();
  // Particles.
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  if (game.bannerMs > 0) {
    game.bannerMs -= dt * 1000;
    if (game.bannerMs <= 0) game.banner = '';
  }
}

// Fixed-step simulation for screenshot scenes: the same stepRace the
// live game runs, so a shot is a real played state, not a pose.
game.simulate = function (seconds, opts = {}) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  const brain = makeRivalBrain(0, seed);
  brain.skill = { top: 0.97 * (opts.playerSkill || 1), brave: 1.0, wobble: 0.08 };
  for (let s = 0; s < steps; s++) {
    if (game.player.finished && opts.stopOnFinish !== false && s > steps * 0.4) break;
    const input = opts.autopilotPlayer
      ? rivalInput(game.player, brain, game.player.progress, game.raceMs / 1000)
      : { throttle: 1, brake: 0, steer: 0, boost: false };
    stepRace(dt, input);
  }
};

// ---- input ----
const keys = new Set();
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'boost',
};
window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) {
    keys.add(KEYMAP[e.code]);
    e.preventDefault();
  }
  if (e.code === 'KeyP' && (game.phase === 'racing' || game.phase === 'paused')) {
    game.phase = game.phase === 'racing' ? 'paused' : 'racing';
  }
  if (e.code === 'KeyR' && game.phase !== 'menu') {
    game.resetRace(game.selectedCar);
    game.phase = 'countdown';
    game.countdownMs = RACE.countdownMs;
  }
  if (e.code === 'KeyM') audio.toggleMute();
  if (e.code === 'Enter' && game.phase === 'menu') startRace();
  if (e.code === 'Enter' && game.phase === 'finished') {
    game.resetRace(game.selectedCar);
    game.phase = 'countdown';
  }
  if ((e.code === 'ArrowLeft' || e.code === 'KeyA') && game.phase === 'menu') {
    game.selectedCar = (game.selectedCar + 2) % PLAYER_CARS.length;
  }
  if ((e.code === 'ArrowRight' || e.code === 'KeyD') && game.phase === 'menu') {
    game.selectedCar = (game.selectedCar + 1) % PLAYER_CARS.length;
  }
  audio.unlock();
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]);
});
window.addEventListener('blur', () => keys.clear());

function canvasPoint(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * 1280,
    y: ((e.clientY - r.top) / r.height) * 720,
  };
}
function inside(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}
canvas.addEventListener('click', (e) => {
  audio.unlock();
  const p = canvasPoint(e);
  if (game.phase === 'menu') {
    MENU_LAYOUT.carCards.forEach((r, i) => {
      if (inside(p, r)) game.selectedCar = i;
    });
    if (inside(p, MENU_LAYOUT.start)) startRace();
  } else if (game.phase === 'finished') {
    if (inside(p, RESULTS_LAYOUT.again)) {
      game.resetRace(game.selectedCar);
      game.phase = 'countdown';
    }
  }
});

function startRace() {
  game.resetRace(game.selectedCar);
  game.phase = 'countdown';
  game.countdownMs = RACE.countdownMs;
  audio.count(false);
}

// ---- main loop ----
let lastT = performance.now();
let timeSec = 0;

function frame(now) {
  const dt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;
  timeSec += dt;

  if (!game.shotMode) {
    if (game.phase === 'countdown') {
      const prev = Math.ceil(game.countdownMs / 1000);
      game.countdownMs -= dt * 1000;
      const cur = Math.ceil(game.countdownMs / 1000);
      if (cur !== prev && cur > 0) audio.count(false);
      if (game.countdownMs <= 0) {
        game.phase = 'racing';
        game.banner = 'GO!';
        game.bannerMs = 900;
        audio.count(true);
      }
    } else if (game.phase === 'racing') {
      const input = {
        throttle: keys.has('up') ? 1 : 0,
        brake: keys.has('down') ? 1 : 0,
        steer: (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0),
        boost: keys.has('boost'),
      };
      stepRace(dt, input);
      audio.update(
        Math.min(1, game.player.speed / 620),
        game.player.drifting,
        game.player.scrape,
        game.player.boosting,
      );
      // All cars home: show the table.
      if (game.cars.every((c) => c.finished)) {
        game.phase = 'finished';
        game.finishShownMs = 0;
      } else if (game.player.finished) {
        game.finishShownMs += dt * 1000;
        if (game.finishShownMs > 2500) game.phase = 'finished';
      }
    } else if (game.phase === 'finished' || game.phase === 'paused' || game.phase === 'menu') {
      audio.idle();
    }
  }

  // Camera: follow the player, eased; a little shake on scrape/boost.
  const px = game.player ? game.player.x : TRACK.start.x;
  const py = game.player ? game.player.y : TRACK.start.y;
  game.camX += (px - game.camX) * Math.min(1, dt * 5);
  game.camY += (py - game.camY) * Math.min(1, dt * 5);
  const shakeAmp = game.player ? game.player.scrape * 5 + (game.player.boosting ? 2 : 0) : 0;
  game.shakeX = (Math.random() - 0.5) * shakeAmp;
  game.shakeY = (Math.random() - 0.5) * shakeAmp;

  const scale = 0.62;
  drawWorld(ctx, { camX: game.camX, camY: game.camY, scale, shake: { x: game.shakeX, y: game.shakeY } }, game.cars, game.flames, game.particles, timeSec);
  if (game.phase === 'menu') {
    const bestNote = Number.isFinite(game.sessionBestMs)
      ? `Your best tonight: ${formatTime(game.sessionBestMs)} — beat it.`
      : '';
    drawMenu(ctx, game.selectedCar, bestNote);
  } else if (game.phase === 'finished') {
    drawResults(ctx, game.standings, game.player, game.player.finishMs || game.raceMs);
  } else {
    drawHUD(ctx, {
      player: game.player,
      cars: game.cars,
      raceMs: game.raceMs,
      lanternsThisLap: game.lanternsThisLap,
      banner: game.banner,
      countdown: game.phase === 'countdown' ? game.countdownMs / 1000 : 0,
      phase: game.phase,
    });
  }
  requestAnimationFrame(frame);
}

// ---- boot ----
game.resetRace(0);
if (shotName) {
  setupShot(game, shotName);
  // Freeze the scene for the screenshot: the world still glows, but
  // nothing races on while the picture is taken.
  game.shotMode = true;
}
requestAnimationFrame(frame);
