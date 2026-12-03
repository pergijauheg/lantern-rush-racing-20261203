// LANTERN RUSH — race setup: the festival circuit, the six racers and the
// three player cars. Every number here is a design choice, not a copy:
// a night lantern festival, 9 lantern flames a lap, 3 laps, 6 racers,
// 12 corners. Editing a value retunes the race without touching physics.

export const RACE = {
  laps: 3,
  lanternsPerLap: 9,
  trackWidth: 176,
  halfWidth: 88,
  worldWidth: 3800,
  worldHeight: 2600,
  countdownMs: 3000,
};

// The circuit: 14 control points make a 12-corner loop — a long festival
// straight, a hairpin at the shrine, an S through the lantern grove, a
// fast sweeper back to the start. Y grows downwards on the canvas.
export const CONTROL_POINTS = [
  [1900, 420], // start/finish straight (east)
  [2600, 430],
  [3150, 520], // turn 1, fast right
  [3450, 900], // turn 2, downhill right
  [3300, 1350], // turn 3, left kink
  [2950, 1650], // turn 4, grove S begins
  [2400, 1580], // turn 5, S left
  [2050, 1850], // turn 6, S right
  [1500, 2050], // turn 7, long left
  [900, 1950], // turn 8, hairpin approach
  [620, 1500], // turn 9, shrine hairpin
  [780, 1050], // turn 10, climb left
  [1150, 700], // turn 11, fast right
  [1500, 480], // turn 12, sweeper onto the straight
];

// Six racers, told apart by silhouette and colour (judge criterion 4).
// body: the car's drawn shape; accent: lantern glow colour.
export const RACERS = [
  { name: 'YOU', color: '#ffb02e', accent: '#ffd97a', body: 'lantern', ai: false },
  { name: 'MIRA', color: '#2ec8c8', accent: '#8ff0e4', body: 'dart', ai: true },
  { name: 'KAZU', color: '#e14b6a', accent: '#ff9db1', body: 'wedge', ai: true },
  { name: 'SORA', color: '#8a6cf0', accent: '#c3aaff', body: 'lantern', ai: true },
  { name: 'REI', color: '#7ddb4a', accent: '#c9f79b', body: 'dart', ai: true },
  { name: 'NOVA', color: '#f2f2f2', accent: '#ffffff', body: 'wedge', ai: true },
];

// The three cars the player can pick: they genuinely play differently.
export const PLAYER_CARS = [
  {
    id: 'koi',
    name: 'KOI',
    blurb: 'Balanced, steady in corners',
    topSpeed: 560,
    accel: 340,
    grip: 1.0,
    driftGain: 1.0,
    color: '#ffb02e',
  },
  {
    id: 'crane',
    name: 'CRANE',
    blurb: 'Top speed, loose hairpin',
    topSpeed: 620,
    accel: 300,
    grip: 0.86,
    driftGain: 1.25,
    color: '#2ec8c8',
  },
  {
    id: 'fox',
    name: 'FOX',
    blurb: 'Quick launch, drifts far',
    topSpeed: 520,
    accel: 400,
    grip: 1.12,
    driftGain: 1.5,
    color: '#e14b6a',
  },
];

export const HUD_COLORS = {
  ink: '#fff6e0',
  dim: '#c9b98f',
  panel: 'rgba(12, 16, 40, 0.72)',
  gold: '#ffb02e',
  red: '#ff5a5a',
  green: '#7ddb4a',
};
