// The rival drivers — and the screenshot autopilot, which is just one more of them.
// Each follows the racing line: a point ahead on the centreline, at a speed the corners
// ahead allow. They brake early for the hairpin, run wide on the sweepers, and a car
// far behind gets a whisper of extra pace so the field stays close for a whole race.
import { angleDiff } from './car.js';
import { pointAhead } from './track.js';

/** Total heading change, in radians, over the next `ahead` units of road. */
function totalTurnAhead(track, index, ahead) {
  const n = track.count;
  const step = track.length / n;
  const steps = Math.max(2, Math.round(ahead / step));
  let total = 0;
  let prev = track.samples[index].angle;
  for (let k = 1; k <= steps; k += 1) {
    const a = track.samples[(index + k) % n].angle;
    total += Math.abs(angleDiff(a, prev));
    prev = a;
  }
  return total;
}

/** Drive `car` for one step; `others` are the cars it must not ram. */
export function driveAi(car, track, others, playerProgress, dt) {
  const skill = car.driver.skill;
  const speed = Math.abs(car.speed);
  // Corners ahead set the speed: sum the road's turn over the next stretch, so the
  // hairpin is taken at a crawl and the sweepers at full chat.
  const turn = totalTurnAhead(track, car.sample, 220);
  let targetSpeed = 430 * Math.max(0.26, Math.min(1, 1 - turn * 0.85)) * skill;
  const lookahead = 60 + speed * 0.4 + (targetSpeed > 350 ? 60 : 0);
  const target = pointAhead(track, car.sample, lookahead);
  // A personal line: each driver holds a slightly different offset from the centre.
  const lineOffset = (car.driver.number % 3 - 1) * 26;
  const tx = target.x - Math.sin(target.angle) * lineOffset;
  const ty = target.y + Math.cos(target.angle) * lineOffset;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  let steer = angleDiff(wantAngle, car.angle) * 2.4;

  // Overtake: a car right ahead on my line gets passed on the freer side.
  for (const other of others) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = Math.cos(car.angle) * dx + Math.sin(car.angle) * dy;
    const side = -Math.sin(car.angle) * dx + Math.cos(car.angle) * dy;
    if (ahead > 0 && ahead < 85 && Math.abs(side) < 46) {
      steer += side > 0 ? -0.9 : 0.9;
    }
  }
  steer = Math.max(-1, Math.min(1, steer));

  // Corners ahead set the speed: the hairpin's bite slows everyone to a crawl.
  // Rubber band: a car a long way behind the player finds a little extra pace.
  const gap = playerProgress - car.totalProgress;
  if (gap > 700) targetSpeed *= 1.06;
  else if (gap < -700) targetSpeed *= 0.95;
  targetSpeed = Math.min(targetSpeed, 430 * skill);

  let throttle = 0;
  let brake = 0;
  if (car.speed < targetSpeed) throttle = 1;
  else if (car.speed > targetSpeed + 12) brake = 1;

  // Never reverse into a wall: if the nose is far off the line, ease off and steer home.
  if (Math.abs(car.speed) < 5 && Math.abs(steer) > 0.9) throttle = 0.4;

  return { throttle, brake, steer };
}
