import { trackSource } from "../shared/scheduled-audio.js";
import { safeStoredSoundAssetFilename } from "./alert-render.js";

const ALERT_SOUND_TYPES = new Set(["chime", "ping", "soft", "alert", "achievement"]);

let activeCustomAlertAudio = null;

function playTone(ctx, start, options) {
  const peak = options.peak * (options.volumeScale || 1);
  const duration = options.duration;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = options.wave || "sine";
  osc.frequency.setValueAtTime(options.freq, start);
  if (options.freqEnd) {
    osc.frequency.exponentialRampToValueAtTime(options.freqEnd, start + duration);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  trackSource(ctx, osc);
  osc.stop(start + duration + 0.02);
}

export function normalizeAlertVolume(raw) {
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return 70;
  }
  return Math.min(100, Math.max(0, value));
}

export function playAlertTone(ctx, soundType, start, volumePercent) {
  const peak = 0.18;
  const volumeScale = normalizeAlertVolume(volumePercent) / 100;

  if (!volumeScale) return;
  if (soundType === "achievement") {
    [523, 659, 784].forEach((freq, index) => playTone(ctx, start + index * 0.095,
      {freq, duration: 0.19, peak: peak * 0.7, volumeScale}));
    return;
  }
  if (soundType === "ping") {
    playTone(ctx, start, { freq: 1200, duration: 0.1, peak: peak, volumeScale });
    return;
  }

  if (soundType === "soft") {
    playTone(ctx, start, { freq: 440, duration: 0.16, peak: peak * 0.7, wave: "triangle", volumeScale });
    return;
  }

  if (soundType === "alert") {
    playTone(ctx, start, { freq: 880, duration: 0.08, peak: peak, volumeScale });
    playTone(ctx, start + 0.1, { freq: 880, duration: 0.08, peak: peak, volumeScale });
    return;
  }

  playTone(ctx, start, {
    freq: 880,
    freqEnd: 660,
    duration: 0.14,
    peak: peak,
    volumeScale,
  });
}

export function normalizeAlertSound(raw) {
  if (typeof raw === "string" && ALERT_SOUND_TYPES.has(raw)) {
    return raw;
  }
  return "";
}

export function ensureAudioContext(existing) {
  if (existing && existing.state === "running") {
    return Promise.resolve(existing);
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) {
    return Promise.reject(new Error("Web Audio not supported"));
  }
  const ctx = existing || new Ctx();
  if (ctx.state === "suspended") {
    return ctx.resume().then(function () {
      return ctx;
    });
  }
  return Promise.resolve(ctx);
}

export function scheduleAlertSound(ctx, soundType, volumePercent) {
  const normalized = normalizeAlertSound(soundType);
  if (!normalized || !ctx) {
    return;
  }
  playAlertTone(ctx, normalized, ctx.currentTime, volumePercent);
}

// Native HTTP media playback can wait for tens of kilobytes even when the
// server has a playable prefix. Feed MP3 frames directly where supported.
const activeStreams = new WeakMap();

export function stopSpeechStream(audio) {
  activeStreams.get(audio)?.();
}

/** @param {string} url
 * @param {boolean} [streaming]
 * @param {ReadableStream<Uint8Array>} [sample] Private audio from a paid diagnostic.
 */
export function createAlertAudio(url, streaming = false, sample) {
  if (!streaming || !globalThis.MediaSource?.isTypeSupported("audio/mpeg")) {
    return new Audio(url);
  }
  const audio = new Audio();
  const source = new MediaSource();
  // Playback only. Revoke the MediaSource URL on stop, EOF or failure.
  // eslint-disable-next-line no-restricted-syntax
  const objectURL = URL.createObjectURL(source);
  const controller = new AbortController();
  const signal = controller.signal;
  const release = () => {
    if (signal.aborted) return;
    controller.abort();
    URL.revokeObjectURL(objectURL);
    activeStreams.delete(audio);
  };
  activeStreams.set(audio, release);
  audio.addEventListener("ended", release, {once: true});
  audio.addEventListener("error", release, {once: true});
  source.addEventListener("sourceopen", async () => {
    try {
      const buffer = source.addSourceBuffer("audio/mpeg");
      const response = sample ? new Response(sample) : await fetch(url, {signal});
      if (!response.ok || !response.body) throw new Error("Missing speech audio");
      const reader = response.body.getReader();
      while (!signal.aborted) {
        const {value, done} = await reader.read();
        if (done) break;
        await new Promise((resolve, reject) => {
          const abort = () => reject(signal.reason);
          signal.addEventListener("abort", abort, {once: true});
          buffer.addEventListener("updateend", () => {
            signal.removeEventListener("abort", abort);
            resolve();
          }, {once: true});
          buffer.appendBuffer(value);
        });
      }
      if (!signal.aborted) source.endOfStream();
    } catch {
      if (!signal.aborted) {
        audio.pause();
        audio.dispatchEvent(new Event("error"));
      }
    }
  }, { once: true, signal });
  audio.src = objectURL;
  return audio;
}

export function stopCustomAlertSound() {
  if (!activeCustomAlertAudio) {
    return;
  }
  try {
    stopSpeechStream(activeCustomAlertAudio);
    activeCustomAlertAudio.pause();
    activeCustomAlertAudio.currentTime = 0;
  } catch {
    /* ignore */
  }
  activeCustomAlertAudio = null;
}

export function playCustomAlertSound(url, volumePercent,report, streaming = false) {
  stopCustomAlertSound();
  const audio = createAlertAudio(url, streaming);
  activeCustomAlertAudio = audio;
  audio.volume = normalizeAlertVolume(volumePercent) / 100;
  if(report){
 audio.addEventListener("playing",()=>report("started"),{once:true});
 audio.addEventListener("ended",()=>report("ended"),{once:true});
 audio.addEventListener("error",()=>report("failed"),{once:true});
 }
 const playPromise = audio.play();
  playPromise.catch(function () {
    stopSpeechStream(audio);
    if (activeCustomAlertAudio === audio) {
      activeCustomAlertAudio = null;
    }
  });
  audio.addEventListener(
    "ended",
    function () {
      if (activeCustomAlertAudio === audio) {
        activeCustomAlertAudio = null;
      }
    },
    { once: true }
  );
  return playPromise;
}

export function playAlertAudio(ctx, alert, overlayAssetURL,report) {
  const soundFile = safeStoredSoundAssetFilename(alert && alert.sound_file);
  const volume = normalizeAlertVolume(alert && alert.sound_volume);
  if (soundFile && typeof overlayAssetURL === "function") {
    return playCustomAlertSound(overlayAssetURL(soundFile), volume,report, alert.streaming);
  }
  const builtIn = normalizeAlertSound(alert && alert.sound);
  if (!builtIn) {
    return Promise.resolve();
  }
  scheduleAlertSound(ctx, builtIn, volume);
  return Promise.resolve();
}
