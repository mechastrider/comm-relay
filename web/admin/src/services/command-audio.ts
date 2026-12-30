import { silenceScheduled } from "../../../shared/scheduled-audio.js";
import { createAlertScheduler } from "../../../alert/alert-scheduler.js";
import { progressionAlertFromFrame } from "../../../alert/alert-frame.js";
import { safeStoredSoundAssetFilename } from "../../../alert/alert-render.js";
import {
  createAlertAudio,
  stopSpeechStream,
  normalizeAlertSound,
  normalizeAlertVolume,
  scheduleAlertSound,
} from "../../../alert/alert-sound.js";
import { scheduleEffectAudio } from "../../../overlay/effects/sound.js";
import { readPreference } from "../features/studio/preferences";
import { reportPlayback, type WireEvent } from "./live";

export type AudioStatus = "" | "blocked" | "failed";

/** One page-local monitor; no playback is restored from message history. */
export function createCommandAudio(onStatus: (status: AudioStatus) => void) {
  const queue = createAlertScheduler();
  let enabled = false;
  let context: AudioContext | null = null;
  let media: HTMLAudioElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let visibleUntil = 0;

  function stopMedia() {
    if (media) {
      stopSpeechStream(media);
      media.pause();
      media.removeAttribute("src");
      media.load();
      media = null;
    }
  }

  function audioContext() {
    context ??= new AudioContext();
    return context;
  }

  async function unlock() {
    // A user gesture cannot unlock an unavailable API. Report failures
    // on actual playback, not on unrelated navigation and form edits.
    if (!enabled || typeof AudioContext === "undefined") return;
    const current = generation;
    try {
      const ctx = audioContext();
      if (ctx.state === "suspended") await ctx.resume();
      if (enabled && current === generation && ctx.state === "running")
        onStatus("");
    } catch {
      if (enabled && current === generation) onStatus("blocked");
    }
  }

  function play(alert: WireEvent) {
    const filename = safeStoredSoundAssetFilename(alert.sound_file);
    const sound = normalizeAlertSound(alert.sound);
    const volume = normalizeAlertVolume(alert.sound_volume);
    const report = (event: string) => {
      if (alert.streaming && (event === "ended" || event === "failed")) {
        finishAfter(Number(alert.hold_ms) || 0);
      }
      if (alert.job_id && !alert.scene) reportPlayback(event, alert.job_id);
    };
    if (volume <= 0 || (!filename && !sound)) {
      report("failed");
      return;
    }
    const current = generation;
    try {
      const ctx = audioContext();
      if (ctx.state !== "running") {
        report("failed");
        onStatus("blocked");
        return;
      }
      if (filename) {
        const player = createAlertAudio(
          "/overlay/assets/" + encodeURIComponent(filename),
          alert.streaming === true,
        );
        media = player;
        player.onended = () => { if (media === player) report("ended"); };
        player.onerror = () => { if (media === player) report("failed"); };
        player.volume = volume / 100;
        void player
          .play()
          .then(() => {
            if (enabled && current === generation && media === player) {
              report("started");
              onStatus("");
            } else player.pause();
          })
          .catch((error: unknown) => {
            if (!enabled || current !== generation || media !== player) return;
            report("failed");
            stopMedia();
            onStatus(
              error instanceof DOMException && error.name === "NotAllowedError"
                ? "blocked"
                : "failed",
            );
          });
      } else {
        scheduleAlertSound(ctx, sound, volume);
        onStatus("");
      }
    } catch {
      if (enabled && current === generation) onStatus("failed");
    }
  }

  function playEffect(frame: WireEvent) {
    const key = frame.effect;
    if (key !== "effect_fireworks" && key !== "effect_frost") return;
    const duration = frame.duration_ms;
    if (
      typeof duration !== "number" ||
      !Number.isInteger(duration) ||
      duration < 1000 ||
      duration > 120000
    )
      return;
    const volume = Number(readPreference("commRelay.volume." + key, "70"));
    if (!(volume > 0 && volume <= 100)) return;
    try {
      const ctx = audioContext();
      if (ctx.state !== "running") return onStatus("blocked");
      scheduleEffectAudio(ctx, frame, volume);
      onStatus("");
    } catch {
      onStatus("failed");
    }
  }

  function finishAfter(duration: number) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      stopMedia();
      const next = queue.completeVisible();
      if (next) show(next);
    }, duration);
  }

  function show(alert: WireEvent) {
    stopMedia();
    const voice = alert.voice as WireEvent | undefined;

    visibleUntil = Date.now() + Number(alert.duration_ms);
    finishAfter(
      Math.max(Number(alert.duration_ms), Number(voice?.duration_ms) || 0) + (alert.streaming ? 5000 : 0),
    );
    play(voice ? { ...voice, sound_volume: alert.sound_volume } : alert);
  }

  function reset() {
    generation++;
    clearTimeout(timer);
    timer = undefined;
    queue.reset();
    stopMedia();
    const previous = context;
    context = null;
    if (previous) void previous.close().catch(() => undefined);
  }

  return {
    unlock,
    setEnabled(value: boolean) {
      if (enabled === value) return;
      enabled = value;
      reportPlayback(enabled ? "register" : "off");
      if (!enabled) reset();
      onStatus("");
    },
    receive(frame: WireEvent) {
      if (!enabled) return;
      if (frame.type === "ai_dialogue") {
        const next = queue.dialogue(frame.active);
        if (next) show(next);
        return;
      }
      if (frame.type === "scene_hold" || frame.type === "scene_end") {
        generation++;
        clearTimeout(timer);
        queue.reset();
        silenceScheduled(context);
        stopMedia();
        return;
      }
      if (frame.type === "screen_effect") return playEffect(frame);
      if (frame.type === "level_voice") {
        const visible = queue.attachLevelVoice(frame);
        if (visible) {
          stopMedia();
          play({ ...frame, sound_volume: visible.sound_volume });
          const duration = Number(frame.duration_ms);
          if (duration > 0)
            finishAfter(Math.max(visibleUntil - Date.now(), duration));
        }
        return;
      }
      if (frame.type === "ai_message_cancel") {
        const result = queue.cancelAI(frame);
        if (result.stopVoice) stopMedia();
        if (result.canceledVisible) {
          generation++;
          clearTimeout(timer);
          stopMedia();
        }
        if (result.next) show(result.next);
        return;
      }
      const alert =
        frame.type === "alert" ? frame : progressionAlertFromFrame(frame);
      if (!alert) return;
      const next = queue.enqueue(alert);
      if (next) show(next);
    },
    dispose() {
      if (enabled) reportPlayback("off");
      enabled = false;
      reset();
    },
  };
}
