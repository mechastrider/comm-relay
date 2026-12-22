import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocale } from "../../app/locale";
import { IconButton } from "../../components/Button";
import type { Cue } from "./model";

export type Playback =
  | { mode: "listen"; cue: Cue }
  | { mode: "rehearse"; cues: Cue[]; index: number };

type Props = {
  playback: Playback;
  advance: () => void;
  seek: (index: number) => void;
  stop: () => void;
  failed: () => void;
};

// Remount just the player on seek. The toolbar keeps its focus and pause state.
function CuePlayer({
  cue,
  paused,
  advance,
  failed,
}: Pick<Props, "advance" | "failed"> & { cue: Cue; paused: boolean }) {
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

  return null;
}

const icons = {
  previousStep: "M5 4h2v16H5z M19 4v16L8 12z",
  pause: "M5 4h5v16H5z M14 4h5v16h-5z",
  continue: "M6 3v18l14-9z",
  nextStep: "M17 4h2v16h-2z M5 4v16l11-8z",
  stop: "M5 5h14v14H5z",
};

export function LocalPlayback({
  playback,
  advance,
  seek,
  stop,
  failed,
}: Props) {
  const { t } = useLocale();
  const [paused, pause] = useState(false);
  if (playback.mode === "listen")
    return (
      <CuePlayer
        key={playback.cue.id}
        cue={playback.cue}
        paused={false}
        advance={advance}
        failed={failed}
      />
    );

  const { index, cues } = playback;
  const cue = cues[index];
  const waiting = cue.kind === "streamer" || cue.kind === "wait";

  function control(
    action: keyof typeof icons,
    run: () => void,
    disabled = false,
  ) {
    const label = t("scenes." + action);
    return (
      <IconButton
        className="has-tooltip"
        type="button"
        aria-label={label}
        aria-disabled={disabled}
        onClick={disabled ? undefined : run}
      >
        <svg
          className="icon-btn__icon"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d={icons[action]} />
        </svg>
        <span className="ui-tooltip" role="tooltip">
          {label}
        </span>
      </IconButton>
    );
  }
  return (
    <div className="scene-rehearsal">
      <CuePlayer
        key={cue.id}
        cue={cue}
        paused={paused}
        advance={advance}
        failed={failed}
      />
      <div className="scene-row">
        <strong>
          {index + 1} / {cues.length}
          <span> · {t(paused ? "scenes.paused" : "scenes.local")}</span>
        </strong>
        <div
          className="scene-transport"
          role="group"
          aria-label={t("scenes.local")}
        >
          {control("previousStep", () => seek(index - 1), index === 0)}
          {control(paused || waiting ? "continue" : "pause", () => {
            if (waiting) {
              pause(false);
              advance();
            } else pause(!paused);
          })}
          {control(
            "nextStep",
            () => seek(index + 1),
            index === cues.length - 1,
          )}
          {control("stop", stop)}
        </div>
      </div>
      <div role="status">{cue.hint || cue.text || t("scenes." + cue.kind)}</div>
    </div>
  );
}
