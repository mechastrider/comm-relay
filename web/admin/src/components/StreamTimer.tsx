import { useEffect, useRef } from "react";
import { mountTimer } from "../../../shared/stream-timer.js";
import "../../../shared/stream-timer.css";
import { useLocale } from "../app/locale";
import { useRuntime } from "../app/runtime";

export function StreamTimer() {
  const host = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof mountTimer> | null>(null);
  const { t } = useLocale();
  const { connection, subscribe } = useRuntime();
  useEffect(() => {
    const panel = mountTimer(host.current, t);
    timer.current = panel;
    const unsubscribe = subscribe((frame) => {
      if (frame.type === "stream_timer_changed") void panel.refresh();
    });
    return () => {
      unsubscribe();
      panel.destroy();
    };
  }, [subscribe, t]);
  useEffect(() => {
    timer.current?.connect(connection === "connected");
  }, [connection, t]);
  return <div ref={host} className="stream-timer" />;
}
