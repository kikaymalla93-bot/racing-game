// The race itself: countdown lights, three laps, positions, lap times and the finish.
// The world advances in fixed steps; the renderer only paints what this module says is so.
import { DRIVERS, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { collideCars, createCar, placeOnGrid, stepCar } from './car.js';
import { driveAi } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

/** A fresh race from a seed: cars on the grid, lights out, nothing moving yet. */
export function createRace(seed) {
  const random = createRandom(seed);
  const track = buildTrack();
  const cars = DRIVERS.map((driver, i) => createCar(driver, track, i));
  return {
    seed,
    random,
    track,
    cars,
    player: cars[0],
    phase: PHASE_TITLE,
    countdown: 0,
    countdownStep: -1,
    raceTime: 0,
    results: [],
    skids: [],
    smoke: [],
    sparks: [],
    message: '',
    messageTime: 0,
    wrongWayTime: 0,
    /** 1 when the player just crossed the line on the final lap; fades the chequer. */
    finishFlash: 0,
  };
}

/** Back to the grid, same seed, same drivers. */
export function resetRace(race) {
  race.cars.forEach((car, i) => placeOnGrid(car, race.track, i));
  race.phase = PHASE_TITLE;
  race.countdown = 0;
  race.countdownStep = -1;
  race.raceTime = 0;
  race.results = [];
  race.skids = [];
  race.smoke = [];
  race.sparks = [];
  race.message = '';
  race.messageTime = 0;
  race.wrongWayTime = 0;
  race.finishFlash = 0;
}

/** The lights: 3-2-1-GO, one second a light, then the field is released. */
export function startCountdown(race) {
  race.phase = PHASE_COUNTDOWN;
  race.countdown = 0;
  race.countdownStep = -1;
}

/** One fixed step of the race. `drive` is the player's { throttle, brake, steer }. */
export function stepRace(race, drive, dt = STEP) {
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown += dt;
    const step = Math.floor(race.countdown);
    if (step !== race.countdownStep) {
      race.countdownStep = step;
      race.message = step < 3 ? String(3 - step) : 'GO!';
      race.messageTime = 0;
    }
    if (race.countdown >= 3.6) {
      race.phase = PHASE_RACING;
      race.message = 'GO!';
      race.messageTime = 0;
      for (const car of race.cars) car.lapStartTime = 0;
    }
    // Cars sit on the grid, engines revving, until the lights go out.
    return;
  }
  if (race.phase !== PHASE_RACING) return;

  race.raceTime += dt;
  race.messageTime += dt;
  if (race.finishFlash > 0) race.finishFlash -= dt;

  const player = race.player;
  for (const car of race.cars) {
    const input = car === player ? drive : driveAi(car, race.track, race.cars, player.totalProgress, dt);
    const prevProgress = car.progress;
    stepCar(car, input, race.track, dt);
    car.progress += car.trackDelta;
    car.totalProgress = car.progress;

    // Lap logic, on continuous progress: the line only counts after the three quarter
    // marks of this lap have been passed, so cutting the infield never steals a lap.
    for (let c = car.nextCheckpoint; c < race.track.checkpoints.length; c += 1) {
      const threshold = car.lap * race.track.length + race.track.checkpoints[c];
      if (car.progress >= threshold && prevProgress < threshold) car.nextCheckpoint = c + 1;
    }
    const lapLine = (car.lap + 1) * race.track.length;
    if (car.progress >= lapLine && prevProgress < lapLine && car.nextCheckpoint >= race.track.checkpoints.length) {
      car.nextCheckpoint = 0;
      car.lap += 1;
      const lapMs = Math.round((race.raceTime - car.lapStartTime) * 1000);
      car.lapStartTime = race.raceTime;
      car.lastLapMs = lapMs;
      car.lapTimes.push(lapMs);
      if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      if (car === player) {
        if (car.lap >= LAPS && !car.finished) {
          car.finished = true;
          car.finishTime = race.raceTime;
          race.results.push(car);
          race.finishFlash = 2.5;
          race.message = 'FINISH!';
          race.messageTime = 0;
        } else if (car.lap === LAPS - 1) {
          race.message = 'FINAL LAP!';
          race.messageTime = 0;
        } else {
          race.message = `LAP ${car.lap + 1}`;
          race.messageTime = 0;
        }
      } else if (car.lap >= LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = race.raceTime;
        race.results.push(car);
      }
    }
    // Wrong way: progress falling for a full second, while moving.
    if (car === player) {
      if (car.speed > 40 && car.trackDelta < -0.5) race.wrongWayTime += dt;
      else race.wrongWayTime = 0;
      car.wrongWay = race.wrongWayTime > 1;
    }

    // Drift smoke, wall sparks and skid marks: the visible cost of pushing too hard.
    if (car.drifting && Math.abs(car.speed) > 200) {
      race.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
      if (race.random() < 0.5) {
        race.smoke.push({ x: car.x, y: car.y, vx: (race.random() - 0.5) * 30, vy: (race.random() - 0.5) * 30, life: 0.7, size: 10 + race.random() * 10 });
      }
    }
    if (car.scraping && race.random() < 0.7) {
      race.sparks.push({ x: car.x, y: car.y, vx: (race.random() - 0.5) * 260, vy: (race.random() - 0.5) * 260, life: 0.35 });
    }
  }

  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) collideCars(race.cars[i], race.cars[j]);
  }
  if (race.skids.length > 500) race.skids.splice(0, race.skids.length - 500);
  for (const s of race.skids) s.life -= dt * 0.05;
  race.skids = race.skids.filter((s) => s.life > 0);
  for (const p of race.smoke) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    p.size += dt * 22;
  }
  race.smoke = race.smoke.filter((p) => p.life > 0);
  for (const p of race.sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  race.sparks = race.sparks.filter((p) => p.life > 0);

  // The race ends when the player and every rival have crossed the line.
  if (player.finished && race.results.length >= race.cars.length) {
    race.phase = PHASE_FINISHED;
  }
}

/** Position of `car` in the field, 1 first: finished cars by time, the rest by progress. */
export function positionOf(race, car) {
  const ordered = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  return ordered.indexOf(car) + 1;
}

/** The field in race order, for the results table. */
export function standings(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
}

/** A lap time in milliseconds, as m:ss.mmm — or a dash when there is none yet. */
export function formatTime(ms) {
  if (!ms) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}
