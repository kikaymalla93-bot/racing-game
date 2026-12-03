// Keyboard and mouse, both: arrows or WASD to drive, Space or a click to start,
// P or Escape to pause, M to mute. Holding the mouse drives too — press to go,
// steer by where the pointer sits left or right of the car's nose.
import { CAR } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let pointerDown = false;
  let pointerX = 0;
  let pointerY = 0;
  let click = null;

  function keyOf(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    const key = keyOf(event);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'Enter') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'Escape') actions |= ACTION_PAUSE;
    if (key === 'm') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => keys.delete(keyOf(event)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    pointerDown = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    click = { x: event.clientX, y: event.clientY };
  });
  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });
  window.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
  });

  function held(...names) {
    return names.some((n) => keys.has(n));
  }

  return {
    /** The player's pedals and wheel this frame, from keys or from the held mouse. */
    drive() {
      let throttle = 0;
      let brake = 0;
      let steer = 0;
      if (held('ArrowUp', 'w')) throttle = 1;
      if (held('ArrowDown', 's')) brake = 1;
      if (held('ArrowLeft', 'a')) steer -= 1;
      if (held('ArrowRight', 'd')) steer += 1;
      if (pointerDown) {
        throttle = 1;
        const half = window.innerWidth / 2;
        const off = (pointerX - half) / half;
        if (Math.abs(off) > 0.12) steer = Math.max(-1, Math.min(1, off * 1.6));
      }
      return { throttle, brake, steer };
    },
    /** One-shot actions since the last read (start, pause, mute). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click, if any, in CSS pixels — consumed on read. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    /** Where the pointer is now, for hover hints. */
    pointer() {
      return { x: pointerX, y: pointerY, down: pointerDown };
    },
    /** True while the player holds the mouse down anywhere. */
    get mouseDown() {
      return pointerDown;
    },
  };
}
