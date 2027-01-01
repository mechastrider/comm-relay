import { useLayoutEffect, useRef, useState } from "react";
import { useRuntime } from "../../app/runtime";
import { Button } from "../../components/Button";
import { SplitPane } from "../../components/SplitPane";
import { ready } from "./model";
import { SceneTree } from "./SceneTree";
import { useSceneControl, type SceneControl } from "./useSceneControl";
import {
  SceneTransport,
  SceneDiscussion,
  SceneTransition,
  SceneStart,
  ReplyCounts,
} from "./SceneControls";

export function SceneLive({ initialScene }: { initialScene?: string }) {
  const control = useSceneControl(initialScene);
  const {
    live,
    library,
    sc,
    tr,
    t,
    select,
    refresh,
    busy,
    error,
    notice,
    pending,
    discussing,
  } = control;
  const [listFor, showList] = useState<string>();
  const active = live?.id || "";
  const transition = pending || live?.transition;
  const title = live?.title || sc?.label || t("nav.scenes");
  return (
    <SplitPane
      name="scenes-live"
      detail={listFor !== active}
      onBack={() => showList(active)}
      list={
        <>
          {listFor === active && (
            <Button
              className="scene-return"
              onClick={() => showList(undefined)}
            >
              ← {title}
            </Button>
          )}
          {library && (
            <SceneTree
              episodes={library.episodes}
              performance={{ library, active }}
              current={active || sc?.id || ""}
              disabled={busy}
              onSelect={(id) => {
                select(id);
                showList(undefined);
              }}
            />
          )}
        </>
      }
    >
      <h2 className="pult-title">
        <span title={title}>{title}</span>
        {(!active || error || discussing) && (
          <Button disabled={busy} onClick={refresh}>
            {tr("reload")}
          </Button>
        )}
      </h2>
      {active && !transition && (
        <>
          <SceneTransport control={control} />
          {live && !discussing && live.count > 0 && (
            <progress
              className="scene-live-progress"
              aria-label={tr("script")}
              max={live.count}
              value={live.index + 1}
            />
          )}
        </>
      )}
      <div
        className="pult-scroll scene-live"
        key={
          transition
            ? "transition"
            : discussing
              ? "discussion"
              : active || sc?.id
        }
      >
        {live?.transition_failed && (
          <p role="alert" className="field-error">
            {tr("transitionFailed")}
          </p>
        )}
        {transition ? (
          <SceneTransition control={control} />
        ) : (
          <>
            {error && (
              <p role="alert" className="field-error">
                {error}
              </p>
            )}
            {notice && !active && <p role="status">{notice}</p>}
            <ReplyCounts control={control} />
            {!live || (!active && !library) ? (
              !error && <p role="status">{t("state.loading")}</p>
            ) : !active ? (
              sc ? (
                <ScenePreview control={control} />
              ) : (
                <p className="empty-state">
                  {tr(library?.episodes.length ? "firstScene" : "firstEpisode")}
                </p>
              )
            ) : discussing ? (
              <SceneDiscussion control={control} />
            ) : (
              <>
                <div className="scene-live-current" aria-live="polite">
                  <strong>
                    {live.kind === "line" ? tr("current") : tr(live.kind)}
                  </strong>
                  <p>{live.current}</p>
                </div>
                {live.next_kind && (
                  <p className="scene-next">
                    {tr("next")} ·{" "}
                    {live.next_kind !== "line" && tr(live.next_kind) + " · "}
                    {live.next}
                  </p>
                )}
              </>
            )}
            {sc && sc.cues.length > 0 && !discussing && (
              <Script control={control} />
            )}
          </>
        )}
      </div>
    </SplitPane>
  );
}

function ScenePreview({ control }: { control: SceneControl }) {
  const { sc, library, tr } = control;
  const characters = useRuntime().config?.ai_messages?.characters ?? [];
  if (!sc || !library) return null;
  const names = characters
    .filter((c) => Object.hasOwn(sc.cast, c.id))
    .map((c) => c.label);
  return (
    <>
      {sc.description && <p>{sc.description}</p>}
      {names.length > 0 && (
        <p>
          {tr("participants")} · {names.join(" · ")}
        </p>
      )}
      <div className="scene-row">
        <strong>
          {tr("cue")} · {sc.cues.length} ·{" "}
          {tr(
            !sc.cues.length
              ? "emptySteps"
              : ready(sc, library)
                ? "queue.done"
                : "missing",
          )}
        </strong>
        <SceneStart control={control} />
      </div>
    </>
  );
}

function Script({ control: { sc, live, tr } }: { control: SceneControl }) {
  const characters = useRuntime().config?.ai_messages?.characters ?? [];
  const index = live?.id ? live.index : -1;
  const row = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    const item = row.current;
    const list = item?.parentElement;
    if (!item || !list) return;
    function followCue() {
      if (!item || !list?.clientHeight) return;
      const top = item.offsetTop;
      if (
        top < list.scrollTop ||
        top + item.offsetHeight > list.scrollTop + list.clientHeight
      )
        list.scrollTop = Math.max(0, top - list.clientHeight / 3);
    }
    followCue();
    const observer = new ResizeObserver(followCue);
    observer.observe(list);
    return () => observer.disconnect();
  }, [index]);
  if (!sc) return null;
  return (
    <section className="scene-live-script">
      <h3>{tr("script")}</h3>
      <ol tabIndex={0} aria-label={tr("script")}>
        {sc.cues.map((cue, i) => (
          <li
            key={cue.id}
            ref={i === index ? row : null}
            aria-current={i === index ? "step" : undefined}
          >
            <small>{i === index ? "▶" : i < index ? "✓" : ""}</small>
            <small>{i + 1}</small>
            <strong>
              {cue.kind === "line"
                ? characters.find((c) => c.id === cue.character)?.label ||
                  tr("line")
                : tr(cue.kind === "streamer" ? "streamerShort" : cue.kind)}
            </strong>
            <span>
              {cue.kind === "pause" ? cue.millis + " ms" : cue.hint || cue.text}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
