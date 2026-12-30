import { useState, useEffect } from "react";
import { useLocale } from "../../app/locale";
import { ApiError,post, request } from "../../services/api";
import { AIField } from "../ai-messages/AIFields";
import { icons } from "./transport";
import { Button, IconButton } from "../../components/Button";
import { loadLibrary, ready, message, type Library } from "./model";

const controls = {
  ...icons,
  resume: icons.continue,
  close: icons.stop,
  skip: icons.nextStep,
  previous: icons.previousStep,
  discuss: "M2 3h20v14H9l-6 5v-5H2zm4 5v2h12V8zm0 4v2h8v-2z",
  play: "M3 3v7h7L7 7a7 7 0 1 1-2 7H2A10 10 0 1 0 5 5z",
  reset: "M4 3h16v2H4zM9 1h6v2H9zM5 7h14l-1 15H6zm4 2v10h2V9zm4 0v10h2V9z",
};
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
export function SceneDock({ initialScene = "", embedded = false }: { initialScene?: string; embedded?: boolean }) {
  const Panel = embedded ? "section" : "main";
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
        if (active)
          setLive((old) =>
            JSON.stringify(old) === JSON.stringify(state) ? old : state,
          );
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
      if(e instanceof ApiError&&e.status===409){
        const fresh=await request<Live>("/api/scenes/status").catch(()=>undefined);
        if(fresh){
          setLive(fresh);
          if(fresh.revision===live.revision&&fresh.outstanding>0&&!fresh.transition&&["close","open","play","reset"].includes(action)){
            setIntent({action,target,revision:fresh.revision});
            return;
          }
        }
      }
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
  function icon(
    action: keyof typeof controls,
    label: string = action,
    disabled = false,
  ) {
    const name = tr(label);
    const blocked = busy || disabled;
    return (
      <IconButton
        type="button"
        className="has-tooltip"
        aria-label={name}
        aria-disabled={blocked}
        variant={action === "close" ? "danger" : "secondary"}
        onClick={
          blocked
            ? undefined
            : () =>
                action === "reset"
                  ? confirm(confirming ? undefined : live?.revision)
                  : void send(action)
        }
      >
        <svg
          className="icon-btn__icon"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d={controls[action]} />
        </svg>
        <span className="ui-tooltip" role="tooltip">
          {name}
        </span>
      </IconButton>
    );
  }
  const pending =
    live && intent?.revision === live.revision ? intent : undefined;
  const counts =
    live && live.outstanding > 0 ? (
      <span>
        {tr("pendingReplies")} {live.outstanding} · {tr("audioReplies")}{" "}
        {live.playback} · {tr("checkReplies")} {live.reviews}
      </span>
    ) : null;
  if (live && (pending || live.transition)) {
    const act = pending?.action ?? live.transition ?? "close";
    return (
      <Panel className="scene-dock">
        <strong>
          {live.title} · {tr(live.transition ? "draining" : act)}
        </strong>
        <p role="status">{counts}</p>
        {error && <p role="alert">{error}</p>}
        <div className="scene-row">
          {pending && (
            <Button
              disabled={busy}
              onClick={() => void send(act, pending.target, "wait")}
            >
              {tr("waitReplies")}
            </Button>
          )}
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => void send(act, pending?.target, "cancel")}
          >
            {tr("cancelReplies")}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              pending ? setIntent(undefined) : void send(act, undefined, "back")
            }
          >
            {tr("backReplies")}
          </Button>
        </div>
      </Panel>
    );
  }
  return (
    <Panel className="scene-dock">
      {live?.transition_failed && <p role="alert">{tr("transitionFailed")}</p>}
      {counts}
      {live?.id && (
        <header className="scene-controls">
          <strong>{tr(live.phase)}</strong>
          {!discussing && (
            <span>
              {live.index + 1}/{live.count}
            </span>
          )}
          <div className="scene-transport">
            {discussing ? (
              <>
                {icon("play", "repeat")}
                {icon("reset")}
              </>
            ) : (
              <>
                {icon("previous", "previousStep", live.index === 0)}
                {icon(
                  live.phase === "playing"
                    ? "pause"
                    : live.phase === "waiting"
                      ? "continue"
                      : "resume",
                )}
                {icon("skip", "nextStep")}
                {icon("discuss")}
              </>
            )}
            {icon("close")}
          </div>
        </header>
      )}
      {(!live?.id ||
        error ||
        (discussing && next && library && !ready(next, library))) && (
        <div className="scene-row">
          <strong>{t("nav.scenes")}</strong>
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
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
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
          <h3>
            {live.title}{" "}
            {episode && (
              <small>
                {" "}
                · {position + 1}/{episode.scenes.length}
              </small>
            )}
          </h3>
          {discussing ? (
            <>
              {confirming && (
                <div className="scene-row">
                  <strong>{tr("confirmReset")}</strong>
                  {button("reset")}
                </div>
              )}
              {live.kind && live.index >= live.count && (
                <p role="status">{tr("completed")}</p>
              )}
              {live.cast?.length > 0 && (
                <>
                  <div>{live.cast.join(" · ")}</div>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={live.viewers}
                      disabled={busy}
                      onChange={() => void send("viewers")}
                    />
                    <span>{tr("viewers")}</span>
                  </label>
                </>
              )}
              {next && library ? (
                <>
                  {next.description && (
                    <details open>
                      <summary>{tr("hintTitle")}</summary>
                      <p>{next.description}</p>
                    </details>
                  )}
                  <Button
                    variant="primary"
                    disabled={
                      busy || !next.cues.length || !ready(next, library)
                    }
                    onClick={() => void send("play", next.id)}
                  >
                    ▶ {tr("nextScene")} · {next.title}
                  </Button>
                  {(!next.cues.length || !ready(next, library)) && (
                    <p role="status">
                      {tr(next.cues.length ? "missing" : "emptySteps")}
                    </p>
                  )}
                </>
              ) : (
                episode && live.index >= live.count && <p>{tr("episodeEnd")}</p>
              )}
            </>
          ) : (
            <>
              <progress max={live.count} value={live.index + 1} />
              <p className="scene-current" aria-live="polite">
                {live.kind !== "line" && tr(live.kind) + " · "}
                {live.current}
              </p>
              {live.next_kind && (
                <p className="scene-next">
                  {tr("next")} ·{" "}
                  {live.next_kind !== "line" && tr(live.next_kind) + " · "}
                  {live.next}
                </p>
              )}
            </>
          )}
        </>
      )}
    </Panel>
  );
}
