import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import type { Cue } from "./model";

export type Playback =
  | { mode: "listen"; cue: Cue }
  | { mode: "rehearse"; cues: Cue[]; index: number };

type Props = {
  playback: Playback;
  advance: () => void;
  stop: () => void;
  failed: () => void;
};

// The parent keys this component by mode and cue. Each step owns its audio or timer.
export function LocalPlayback({ playback, advance, stop, failed }: Props) {
  const { t } = useLocale();
  const cue =
    playback.mode === "listen" ? playback.cue : playback.cues[playback.index];
  const [paused, pause] = useState(false);
  const remaining = useRef(cue.millis ?? 0);
  const player = useRef<HTMLAudioElement | null>(null);
  const ended = useEffectEvent(advance);
  const error = useEffectEvent(failed);

  useEffect(() => {
    if (cue.kind !== "line") return;
    const audio = new Audio(
      "/overlay/assets/" + encodeURIComponent(cue.audio ?? ""),
    );
    player.current = audio;
    audio.onended = () => ended();
    audio.onerror = () => error();
    return () => {
      player.current = null;
      audio.onended = null;
      audio.onerror = null;
    };
  }, [cue]);

  useEffect(() => {
    if (paused) return;
    if (cue.kind === "pause") {
      const start = performance.now();
      const timer = window.setTimeout(() => ended(), remaining.current);
      return () => {
        clearTimeout(timer);
        remaining.current = Math.max(
          0,
          remaining.current - (performance.now() - start),
        );
      };
    }
    const audio = player.current;
    if (!audio) return;
    let active = true;
    void audio.play().catch(() => {
      if (active) error();
    });
    return () => {
      active = false;
      audio.pause();
    };
  }, [cue, paused]);

  if (playback.mode === "listen") return null;
  const waiting = cue.kind === "streamer" || cue.kind === "wait";
  return (
    <div className="scene-rehearsal">
      <div className="scene-row">
        <strong>
          {playback.index + 1} / {playback.cues.length} ·{" "}
          {t(paused ? "scenes.paused" : "scenes.local")}
        </strong>
        <Button onClick={waiting ? advance : () => pause(!paused)}>
          {t(waiting || paused ? "scenes.continue" : "scenes.pause")}
        </Button>
        <Button onClick={stop}>{t("scenes.stop")}</Button>
      </div>
      <div role="status">{cue.hint || cue.text || t("scenes." + cue.kind)}</div>
    </div>
  );
}
