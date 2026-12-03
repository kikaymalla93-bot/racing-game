// The Coral Coast circuit: a closed Catmull-Rom loop sampled into a ribbon of points the
// cars, the AI and the renderer all read. Every query is in world units; distances along the
// loop are cumulative so a lap is a number, not a place.
import { CONTROL_POINTS, TRACK_HALF_WIDTH } from './config.js';

/** How far apart, in world units, two neighbouring samples sit. */
const SAMPLE_STEP = 8;

/** One Catmull-Rom point between p1 and p2, eased by p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled loop from the control points. */
export function buildTrack() {
  const points = CONTROL_POINTS;
  const count = points.length;
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Resample to even spacing so "distance along the track" is honest.
  const samples = [];
  let carry = 0;
  let prev = raw[0];
  samples.push({ x: prev[0], y: prev[1], dist: 0, angle: 0 });
  for (let i = 1; i <= raw.length; i += 1) {
    const p = raw[i % raw.length];
    let d = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
    carry += d;
    while (carry >= SAMPLE_STEP) {
      carry -= SAMPLE_STEP;
      samples.push({ x: p[0], y: p[1], dist: 0, angle: 0 });
    }
    if (i === raw.length) break;
  }
  let total = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    total += Math.hypot(b.x - a.x, b.y - a.y);
    a.dist = total;
  }
  const length = total;
  return {
    samples,
    count: samples.length,
    length,
    halfWidth: TRACK_HALF_WIDTH,
    /** Distance of the quarter-lap checkpoints a car must pass before a lap counts. */
    checkpoints: [0.25, 0.5, 0.75].map((f) => f * length),
  };
}

/** The sample nearest (x, y), searching a window around `hint` so it stays O(1) per car. */
export function nearestSample(track, x, y, hint) {
  const n = track.count;
  const window = 60;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % n) + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the hint was stale (a reset, a teleport), fall back to a full scan.
  if (bestD > 400 * 400) {
    for (let i = 0; i < n; i += 1) {
      const s = track.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

/** The point `ahead` units past sample `index`, with its heading. */
export function pointAhead(track, index, ahead) {
  const n = track.count;
  const step = track.length / n;
  const steps = Math.round(ahead / step);
  const i = (((index + steps) % n) + n) % n;
  const s = track.samples[i];
  return { x: s.x, y: s.y, angle: s.angle, index: i };
}

/** How sharply the road turns over the next `ahead` units: 0 on a straight, near 1 in the hairpin. */
export function curvatureAhead(track, index, ahead) {
  const n = track.count;
  const step = track.length / n;
  const steps = Math.max(2, Math.round(ahead / step));
  let maxTurn = 0;
  let prev = track.samples[index].angle;
  for (let k = 1; k <= steps; k += 1) {
    const a = track.samples[(index + k) % n].angle;
    let d = a - prev;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    maxTurn = Math.max(maxTurn, Math.abs(d));
    prev = a;
  }
  return maxTurn;
}

/** Signed sideways offset of (x, y) from the centreline at sample `index` (+ is left of travel). */
export function lateralOffset(track, index, x, y) {
  const s = track.samples[index];
  const dx = x - s.x;
  const dy = y - s.y;
  return -Math.sin(s.angle) * dx + Math.cos(s.angle) * dy;
}
