import { useState, useEffect } from "react";
import { useLocale } from "../../app/locale";
import { post, request } from "../../services/api";
import { AIField } from "../ai-messages/AIFields";
import { Button } from "../../components/Button";
import { loadLibrary, ready, message, type Library } from "./model";

type Live = {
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
export function SceneDock() {
  const { t } = useLocale();
  const tr = (key: string) => t("scenes." + key);
  const [library, setLibrary] = useState<Library>();
  const [live, setLive] = useState<Live>();
  const [selected, select] = useState("");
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
        if (active)
          setLive((old) => (old?.revision === state.revision ? old : state));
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
  const sc = scenes.find((s) => s.id === selected) ?? scenes[0];
  async function send(action: string) {
    if (!live) return;
    working(true);
    fail("");
    report("");
    try {
      const state = await post<Live>("/api/scenes/control", {
        id: live.id || sc?.id,
        action,
        revision: live.revision,
      });
      setLive(state);
      if (!state.id) {
        report(tr("done"));
        reload((i) => i + 1);
      }
    } catch (e) {
      fail(message(e, t));
    } finally {
      working(false);
    }
  }
  function button(
    action: string,
    label = action,
    primary = false,
    disabled = false,
  ) {
    return (
      <Button
        variant={
          primary ? "primary" : action === "close" ? "danger" : "secondary"
        }
        disabled={!live || busy || disabled}
        onClick={() => void send(action)}
      >
        {tr(label)}
      </Button>
    );
  }
  return (
    <main className="scene-dock">
      <div className="pult-title">
        <strong>{live?.phase ? tr(live.phase) : t("nav.scenes")}</strong>
        <Button
          disabled={busy}
          onClick={() => {
            fail("");
            reload((i) => i + 1);
          }}
        >
          {tr("reload")}
        </Button>
      </div>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {notice && !live?.id && <p role="status">{notice}</p>}
      {!live?.id ? (
        sc && library ? (
          <>
            <AIField label={tr("scene")}>
              <select value={sc.id} onChange={(e) => select(e.target.value)}>
                {scenes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </AIField>
            <p>{sc.description}</p>
            <strong>
              {tr("cue")} · {sc.cues.length} ·{" "}
              {tr(ready(sc, library) ? "ready" : "missing")}
            </strong>
            <div className="scene-row">
              {button(
                "play",
                "play",
                true,
                !ready(sc, library) || !sc.cues.length,
              )}
              {button("open")}
            </div>
          </>
        ) : (
          <p>{tr("noScene")}</p>
        )
      ) : (
        <>
          <h3>{live.title}</h3>
          <div>{live.cast?.join(" · ")}</div>
          {live.phase === "discussion" ? (
            <>
              {live.kind && live.index >= live.count && (
                <p role="status">{tr("completed")}</p>
              )}
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={live.viewers}
                  disabled={busy}
                  onChange={() => void send("viewers")}
                />{" "}
                <span>{tr("viewers")}</span>
              </label>
              <div className="scene-row">
                {button("play", "repeat")}
                {button("close")}
              </div>
            </>
          ) : (
            <>
              <div className="scene-row">
                <progress max={live.count} value={live.index + 1} />
                <strong>
                  {live.index + 1} / {live.count}
                </strong>
              </div>
              <p className="scene-current" aria-live="polite">
                {tr(live.kind)} · {live.current}
              </p>
              {live.next_kind && (
                <p>
                  {tr("next")} · {tr(live.next_kind)} · {live.next}
                </p>
              )}
              <div className="scene-row">
                {live.phase === "waiting"
                  ? button("continue", "continue", true)
                  : live.phase === "playing"
                    ? button("pause")
                    : button("resume", "resume", true)}
                {button("skip")}
              </div>
              <div className="scene-row">
                {button("discuss")}
                {button("close")}
              </div>
            </>
          )}
        </>
      )}
    </main>
  );
}
