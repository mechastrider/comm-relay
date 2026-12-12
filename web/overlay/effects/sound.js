let context;

// Studio supplies a context unlocked by the operator's Play gesture.
export function effectAudio(volume, preview) {
  if (!(volume > 0 && volume <= 100)) {
    preview?.report("muted");
    return () => {};
  }
  let audio;
  let resuming;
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
    if (audio.state !== "running") {
      preview?.report("blocked");
      return;
    }
    playCue(audio, kind, volume / 100, span);
    preview?.report("playing");
  };
}

function playCue(context, kind, level, span) {
  const now = context.currentTime;
  if (kind === "whistle") {
    const whistle = context.createOscillator();
    const envelope = context.createGain();
    whistle.frequency.setValueAtTime(420, now);
    whistle.frequency.exponentialRampToValueAtTime(1500, now + span);
    envelope.gain.setValueAtTime(0.035 * level, now);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + span);
    whistle.connect(envelope).connect(context.destination);
    whistle.start(now);
    whistle.stop(now + span);
    return;
  }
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
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.connect(context.destination);
  noise.start(now);
}
