import { useEffect, useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import type { Cue } from "./model";

export function Rehearsal({ cues, close }: { cues: Cue[]; close: () => void }) {
  const { t } = useLocale();
  const [index, step] = useState(0);
  const [failed, fail] = useState(false);
  const cue = cues[index];
  useEffect(() => {
    if (!cue || cue.kind === "streamer" || cue.kind === "wait") return;
    let active = true;
    const next = () => {
      if (active) step((i) => i + 1);
    };
    if (cue.kind === "pause") {
      const timer = setTimeout(next, cue.millis);
      return () => clearTimeout(timer);
    }
    const audio = new Audio(
      "/overlay/assets/" + encodeURIComponent(cue.audio ?? ""),
    );
    audio.onended = next;
    void audio.play().catch(() => {
      if (active) fail(true);
    });
    return () => {
      active = false;
      audio.pause();
    };
  }, [cue]);
  return (
    <div className="scene-row scene-rehearsal" role="status">
      <strong>{t("scenes.local")}</strong>
      {failed
        ? t("scenes.failed")
        : cue
          ? cue.hint || cue.text || t("scenes.pause")
          : t("scenes.done")}
      {(cue?.kind === "streamer" || cue?.kind === "wait") && (
        <Button onClick={() => step((i) => i + 1)}>
          {t("scenes.continue")}
        </Button>
      )}
      <Button onClick={close}>{t("scenes.stop")}</Button>
    </div>
  );
}
