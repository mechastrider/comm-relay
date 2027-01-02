import { trackSource, silenceScheduled } from "../../shared/scheduled-audio.js";

let context;
let generation = 0;
export function stopEffectAudio() {
  generation++;
  silenceScheduled(context);
}

// Studio supplies a context unlocked by the operator's Play gesture.
export function effectAudio(volume, preview) {
  if (!(volume > 0 && volume <= 100)) {
    preview?.report("muted");
    return () => {};
  }
  let audio;
  let resuming;
  const current = generation;
  try {
    audio = preview ? preview.context : (context ??= new AudioContext());
    if (!audio) throw new Error("Audio unavailable");
    if (audio.state === "suspended") resuming = audio.resume().catch(() => {});
  } catch {
    preview?.report("blocked");
    return () => {};
  }
  return async (kind, span) => {
    if (resuming && audio.state === "suspended") {
      preview?.report("blocked");
      const started = performance.now();
      await resuming;
      if (performance.now() - started > 100) return;
    }
    if (generation !== current) return;
    if (audio.state !== "running") {
      preview?.report("blocked");
      return;
    }
    playCue(audio, kind, volume / 100, span);
    preview?.report("playing");
  };
}

function playCue(context, kind, level, span, now = context.currentTime) {
  if (kind === "whistle") {
    const whistle = context.createOscillator();
    const envelope = context.createGain();
    whistle.frequency.setValueAtTime(420, now);
    whistle.frequency.exponentialRampToValueAtTime(1500, now + span);
    envelope.gain.setValueAtTime(0.035 * level, now);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + span);
    whistle.connect(envelope).connect(context.destination);
    whistle.start(now);
    trackSource(context, whistle);
    whistle.stop(now + span);
    return;
  }
  playNoise(context, noiseBuffer(context, kind, level, span), now);
}

function noiseBuffer(context, kind, level, span) {
  const fireworks = kind === "burst";
  const length = fireworks ? 0.24 : span;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate);
  const samples = buffer.getChannelData(0);
  let crack = 0;
  for (let i = 0; i < samples.length; i++) {
    const progress = i / samples.length;
    crack *= 0.975;
    if (Math.random() < 36 / context.sampleRate) crack = Math.random() * Math.sin(Math.PI * progress);
    const amplitude = fireworks ? 0.42 * Math.exp(-7 * progress) : 0.26 * crack;
    samples[i] = (2 * Math.random() - 1) * amplitude * level;
  }
  return buffer;
}

function playNoise(context, buffer, now) {
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.connect(context.destination);
  noise.start(now);
  trackSource(context, noise);
}

export const launchFraction = 0.24;
export const frostSpan = durationMs => Math.min(1.3, durationMs / 2500);

// Only timing is seeded. Each renderer still generates its own artwork.
export function fireworkSchedule(density, durationMs, seed) {
  let state = Number.isSafeInteger(seed) ? seed : Math.random() * 0x100000000;
  function between(min, max) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return min + state / 0x100000000 * (max - min);
  }
  const seconds = durationMs / 1000;
  const count = Math.max(1, Math.round(Math.max(2, seconds) * density));
  const typicalSpan = Math.min(0.55, 2.2 / seconds);
  return Array.from({ length: count }, (_, i) => {
    const slot = i === 0 || i === count - 1 ? i : i + between(-0.44, 0.44);
    const start = slot / Math.max(1, count - 1) * (1 - typicalSpan);
    const span = i === count - 1 ? 1 - start : Math.min(1 - start, typicalSpan * between(0.72, 1.22));
    return {start, span};
  });
}

// Web Audio keeps time even when the desktop window is in the background.
export function scheduleEffectAudio(context, event, volume) {
  const now = context.currentTime;
  const duration = event.duration_ms;
  const level = volume / 100;
  if (event.effect === "effect_frost") {
    playCue(context, "frost", level, frostSpan(duration), now);
    return;
  }
  const pct = event.effect_density_pct;
  const density = Number.isInteger(pct) && pct >= 10 && pct <= 300 ? pct / 100 : 1;
  // Share one sample across up to 360 scheduled pops.
  const burst = noiseBuffer(context, "burst", level, 0);
  for (const {start, span} of fireworkSchedule(density, duration, event.timing_seed)) {
    const launch = now + start * duration / 1000;
    const rise = launchFraction * span * duration / 1000;
    playCue(context, "whistle", level, rise, launch);
    playNoise(context, burst, launch + rise);
  }
}
