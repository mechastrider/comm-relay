import { AIField } from "../ai-messages/AIFields";
import { Button } from "../../components/Button";
import { ready } from "./model";
import { useSceneControl } from "./useSceneControl";
import {
  SceneTransport,
  SceneDiscussion,
  SceneTransition,
  SceneStart,
  ReplyCounts,
} from "./SceneControls";
export function SceneDock() {
  const control = useSceneControl();
  const {
    t,
    tr,
    sc,
    live,
    busy,
    error,
    notice,
    library,
    episode,
    position,
    next,
    discussing,
    pending,
    refresh,
    scenes,
    select,
  } = control;
  if (live && (pending || live.transition))
    return (
      <main className="scene-dock">
        <SceneTransition control={control} />
      </main>
    );
  return (
    <main className="scene-dock">
      {live?.transition_failed && <p role="alert">{tr("transitionFailed")}</p>}
      <ReplyCounts control={control} />
      <SceneTransport control={control} compact />
      {(!live?.id ||
        error ||
        (discussing && next && library && !ready(next, library))) && (
        <div className="scene-row">
          <strong>{t("nav.scenes")}</strong>
          <Button disabled={busy} onClick={refresh}>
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
            <SceneStart control={control} />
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
            <SceneDiscussion control={control} />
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
    </main>
  );
}
