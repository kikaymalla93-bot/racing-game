// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and results.
//
// ?seed=N fixes the race. ?shot=start|race|corner|finish (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRace, resetRace, startCountdown, stepRace } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { buttonRects, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, readBest());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastBeepStep = -1;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    resetRace(race);
    startCountdown(race);
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Lights out in three, two, one. Three laps of the Coral Coast.');
  }

  function finishRace() {
    screen = SCREEN_OVER;
    if (race.player.bestLapMs > 0 && (best === 0 || race.player.bestLapMs < best)) {
      best = race.player.bestLapMs;
      saveBest(best);
    }
    audio.finishFanfare();
    announce(`Race over. You finished ${race.results.indexOf(race.player) + 1} of ${race.cars.length}.`);
  }

  function inRect(point, rect) {
    return point && rect && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
  }

  function handleClicks() {
    const click = input.takeClick();
    if (!click) return;
    audio.unlock();
    const rects = buttonRects(screen, renderer.width, renderer.height);
    if (screen === SCREEN_TITLE && inRect(click, rects.start)) startRace();
    else if (screen === SCREEN_PAUSED && inRect(click, rects.resume)) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    } else if (screen === SCREEN_OVER && inRect(click, rects.again)) startRace();
    else if (screen === SCREEN_TITLE) startRace();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (race.phase === 'countdown') {
      stepRace(race, { throttle: 0, brake: 0, steer: 0 });
      if (race.countdownStep !== lastBeepStep) {
        lastBeepStep = race.countdownStep;
        audio.countdownBeep(race.countdownStep >= 3);
      }
      return;
    }
    stepRace(race, input.drive());
    if (race.phase === 'finished') finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleClicks();
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const player = race.player;
    audio.update(Math.min(1, Math.abs(player.speed) / 430), player.drifting, race.phase === 'racing');
    renderer.draw(race, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals lap unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Coral Coast GP. Press Space or click to start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
