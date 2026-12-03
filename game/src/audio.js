// Every sound is synthesised with WebAudio — no audio files, no network.
// An engine hum that rises with speed, a skid hiss, countdown beeps and a finish fanfare.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      // Skid: a looped noise buffer through a bandpass, silent until a drift opens it.
      const len = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1400;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      noise.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function resume() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function beep(freq, when, dur, vol = 0.18) {
    const c = ensure();
    if (!c || muted) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, c.currentTime + when);
      gain.gain.linearRampToValueAtTime(vol, c.currentTime + when + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + when + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(c.currentTime + when);
      osc.stop(c.currentTime + when + dur + 0.05);
    } catch {
      // A silent game is still a game.
    }
  }

  return {
    /** Call from any user gesture so the browser lets sound start. */
    unlock: resume,
    /** Engine and skid follow the player's speed and drift, every frame. */
    update(speed01, drifting, racing) {
      const c = ensure();
      if (!c || muted || !engineOsc || !engineGain) return;
      try {
        const target = racing ? 0.05 + speed01 * 0.075 : 0;
        engineGain.gain.setTargetAtTime(target, c.currentTime, 0.08);
        const f = 55 + speed01 * 165;
        engineOsc.frequency.setTargetAtTime(f, c.currentTime, 0.05);
        engineOsc2.frequency.setTargetAtTime(f * 1.5, c.currentTime, 0.05);
        if (skidGain) skidGain.gain.setTargetAtTime(drifting && racing ? 0.09 : 0, c.currentTime, 0.05);
      } catch {
        // Ignore audio errors mid-race.
      }
    },
    countdownBeep(final) {
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, final ? 0.22 : 0.16);
    },
    finishFanfare() {
      [523, 659, 784, 1046].forEach((f, i) => beep(f, i * 0.13, 0.4, 0.2));
    },
    toggleMute() {
      muted = !muted;
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      return muted;
    },
  };
}
