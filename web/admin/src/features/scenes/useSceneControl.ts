import { useState, useEffect } from "react";
import { useLocale } from "../../app/locale";
import { ApiError, post, request } from "../../services/api";
import { loadLibrary, message, type Library } from "./model";
type Live = {
  outstanding: number;
  reviews: number;
  playback: number;
  transition?: string;
  transition_failed?: boolean;
  id: string;
  phase: string;
  revision: number;
  index: number;
  count: number;
  kind: string;
  next_kind: string;
  current: string;
  next: string;
  cast: string[];
  title: string;
  viewers: boolean;
};
export function useSceneControl(initialScene = "") {
  const { t } = useLocale();
  const tr = (key: string) => t("scenes." + key);
  const [library, setLibrary] = useState<Library>();
  const [live, setLive] = useState<Live>();
  const [selected, select] = useState(initialScene);
  const [busy, working] = useState(false);
  const [error, fail] = useState("");
  const [notice, report] = useState("");
  const [generation, reload] = useState(0);
  useEffect(() => {
    let active = true;
    let timer: number;
    async function poll() {
      try {
        const state = await request<Live>("/api/scenes/status");
        if (active) {
          if (state.id) select(state.id);
          setLive((old) =>
            JSON.stringify(old) === JSON.stringify(state) ? old : state,
          );
        }
      } catch (e) {
        if (active) fail(message(e, t));
      }
      if (active) timer = window.setTimeout(() => void poll(), 600);
    }
    void poll();
    void loadLibrary().then(
      (l) => {
        if (active) setLibrary(l);
      },
      (e) => {
        if (active) fail(message(e, t));
      },
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [t, generation]);
  const scenes =
    library?.episodes.flatMap((e) =>
      e.scenes.map((s) => ({ ...s, label: e.title + " / " + s.title })),
    ) ?? [];
  const sc = live?.id
    ? scenes.find((s) => s.id === live.id)
    : (scenes.find((s) => s.id === selected) ?? scenes[0]);
  const episode = library?.episodes.find((e) =>
    e.scenes.some((s) => s.id === live?.id),
  );
  const position = episode?.scenes.findIndex((s) => s.id === live?.id) ?? -1;
  const next = episode?.scenes[position + 1];
  const discussing = live?.phase === "discussion";
  const [resetRevision, confirm] = useState<number>();
  const confirming = live && resetRevision === live.revision;
  const [intent, setIntent] = useState<{
    action: string;
    target?: string;
    revision: number;
  }>();
  async function send(action: string, target?: string, mode = "") {
    if (!live) return;
    if (
      !mode &&
      live.outstanding > 0 &&
      ["close", "open", "play", "reset"].includes(action)
    ) {
      setIntent({ action, target, revision: live.revision });
      return;
    }
    setIntent(undefined);
    working(true);
    confirm(undefined);
    fail("");
    report("");
    try {
      const state = await post<Live>("/api/scenes/control", {
        id: target ?? (live.id || sc?.id),
        action,
        mode,
        revision: live.revision,
      });
      setLive(state);
      if (!state.transition && mode !== "back" && action === "reset")
        report(tr("resetDone"));
      if (state.id) select(state.id);
      if (!state.id && !state.transition) {
        report(tr("done"));
        reload((i) => i + 1);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        const fresh = await request<Live>("/api/scenes/status").catch(
          () => undefined,
        );
        if (fresh) {
          setLive(fresh);
          if (
            fresh.revision === live.revision &&
            fresh.outstanding > 0 &&
            !fresh.transition &&
            ["close", "open", "play", "reset"].includes(action)
          ) {
            setIntent({ action, target, revision: fresh.revision });
            return;
          }
        }
      }
      fail(message(e, t));
    } finally {
      working(false);
    }
  }
  const pending =
    live && intent?.revision === live.revision ? intent : undefined;

  function refresh() {
    fail("");
    reload((i) => i + 1);
  }
  return {
    t,
    tr,
    library,
    live,
    scenes,
    sc,
    select,
    episode,
    position,
    next,
    discussing,
    busy,
    error,
    notice,
    refresh,
    confirm,
    confirming,
    pending,
    setIntent,
    send,
  };
}
export type SceneControl = ReturnType<typeof useSceneControl>;
