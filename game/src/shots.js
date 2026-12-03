// The screenshot scenes behind ?shot=start|race|corner|finish. Each one plays the real
// rules forward from a fresh race for a fixed number of steps, the player's car steered
// by the same AI that drives the rivals, so the frame is what a short race really looks
// like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { resetRace, startCountdown, stepRace } from './race.js';
import { driveAi } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const RACE_SECONDS = 16;
const CORNER_SECONDS = 34;
const FINISH_LIMIT_SECONDS = 300;

/** Run `seconds` of racing with the AI driving every car, the player included. */
function simulate(race, seconds) {
  startCountdown(race);
  const total = Math.round(seconds / STEP);
  for (let i = 0; i < total; i += 1) {
    if (race.phase === 'finished') break;
    const drive = driveAi(race.player, race.track, race.cars, race.player.totalProgress, STEP);
    stepRace(race, drive, STEP);
  }
}

/**
 * Set `race` to the named scene (start, race, corner or finish; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, race) {
  resetRace(race);
  if (name !== 'race' && name !== 'corner' && name !== 'finish') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) stepRace(race, { throttle: 0, brake: 0, steer: 0 }, STEP);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'race') {
    simulate(race, RACE_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'corner') {
    simulate(race, CORNER_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  simulate(race, FINISH_LIMIT_SECONDS);
  return { screen: race.phase === 'finished' ? SCREEN_OVER : SCREEN_PLAY };
}
