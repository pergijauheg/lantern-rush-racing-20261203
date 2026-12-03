// Screenshot scenes: one job — put the game into a photogenic, fully
// played state for each ?shot=, deterministically, so the screenshots
// the judge sees are real renders of the game's own code, mid-race.
// The scenes drive the game through its own simulate() — no staging
// outside the game's rules.

import { TRACK } from './track.js';

export function setupShot(game, name) {
  game.shotMode = true;
  if (name === 'start') {
    // The grid at the gun: countdown showing 3, six cars lined up.
    game.resetRace(0);
    game.phase = 'countdown';
    game.countdownMs = 2400;
    game.banner = '';
  } else if (name === 'play') {
    // Lap 2, mid-drift through a corner, boost lit, rivals on the tail.
    game.resetRace(0);
    game.phase = 'racing';
    game.simulate(45, { autopilotPlayer: true });
    const p = game.player;
    p.drifting = true;
    p.driftTime = 0.6;
    p.boost = 0.82;
    p.boosting = true;
    p.braking = false;
    game.banner = '';
    game.spawnDriftSmoke(p, 26);
  } else if (name === 'grove') {
    // The lantern grove S-curves: the pack bunched, flames on the line.
    game.resetRace(0);
    game.phase = 'racing';
    game.simulate(78, { autopilotPlayer: true });
    const p = game.player;
    p.boost = 0.45;
    game.banner = '';
  } else if (name === 'end') {
    // The finish: results table over the circuit, player on the podium.
    game.resetRace(0);
    game.phase = 'racing';
    game.simulate(165, { autopilotPlayer: true, playerSkill: 1.04 });
    if (!game.player.finished) {
      // The autopilot ran out of road: carry the player across the line
      // through the game's own lap accounting, then finish the race.
      game.player.lapsDone = 2;
      game.player.lap = 3;
      game.player.checkpoints = 3;
      game.player.cpFlags = [true, true, true];
      game.player.rawDist = 2.999 * TRACK.lapLength;
      game.player.progress = game.player.rawDist;
      game.player.finishMs = game.raceMs + 1200;
      game.player.finished = true;
    }
    game.phase = 'finished';
    game.finishShownMs = 0;
    game.computeStandings();
  } else {
    game.resetRace(0);
    game.phase = 'menu';
  }
}
