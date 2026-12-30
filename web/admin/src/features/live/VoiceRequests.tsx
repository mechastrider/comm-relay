import { useEffect, useRef, useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { post } from "../../services/api";

interface Status {
  state: string;
  scene?: { title: string; phase: string };
  scene_rejections: number;
  operator: {
    warning: boolean;
    waiting: number;
    notice?: {
      character: string;
      target: string;
      state: string;
      reason: string;
      code: string;
    };
  };
}

const path = "/api/ai-messages/external-control";

export function VoiceRequests() {
  const { t } = useLocale();
  const [status, receive] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [rejected, setRejected] = useState(false);
  const count = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    let timer: number;
    async function poll() {
      try {
        const next = await post<Status>(path, {}, controller.signal);
        if (controller.signal.aborted) return;
        if (
          count.current !== undefined &&
          next.scene_rejections > count.current
        )
          setRejected(true);
        count.current = next.scene_rejections;
        setUnavailable(false);
        receive(next);
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      }
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 1500);
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [busy]);
  useEffect(() => {
    if (!rejected) return;
    const timer = window.setTimeout(() => setRejected(false), 4500);
    return () => clearTimeout(timer);
  }, [rejected]);

  const paused = status?.state === "external_paused";
  async function toggle() {
    setBusy(true);
    setFailed(false);
    try {
      receive(await post<Status>(path, { paused: !paused }));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const operator = status?.operator;
  const notice = operator?.notice;
  return (
    <div className="live-control-row live-voice">
      {status && (
        <Button disabled={busy} onClick={() => void toggle()}>
          {t(paused ? "external.resume" : "external.pause")}
        </Button>
      )}
      {status?.scene && (
        <span>
          {status.scene.title} · {t("scenes." + status.scene.phase)}
        </span>
      )}
      {rejected && <span role="status">{t("dock.sceneRejected")}</span>}
      {operator && operator.waiting > 0 && (
        <span>
          {operator.warning && "⚠ "}
          {t("scenes.pendingReplies")} {operator.waiting}
        </span>
      )}
      {notice && (
        <span role="status">
          {[
            notice.character || notice.target,
            t("ai.state." + notice.state),
            notice.reason || notice.code,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      )}
      {(failed || unavailable) && (
        <span role="alert" className="field-error">
          {t("ai.error.operation")}
        </span>
      )}
    </div>
  );
}
