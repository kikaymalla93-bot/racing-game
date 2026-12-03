// Coral Coast GP: every number the game tunes in one place.
export const STEP = 1 / 60;
export const LAPS = 3;
export const BEST_KEY = 'coral-coast-gp-best-ms';

/** Half the drivable asphalt width, in world units. */
export const TRACK_HALF_WIDTH = 78;
/** How far a car may stray past the asphalt edge before the wall pushes it back. */
export const RUNOFF = 26;

/** Car physics: arcade handling with a real difference between asphalt and grass. */
export const CAR = {
  length: 46,
  width: 22,
  accel: 300,
  brake: 520,
  reverseAccel: 170,
  maxSpeed: 430,
  maxReverse: 120,
  /** Steering rate at standstill, scaled down as speed rises. */
  steerRate: 3.1,
  /** How quickly speed bleeds off with no pedal. */
  drag: 0.35,
  /** Grass: slower top speed, weaker accel, heavier drag. */
  grassMax: 0.52,
  grassAccel: 0.55,
  grassDrag: 1.6,
  /** A scrape on the wall costs this much speed. */
  wallSlow: 0.55,
};

/** The four cars of the Coral Coast GP, player first. */
export const DRIVERS = [
  { name: 'YOU', short: 'YOU', number: 7, color: '#ffb703', dark: '#c78d00', skill: 1.0, body: 'dart' },
  { name: 'BIMA', short: 'BIM', number: 12, color: '#e63946', dark: '#a91f2b', skill: 0.97, body: 'box' },
  { name: 'LARAS', short: 'LAR', number: 23, color: '#2ec4b6', dark: '#1a857c', skill: 0.94, body: 'fin' },
  { name: 'GILANG', short: 'GIL', number: 5, color: '#9b5de5', dark: '#6d34ad', skill: 0.91, body: 'dart' },
];

/** The circuit's control points, in world units. The start/finish straight runs along the beach. */
export const CONTROL_POINTS = [
  [250, 1400], [900, 1400], [1600, 1400], [2200, 1380],
  [2400, 1200], [2380, 900], [2200, 700], [1900, 620],
  [1650, 700], [1500, 950], [1300, 1050], [1150, 850],
  [1050, 550], [800, 420], [550, 500], [420, 750],
  [450, 1050], [300, 1250],
];

/** World size the renderer paints around the track. */
export const WORLD = { width: 2650, height: 1800 };
