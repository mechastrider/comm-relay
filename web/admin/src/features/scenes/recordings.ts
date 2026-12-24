import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router";
import { useLocale } from "../../app/locale";
import { post, request } from "../../services/api";
import { message } from "./model";

export type Recording = {
  id: string;
  cue: string;
  state: "queued" | "running" | "done" | "failed" | "skipped" | "canceled";
  error?: string;
};
type Queue = {
  version: string;
  progress?: string;
  paused: boolean;
  reason?: string;
  items: Recording[];
};
const endpoint = "/api/scenes/recordings";
export const pending = (item: Recording) =>
  item.state === "queued" || item.state === "running";

// The shell owns polling so workspace changes never own or restart paid work.
export function useRecordingQueue() {
  const { t } = useLocale();
  const [queue, setQueue] = useState<Queue>();
  const [sending, setSending] = useState(false);
  const [error, fail] = useState("");
  const [offline, setOffline] = useState(false);
  const submitting = useRef(false);
  const items = queue?.items ?? [];
  const waiting = items.filter(pending);
  const active = waiting.length > 0;
  const completed = items.filter((item) => item.state === "done");
  const failures = items.filter((item) => item.state === "failed");
  useEffect(() => {
    let alive = true;
    let timer: number;
    async function poll() {
      try {
        const result = await request<Queue>(endpoint);
        if (alive && !submitting.current) {
          setQueue((old) =>
            old?.version === result.version && old?.progress === result.progress
              ? old
              : result,
          );
          setOffline(false);
        }
      } catch {
        if (alive) setOffline(true);
      }
      if (alive)
        timer = window.setTimeout(() => void poll(), active ? 800 : 4000);
    }
    if (!sending) void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [active, sending]);
  async function command(action: string, id?: string, revision?: string) {
    if (submitting.current || !queue) return;
    submitting.current = true;
    setSending(true);
    fail("");
    try {
      const next = await post<Queue>(endpoint, {
        action,
        id,
        revision,
        version: queue.version,
        progress: queue.progress,
      });
      setQueue(next);
      setOffline(false);
      return next;
    } catch (e) {
      fail(message(e, t));
    } finally {
      submitting.current = false;
      setSending(false);
    }
  }
  return {
    items,
    active,
    completed,
    failures,
    waiting,
    queue,
    command,
    blocked: sending || !queue || offline,
    error: offline ? t("ai.error.network") : error,
    dismissError: () => fail(""),
  };
}
export function useRecordings() {
  return useOutletContext<ReturnType<typeof useRecordingQueue>>();
}
