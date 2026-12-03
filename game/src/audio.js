// Sound, synthesised live with WebAudio: one job — the race you can
// hear. Engine hum that rises with speed, a scrape, a drift hiss, a
// lantern chime, countdown beeps and a finish flourish. No audio files.

export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let noiseSrc = null;
  let noiseGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 700;
      engineOsc.connect(filt).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      // Looped noise for drift / scrape.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buf;
      noiseSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noiseSrc.connect(bp).connect(noiseGain).connect(ctx.destination);
      noiseSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur, type = 'sine', vol = 0.2, when = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') void ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (noiseGain) noiseGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    // Called every frame while racing: engine follows speed, noise
    // follows drifting / scraping.
    update(speedNorm, drifting, scraping, boosting) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0.05 + speedNorm * 0.06 + (boosting ? 0.03 : 0), t, 0.1);
      engineOsc.frequency.setTargetAtTime(55 + speedNorm * 165 + (boosting ? 40 : 0), t, 0.08);
      const n = drifting ? 0.10 : scraping > 0.3 ? 0.07 : 0;
      noiseGain.gain.setTargetAtTime(n, t, 0.08);
    },
    idle() {
      if (!ctx) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      noiseGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    chime() {
      beep(880, 0.35, 'sine', 0.16);
      beep(1318, 0.4, 'sine', 0.10, 0.06);
    },
    count(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.12);
    },
    lap() {
      beep(660, 0.18, 'triangle', 0.16);
      beep(990, 0.3, 'triangle', 0.16, 0.12);
    },
    finish() {
      [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.4, 'triangle', 0.18, i * 0.14));
    },
  };
}
