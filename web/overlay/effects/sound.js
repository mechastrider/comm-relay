let context;

// Generate a short, bounded cue for the first burst or the spreading frost.
export async function playEffectAudio(kind, volume, span) {
  if (!(volume > 0 && volume <= 100) || !window.AudioContext) return;
  context ??= new AudioContext();
  if (context.state !== "running") {
    const started = performance.now();
    try { await context.resume(); } catch { return; }
    if (performance.now() - started > 150) return;
  }
  const now = context.currentTime;
  const level = volume / 100;
  const fireworks = kind === "fireworks";
  if (fireworks) {
    const whistle = context.createOscillator();
    const envelope = context.createGain();
    whistle.frequency.setValueAtTime(420, now);
    whistle.frequency.exponentialRampToValueAtTime(1500, now + span);
    envelope.gain.setValueAtTime(0.035 * level, now);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + span);
    whistle.connect(envelope).connect(context.destination);
    whistle.start(now);
    whistle.stop(now + span);
  }
  const length = fireworks ? 0.32 : span;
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
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.connect(context.destination);
  noise.start(now + (fireworks ? span : 0));
}
