import { icons } from "./transport";
import { Button, IconButton } from "../../components/Button";
import { ready } from "./model";
import type { SceneControl } from "./useSceneControl";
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

type Props = { control: SceneControl };
export function SceneTransport({
  control,
  compact = false,
}: Props & { compact?: boolean }) {
  const { live, busy, tr, discussing, confirm, confirming, send } = control;
  if (!live?.id) return null;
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
  return (
    <header className="scene-controls">
      <strong>
        {tr(
          !compact && live.phase === "waiting" && live.kind === "streamer"
            ? "awaitStreamer"
            : live.phase,
        )}
      </strong>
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
            {!compact && live.phase === "waiting" ? (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void send("continue")}
              >
                {tr("continue")}
              </Button>
            ) : (
              icon(
                live.phase === "playing"
                  ? "pause"
                  : live.phase === "waiting"
                    ? "continue"
                    : "resume",
              )
            )}
            {icon("skip", "nextStep")}
            {icon("discuss")}
          </>
        )}
        {icon("close")}
      </div>
    </header>
  );
}
export function ReplyCounts({ control: { live, tr } }: Props) {
  const counts =
    live && live.outstanding > 0 ? (
      <span>
        {tr("pendingReplies")} {live.outstanding} · {tr("audioReplies")}{" "}
        {live.playback} · {tr("checkReplies")} {live.reviews}
      </span>
    ) : null;
  return counts;
}
export function SceneTransition({ control }: Props) {
  const { live, pending, tr, busy, send, setIntent, error } = control;
  if (live && (pending || live.transition)) {
    const act = pending?.action ?? live.transition ?? "close";
    return (
      <>
        <strong>
          {live.title} · {tr(live.transition ? "draining" : act)}
        </strong>
        <p role="status">
          <ReplyCounts control={control} />
        </p>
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
      </>
    );
  }

  return null;
}
export function SceneDiscussion({ control }: Props) {
  const { live, confirming, episode, next, library, busy, send, tr } = control;
  if (!live) return null;
  return (
    <>
      {confirming && (
        <div className="scene-row">
          <strong>{tr("confirmReset")}</strong>
          <Button disabled={busy} onClick={() => void send("reset")}>
            {tr("reset")}
          </Button>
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
            disabled={busy || !next.cues.length || !ready(next, library)}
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
  );
}
export function SceneStart({ control }: Props) {
  const { sc, live, busy, tr, send, library } = control;
  if (!sc || !library) return null;
  return (
    <div className="scene-row">
      <Button
        variant="primary"
        disabled={!live || busy || !sc.cues.length || !ready(sc, library)}
        onClick={() => void send("play")}
      >
        {tr("play")}
      </Button>
      <Button disabled={!live || busy} onClick={() => void send("open")}>
        {tr("open")}
      </Button>
    </div>
  );
}
