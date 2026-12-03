// One racing car: arcade physics with a real penalty for leaving the asphalt.
// The car always moves along its heading; hard steering at speed makes it drift
// (a visible slip angle, smoke and skid marks) instead of gripping like a train.
import { CAR, RUNOFF } from './config.js';
import { lateralOffset, nearestSample } from './track.js';

/** Wrap an angle to (-PI, PI]. */
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/** A fresh car on the grid: `slot` 0..3, two rows of two behind the start line. */
export function createCar(driver, track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const start = track.samples[0];
  const back = 70 + row * 90;
  const x = start.x - Math.cos(start.angle) * back - Math.sin(start.angle) * side * 42;
  const y = start.y - Math.sin(start.angle) * back + Math.cos(start.angle) * side * 42;
  // Progress is continuous from the start line: negative on the grid behind it, so the
  // first crossing counts as the start of lap 1 and never as a lap of its own.
  const near = nearestSample(track, x, y, 0);
  return {
    driver,
    x,
    y,
    angle: start.angle,
    speed: 0,
    sample: near.index,
    dist: track.samples[near.index].dist,
    progress: -back,
    trackDelta: 0,
    lap: 0,
    nextCheckpoint: 0,
    totalProgress: -back,
    finished: false,
    finishTime: 0,
    offTrack: false,
    drifting: false,
    scraping: false,
    slip: 0,
    wrongWay: false,
    lapStartTime: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    lapTimes: [],
  };
}

/** Put a car back on its grid slot (used by reset, never mid-race). */
export function placeOnGrid(car, track, slot) {
  const fresh = createCar(car.driver, track, slot);
  Object.assign(car, fresh);
}

/**
 * Advance one car a fixed step. `drive` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * Returns nothing; the car's flags (offTrack, drifting, scraping) describe what happened.
 */
export function stepCar(car, drive, track, dt) {
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const s = track.samples[near.index];
  const off = lateralOffset(track, near.index, car.x, car.y);
  car.offTrack = Math.abs(off) > track.halfWidth - 6;

  const maxSpeed = CAR.maxSpeed * (car.offTrack ? CAR.grassMax : 1);
  const accel = CAR.accel * (car.offTrack ? CAR.grassAccel : 1);
  const drag = CAR.drag * (car.offTrack ? CAR.grassDrag : 1);

  // Pedals.
  if (drive.throttle > 0 && car.speed < maxSpeed) car.speed += accel * drive.throttle * dt;
  if (drive.brake > 0) {
    if (car.speed > 5) car.speed -= CAR.brake * drive.brake * dt;
    else car.speed -= CAR.reverseAccel * drive.brake * dt;
  }
  car.speed -= car.speed * drag * dt;
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - CAR.brake * dt);
  if (car.speed < -CAR.maxReverse) car.speed = -CAR.maxReverse;
  if (Math.abs(car.speed) < 2 && drive.throttle === 0 && drive.brake === 0) car.speed = 0;

  // Steering bites less the faster the car goes, and not at all standing still.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 140);
  const steerAuthority = CAR.steerRate * (1.15 - Math.min(0.75, Math.abs(car.speed) / 560)) * speedFactor;
  car.angle += drive.steer * steerAuthority * dt * Math.sign(car.speed || 1);

  // Drift: hard steering near the limit slides the tail out instead of turning the nose.
  const wantDrift = Math.abs(drive.steer) > 0.72 && Math.abs(car.speed) > 250;
  car.drifting = wantDrift;
  car.slip += ((wantDrift ? drive.steer * 0.32 : 0) - car.slip) * Math.min(1, dt * 6);

  car.x += Math.cos(car.angle + car.slip) * car.speed * dt;
  car.y += Math.sin(car.angle + car.slip) * car.speed * dt;

  // The wall: soft, it pushes the car back onto the asphalt and costs speed.
  const after = nearestSample(track, car.x, car.y, car.sample);
  car.sample = after.index;
  const offAfter = lateralOffset(track, after.index, car.x, car.y);
  car.scraping = false;
  const limit = track.halfWidth + RUNOFF - 12;
  if (Math.abs(offAfter) > limit) {
    const cs = track.samples[after.index];
    const push = Math.abs(offAfter) - limit;
    const nx = -Math.sin(cs.angle) * Math.sign(offAfter);
    const ny = Math.cos(cs.angle) * Math.sign(offAfter);
    car.x -= nx * push;
    car.y -= ny * push;
    if (Math.abs(car.speed) > 60) {
      car.speed *= CAR.wallSlow;
      car.scraping = true;
    }
  }

  // Progress along the loop, in world units from the start line: continuous across the
  // line, so lap counting never mistakes the grid for a finished lap.
  const prevDist = car.dist;
  car.dist = track.samples[car.sample].dist;
  let delta = car.dist - prevDist;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  car.trackDelta = delta;
}

/** Two cars that overlap nudge apart and trade a little speed: no passing through each other. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 44;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const avg = (a.speed + b.speed) / 2;
  a.speed = avg * 0.92;
  b.speed = avg * 0.92;
}
