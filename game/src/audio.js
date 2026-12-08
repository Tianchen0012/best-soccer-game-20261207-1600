// Synthesised sound: no audio files, every effect is built from oscillators and filtered
// noise in the browser. The context is created on the first user gesture, so the page never
// asks for sound before the player has touched it.

export function createAudio() {
  let context = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  /** A short tone that slides from `from` to `to` Hz over `seconds`. */
  function tone(from, to, seconds, type, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const start = ctx.currentTime + when;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  /** A burst of filtered noise, `seconds` long, for kicks and crowd swells. */
  function noise(seconds, filterHz, gainValue, when = 0, sweepTo = null) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const start = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterHz, start);
    if (sweepTo !== null) filter.frequency.exponentialRampToValueAtTime(sweepTo, start + seconds);
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start);
    source.stop(start + seconds + 0.02);
  }

  return {
    /** Call from any user gesture so the context is allowed to start. */
    unlock() {
      ensure();
    },
    muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (muted && cheerNodes) {
        try {
          cheerNodes.gain.gain.setTargetAtTime(0, context.currentTime, 0.05);
        } catch {
          // The cheer already faded: nothing to silence.
        }
        cheerNodes = null;
      }
      return muted;
    },
    /** A boot kick: low thump with a little click on top. */
    kick(power = 0.5) {
      tone(150, 55, 0.12, 'sine', 0.25 + 0.35 * power);
      noise(0.05, 2400, 0.1);
    },
    /** A short referee peep. */
    whistlePeep() {
      tone(2350, 2350, 0.16, 'square', 0.06);
      tone(2350, 2350, 0.16, 'square', 0.06, 0.2);
    },
    /** The full-time whistle: three peeps, the last one long. */
    whistleFullTime() {
      tone(2350, 2350, 0.14, 'square', 0.07);
      tone(2350, 2350, 0.14, 'square', 0.07, 0.18);
      tone(2350, 2250, 0.55, 'square', 0.08, 0.36);
    },
    /** A goal: the crowd rises, holds, and falls away over about three seconds. */
    cheer() {
      const ctx = ensure();
      if (!ctx || muted) return;
      const start = ctx.currentTime;
      const length = Math.floor(ctx.sampleRate * 3);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.5;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.35);
      gain.gain.setValueAtTime(0.22, start + 1.2);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 3);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(start);
      source.stop(start + 3.1);
      cheerNodes = { gain };
    },
    /** The soft tick of a pass leaving a boot. */
    pass() {
      tone(320, 180, 0.07, 'triangle', 0.12);
    },
  };
}
