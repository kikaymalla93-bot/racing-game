// Everything the eye sees: the seaside circuit, the four cars, the smoke and sparks,
// and the interface — lap, position, times, speedometer, minimap — kept off the road.
// The camera follows the player's car, north-up, so one screenshot always shows the
// track, the car, the lap, the speed and the finish line.
import { CAR, LAPS, WORLD } from './config.js';
import { createRandom } from './random.js';
import { formatTime, positionOf, standings } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** km/h shown for a world speed: the cars top out near 235 km/h. */
export function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.55);
}

/** Button rectangles for the current screen, in CSS pixels — main.js hit-tests clicks. */
export function buttonRects(screen, w, h) {
  const cx = w / 2;
  if (screen === SCREEN_TITLE) {
    return { start: { x: cx - 130, y: h - 150, w: 260, h: 56 } };
  }
  if (screen === SCREEN_PAUSED) {
    return { resume: { x: cx - 130, y: h / 2 + 30, w: 260, h: 56 } };
  }
  if (screen === SCREEN_OVER) {
    return { again: { x: cx - 130, y: h - 118, w: 260, h: 56 } };
  }
  return {};
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let dpr = 1;
  let decor = null;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  /** Palms, bushes and grandstands, placed once from a fixed seed. */
  function buildDecor(track) {
    const random = createRandom(20261202);
    const palms = [];
    const bushes = [];
    let tries = 0;
    while (palms.length < 46 && tries < 3000) {
      tries += 1;
      const x = 60 + random() * (WORLD.width - 120);
      const y = 60 + random() * (WORLD.height - 120);
      let near = Infinity;
      for (let i = 0; i < track.count; i += 12) {
        const s = track.samples[i];
        near = Math.min(near, Math.hypot(s.x - x, s.y - y));
      }
      if (near > 190) palms.push({ x, y, r: 9 + random() * 7 });
    }
    tries = 0;
    while (bushes.length < 90 && tries < 4000) {
      tries += 1;
      const x = 40 + random() * (WORLD.width - 80);
      const y = 40 + random() * (WORLD.height - 80);
      let near = Infinity;
      for (let i = 0; i < track.count; i += 12) {
        const s = track.samples[i];
        near = Math.min(near, Math.hypot(s.x - x, s.y - y));
      }
      if (near > 130) bushes.push({ x, y, r: 5 + random() * 9 });
    }
    // Kerb zones: where the road bends hard, paint red-and-white teeth on the edges.
    const kerb = new Set();
    for (let i = 0; i < track.count; i += 1) {
      const a0 = track.samples[(i - 8 + track.count) % track.count].angle;
      const a1 = track.samples[(i + 8) % track.count].angle;
      let d = a1 - a0;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(d) > 0.22) kerb.add(i);
    }
    return { palms, bushes, kerb };
  }

  function drawBackground(cam) {
    // Grass, sand on the beach straight's side, and the sea beyond it.
    ctx.fillStyle = '#4d8f4a';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(cam.scale, cam.scale);
    ctx.translate(-cam.x, -cam.y);
    ctx.fillStyle = '#e8d193';
    ctx.fillRect(-200, 1560, WORLD.width + 400, 240);
    ctx.fillStyle = '#2e7fb8';
    ctx.fillRect(-200, 1700, WORLD.width + 400, 200);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let x = -100; x < WORLD.width + 200; x += 260) {
      ctx.beginPath();
      ctx.ellipse(x, 1706, 70, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of decor.bushes) {
      ctx.fillStyle = '#3f7d3c';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTrack(track) {
    const pts = track.samples;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Run-off gravel, then asphalt.
    ctx.beginPath();
    pts.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
    ctx.closePath();
    ctx.strokeStyle = '#c9b18a';
    ctx.lineWidth = (track.halfWidth + 26) * 2;
    ctx.stroke();
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke();
    // Edge lines.
    ctx.strokeStyle = '#f4f6f8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    pts.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
    ctx.closePath();
    ctx.setLineDash([26, 30]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Centre dashes.
    ctx.strokeStyle = 'rgba(244,246,248,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 34]);
    ctx.beginPath();
    pts.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Kerbs on the corners: spaced blocks along the road's edge, red and white.
    for (const i of decor.kerb) {
      if (i % 2 !== 0) continue;
      const s = pts[i];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(s.x + nx * side * (track.halfWidth - 2), s.y + ny * side * (track.halfWidth - 2));
        ctx.rotate(s.angle);
        ctx.fillStyle = (Math.floor(i / 2) % 2 === 0 ? '#e63946' : '#f4f6f8');
        ctx.fillRect(-7, -7, 14, 14);
        ctx.restore();
      }
    }
    // Direction arrows on the straights.
    for (let i = 40; i < track.count; i += 90) {
      const s = pts[i];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-10, -11);
      ctx.lineTo(-10, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Start / finish: a chequered band across the road at sample 0.
    const s0 = pts[0];
    const nx = -Math.sin(s0.angle);
    const ny = Math.cos(s0.angle);
    const dx = Math.cos(s0.angle);
    const dy = Math.sin(s0.angle);
    const cell = 16;
    for (let row = -5; row < 5; row += 1) {
      for (let col = -1; col < 1; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(
          s0.x + nx * row * cell + dx * col * cell - cell / 2,
          s0.y + ny * row * cell + dy * col * cell - cell / 2,
          cell, cell,
        );
      }
    }
    ctx.restore();
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle + car.slip);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 4, CAR.length / 2, CAR.width / 2 + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    const body = car.driver.body;
    ctx.fillStyle = car.driver.dark;
    roundRect(-CAR.length / 2 - 1, -CAR.width / 2 - 1, CAR.length + 2, CAR.width + 2, 8);
    ctx.fill();
    ctx.fillStyle = car.driver.color;
    if (body === 'box') {
      roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
      ctx.fill();
    } else if (body === 'fin') {
      roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 11);
      ctx.fill();
      ctx.fillStyle = car.driver.dark;
      ctx.fillRect(-6, -CAR.width / 2 - 5, 12, 5);
      ctx.fillRect(-6, CAR.width / 2, 12, 5);
    } else {
      // Dart: a pointed nose and a rear wing.
      ctx.beginPath();
      ctx.moveTo(CAR.length / 2 + 4, 0);
      ctx.lineTo(CAR.length / 2 - 12, -CAR.width / 2);
      ctx.lineTo(-CAR.length / 2 + 6, -CAR.width / 2);
      ctx.lineTo(-CAR.length / 2, 0);
      ctx.lineTo(-CAR.length / 2 + 6, CAR.width / 2);
      ctx.lineTo(CAR.length / 2 - 12, CAR.width / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = car.driver.dark;
      ctx.fillRect(-CAR.length / 2 - 3, -CAR.width / 2 - 2, 5, CAR.width + 4);
    }
    // Windshield and roof.
    ctx.fillStyle = 'rgba(20,30,45,0.85)';
    if (body === 'box') ctx.fillRect(2, -CAR.width / 2 + 4, 12, CAR.width - 8);
    else {
      ctx.beginPath();
      ctx.moveTo(10, -7);
      ctx.lineTo(-2, -8);
      ctx.lineTo(-2, 8);
      ctx.lineTo(10, 7);
      ctx.closePath();
      ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#14181f';
    for (const [wx, wy] of [[13, -CAR.width / 2 - 2], [13, CAR.width / 2 - 2], [-13, -CAR.width / 2 - 2], [-13, CAR.width / 2 - 2]]) {
      ctx.fillRect(wx - 6, wy - 3, 12, 6);
    }
    // Number on the roof.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.driver.number), -8, 0);
    ctx.restore();
  }

  function roundRect(x, y, width, height, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function drawMinimap(track, race) {
    const mw = 218;
    const mh = 148;
    const mx = 16;
    const my = h - mh - 16;
    const scale = Math.min(mw / WORLD.width, mh / WORLD.height);
    const ox = mx + (mw - WORLD.width * scale) / 2;
    const oy = my + (mh - WORLD.height * scale) / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(10,18,30,0.72)';
    roundRect(mx - 6, my - 6, mw + 12, mh + 12, 10);
    ctx.fill();
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const px = ox + s.x * scale;
      const py = oy + s.y * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = '#e8edf2';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, car === race.player ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('CORAL COAST', mx + 2, my - 12 + 0);
    ctx.restore();
  }

  function drawSpeedo(car) {
    const cx = w - 108;
    const cy = h - 108;
    const r = 78;
    ctx.save();
    ctx.fillStyle = 'rgba(10,18,30,0.72)';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 12, 0, Math.PI * 2);
    ctx.fill();
    const frac = Math.min(1, Math.abs(car.speed) / CAR.maxSpeed);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.strokeStyle = frac > 0.85 ? '#e63946' : '#ffb703';
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5);
    ctx.stroke();
    const needle = Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * (r - 12), cy + Math.sin(needle) * (r - 12));
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(kmh(car.speed)), cx, cy - 4);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('km/h', cx, cy + 22);
    if (car.offTrack) {
      ctx.fillStyle = '#ffb703';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('OFF TRACK', cx, cy + 42);
    }
    ctx.restore();
  }

  function drawHud(race, screen, bestMs) {
    const player = race.player;
    const pos = positionOf(race, player);
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // Lap and position, top left.
    ctx.fillStyle = 'rgba(10,18,30,0.72)';
    roundRect(14, 14, 208, 86, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap + 1, LAPS)}/${LAPS}`, 28, 46);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = player === race.cars[0] ? '#ffb703' : '#fff';
    ctx.fillText(`P${pos} / ${race.cars.length}`, 28, 76);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('CORAL COAST', 128, 76);
    // Times, top right.
    ctx.fillStyle = 'rgba(10,18,30,0.72)';
    roundRect(w - 232, 14, 218, 86, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    ctx.font = 'bold 18px system-ui, sans-serif';
    const raceMs = Math.round(race.raceTime * 1000);
    ctx.fillText(raceMs === 0 ? '0:00.000' : formatTime(raceMs), w - 28, 42);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(`LAST  ${formatTime(player.lastLapMs)}`, w - 28, 64);
    ctx.fillText(`BEST  ${formatTime(player.bestLapMs || bestMs)}`, w - 28, 84);
    ctx.textAlign = 'left';
    drawMinimap(race.track, race);
    drawSpeedo(player);
    // Centre flash messages: GO, FINAL LAP, FINISH.
    if (race.message && race.messageTime < 2.2 && (race.phase === 'racing' || race.phase === 'finished' || race.phase === 'countdown')) {
      const alpha = race.messageTime > 1.6 ? Math.max(0, (2.2 - race.messageTime) / 0.6) : 1;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 18;
      ctx.fillText(race.message, w / 2, h * 0.3);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
    if (player.wrongWay && race.phase === 'racing') {
      ctx.fillStyle = '#e63946';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WRONG WAY!', w / 2, h * 0.38);
    }
    ctx.restore();
  }

  function drawCountdownLights(race) {
    const step = race.countdownStep;
    ctx.save();
    ctx.translate(w / 2, h * 0.32);
    for (let i = 0; i < 3; i += 1) {
      const lit = step >= 0 && step <= 2 && i <= 2 - step;
      ctx.fillStyle = 'rgba(10,18,30,0.8)';
      ctx.beginPath();
      ctx.arc(-90 + i * 90, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? '#e63946' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(-90 + i * 90, 0, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    if (step >= 3) {
      ctx.fillStyle = '#2ec4b6';
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GO!', 0, 110);
    }
    ctx.restore();
  }

  function panel(x, y, width, height) {
    ctx.fillStyle = 'rgba(8,16,28,0.86)';
    roundRect(x, y, width, height, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function button(rect, label, hot) {
    ctx.fillStyle = hot ? '#ffcf3d' : '#ffb703';
    roundRect(rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fill();
    ctx.fillStyle = '#1c1400';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  function drawTitle(race, bestMs) {
    ctx.save();
    ctx.fillStyle = 'rgba(6,12,22,0.55)';
    ctx.fillRect(0, 0, w, h);
    const pw = Math.min(720, w - 48);
    const px = (w - pw) / 2;
    const py = Math.max(40, h * 0.12);
    panel(px, py, pw, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb703';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText('CORAL COAST GP', w / 2, py + 62);
    ctx.fillStyle = '#fff';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Three laps around the seaside circuit. Beat Bima, Laras and Gilang.', w / 2, py + 96);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '16px system-ui, sans-serif';
    const lines = [
      'DRIVE   W / ↑ or hold the mouse — steer with A D / ← → or the pointer',
      'BRAKE   S / ↓ before the hairpin — the red kerbs mean slow down',
      'GRASS   is slow: stay on the asphalt, and mind the wall on the sweepers',
      'PAUSE   P or Esc      MUTE   M',
    ];
    lines.forEach((line, i) => ctx.fillText(line, w / 2, py + 140 + i * 30));
    if (bestMs) {
      ctx.fillStyle = '#2ec4b6';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(`Your best lap: ${formatTime(bestMs)}`, w / 2, py + 140 + 4 * 30 + 6);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('3 laps  •  4 cars  •  first across the chequered line wins', w / 2, py + 300);
    button(buttonRects(SCREEN_TITLE, w, h).start, 'START RACE', false);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(6,12,22,0.6)';
    ctx.fillRect(0, 0, w, h);
    const pw = 460;
    const px = (w - pw) / 2;
    const py = h / 2 - 150;
    panel(px, py, pw, 240);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('PAUSED', w / 2, py + 58);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('W / ↑ throttle    S / ↓ brake    A D / ← → steer', w / 2, py + 104);
    ctx.fillText('Hold the mouse to drive — steer with the pointer', w / 2, py + 132);
    ctx.fillText('P / Esc resume      M mute', w / 2, py + 160);
    button(buttonRects(SCREEN_PAUSED, w, h).resume, 'RESUME', false);
    ctx.restore();
  }

  function drawResults(race, bestMs) {
    ctx.save();
    ctx.fillStyle = 'rgba(6,12,22,0.6)';
    ctx.fillRect(0, 0, w, h);
    const pw = Math.min(560, w - 48);
    const px = (w - pw) / 2;
    const py = Math.max(36, h * 0.1);
    panel(px, py, pw, 350);
    ctx.textAlign = 'center';
    const playerPos = positionOf(race, race.player);
    ctx.fillStyle = playerPos === 1 ? '#ffb703' : '#fff';
    ctx.font = 'bold 38px system-ui, sans-serif';
    ctx.fillText(playerPos === 1 ? 'YOU WIN THE COAST!' : `P${playerPos} — RACE OVER`, w / 2, py + 56);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(`Your best lap: ${formatTime(race.player.bestLapMs || bestMs)}`, w / 2, py + 86);
    const rows = standings(race);
    ctx.textAlign = 'left';
    rows.forEach((car, i) => {
      const y = py + 122 + i * 38;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.02)';
      ctx.fillRect(px + 18, y - 24, pw - 36, 32);
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(px + 42, y - 8, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(`${i + 1}.  ${car.driver.name}  #${car.driver.number}`, px + 62, y);
      ctx.textAlign = 'right';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      const gap = car.finished
        ? i === 0 ? formatTime(Math.round(car.finishTime * 1000)) : `+${((car.finishTime - rows[0].finishTime)).toFixed(1)}s`
        : `LAP ${car.lap + 1}`;
      ctx.fillText(gap, px + pw - 34, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Press Space or click RACE AGAIN for another three laps', w / 2, py + 322);
    button(buttonRects(SCREEN_OVER, w, h).again, 'RACE AGAIN', false);
    ctx.restore();
  }

  return {
    get width() {
      return w;
    },
    get height() {
      return h;
    },
    /** Paint everything for `race` on `screen`, with `bestMs` the stored best lap. */
    draw(race, screen, bestMs) {
      if (!decor) decor = buildDecor(race.track);
      const player = race.player;
      const scale = Math.max(0.45, Math.min(1.15, Math.min(w / 1150, h / 780)));
      const cam = { x: player.x, y: player.y, scale };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBackground(cam);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(scale, scale);
      ctx.translate(-cam.x, -cam.y);
      drawTrack(race.track);
      // Skid marks.
      for (const s of race.skids) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.fillStyle = `rgba(15,15,18,${0.5 * s.life})`;
        ctx.fillRect(-16, -9, 32, 4);
        ctx.fillRect(-16, 5, 32, 4);
        ctx.restore();
      }
      // Smoke puffs.
      for (const p of race.smoke) {
        ctx.fillStyle = `rgba(230,230,230,${0.35 * p.life})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      const ordered = [...race.cars].sort((a, b) => a.y - b.y);
      for (const car of ordered) drawCar(car);
      // Sparks.
      for (const p of race.sparks) {
        ctx.strokeStyle = `rgba(255,200,60,${p.life * 2.4})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      }
      ctx.restore();

      if (screen === SCREEN_TITLE) {
        drawHud(race, screen, bestMs);
        drawTitle(race, bestMs);
      } else if (screen === SCREEN_PAUSED) {
        drawHud(race, screen, bestMs);
        drawPaused();
      } else if (screen === SCREEN_OVER) {
        drawHud(race, screen, bestMs);
        drawResults(race, bestMs);
      } else {
        drawHud(race, screen, bestMs);
        if (race.phase === 'countdown') drawCountdownLights(race);
      }
    },
  };
}
