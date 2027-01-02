import { useRuntime } from "../../app/runtime";
import { useState } from "react";
import { useLocale } from "../../app/locale";
import { Button, IconButton } from "../../components/Button";
import { useRecordings, type Recording } from "./recordings";
import { icons } from "./transport";
import type { Library } from "./model";

const actions = {
  pause: icons.pause,
  resume: icons.continue,
  cancel: icons.stop,
  dismiss: "M5 4l7 7 7-7 1 1-7 7 7 7-1 1-7-7-7 7-1-1 7-7-7-7z",
  expand: "M5 8l7 7 7-7 2 2-9 9-9-9z",
  collapse: "M5 16l7-7 7 7 2-2-9-9-9 9z",
};
export function RecordingPanel({ library }: { library?: Library }) {
  const { t } = useLocale();
  const tr = (key: string) => t("scenes.queue." + key);
  const {
    items,
    queue,
    command,
    blocked,
    waiting,
    failures,
    completed,
    error,
    dismissError,
  } = useRecordings();
  const [expanded, expand] = useState(false);
  const actors = useRuntime().config?.ai_messages?.characters ?? [];
  if (!items.length && !error) return null;
  const names = new Map<string, string>();
  for (const ep of library?.episodes ?? [])
    for (const sc of ep.scenes)
      sc.cues.forEach((q, i) =>
        names.set(
          q.id,
          sc.title +
            " · " +
            (i + 1) +
            " · " +
            (actors.find((a) => a.id === q.character)?.label ??
              q.character ??
              ""),
        ),
      );
  const current =
    waiting.find((item) => item.state === "running") ?? waiting[0];
  const queued = waiting.some((item) => item.state === "queued");
  const skipped = items.filter((item) => item.state === "skipped").length;
  const canceled = items.some((item) => item.state === "canceled");
  function control(action: keyof typeof actions) {
    const label = tr(action);
    const toggle = action === "expand" || action === "collapse";
    return (
      <IconButton
        type="button"
        className="has-tooltip"
        aria-label={label}
        aria-expanded={toggle ? expanded : undefined}
        disabled={!toggle && blocked}
        onClick={() => (toggle ? expand(!expanded) : void command(action))}
      >
        <svg
          className="icon-btn__icon"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d={actions[action]} />
        </svg>
        <span className="ui-tooltip" role="tooltip">
          {label}
        </span>
      </IconButton>
    );
  }
  function status(item: Recording) {
    if (
      item.error &&
      ["network_error", "provider_timeout", "missing_key"].includes(item.error)
    )
      return t("ai.error." + item.error);
    if (
      item.error &&
      [
        "authentication",
        "rate_limited",
        "quota_exhausted",
        "interrupted",
      ].includes(item.error)
    )
      return tr(item.error);
    return tr(item.state);
  }
  return (
    <aside className="scene-recordings" aria-label={tr("name")}>
      {items.length > 0 && (
        <>
          <div className="scene-row">
            <strong role="status">
              {tr(
                queue?.paused
                  ? "paused"
                  : current
                    ? "name"
                    : canceled
                      ? "canceled"
                      : "finished",
              )}{" "}
              · {completed.length}/{items.length}
            </strong>
            <progress
              value={items.length - waiting.length}
              max={items.length}
            />
            <div className="scene-transport">
              {queued && control(queue?.paused ? "resume" : "pause")}
              {queued && control("cancel")}
              {control(expanded ? "collapse" : "expand")}
              {!current && control("dismiss")}
            </div>
          </div>
          {current && (
            <div className="scene-recording-current">
              {status(current)} · {names.get(current.cue) ?? current.cue}
            </div>
          )}
          {!!skipped && (
            <div className="field-hint">
              {tr("skipped")} · {skipped}
            </div>
          )}
          {queue?.reason && (
            <div className="field-hint">{tr(queue.reason)}</div>
          )}
          {!!failures.length && (
            <div className="scene-row">
              <span className="field-error">
                {tr("errors")} · {failures.length} · {status(failures[0])}
              </span>
              <Button disabled={blocked} onClick={() => void command("retry")}>
                {tr("retry")}
              </Button>
            </div>
          )}
          {expanded && (
            <ol className="scene-recording-list">
              {items.map((item) => (
                <li key={item.id}>
                  {names.get(item.cue) ?? item.cue} · {status(item)}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      {error && (
        <div role="alert" className="scene-row field-error">
          {error}
          <Button onClick={dismissError}>{t("dialog.close")}</Button>
        </div>
      )}
    </aside>
  );
}
