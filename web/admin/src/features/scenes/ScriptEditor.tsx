import { Portrait, PortraitPicker, TakeStatus } from "./Portraits";
import { useRecordings, pending } from "./recordings";
import { useLayoutEffect, useRef } from "react";
import { useLocale } from "../../app/locale";
import { Button, IconButton } from "../../components/Button";
import { AIField } from "../ai-messages/AIFields";
import type { AICharacter } from "../ai-messages/types";
import type { Cue, Scene, Library } from "./model";

type Props = {
  scene: Scene;
  actors: AICharacter[];
  update: (patch: Partial<Scene>) => void;
  dirty: boolean;
  library: Library;
  rehearse: () => void;
  playing?: string;
  seek?: (index: number) => void;
  stopRehearsal?: () => void;
  listen: (cue: Cue) => void;
  heard?: string;
  accept: (cue: Cue) => void;
  auto: boolean;
  setAuto: (value: boolean) => void;
  generate: (cues: Cue | Cue[]) => Promise<void>;
  chooseCast: () => void;
  selected: string;
  select: (id: string) => void;
};

export function ScriptEditor({
  scene,
  actors,
  update,
  dirty,
  library,
  rehearse,
  playing,
  seek,
  stopRehearsal,
  listen,
  heard,
  accept,
  auto,
  setAuto,
  generate,
  chooseCast,
  selected,
  select,
}: Props) {
  const { t } = useLocale();
  const tr = (key: string) => t("scenes." + key);
  const { cues } = scene;
  const recordings = useRecordings();
  const jobs = new Map(recordings.items.map((item) => [item.cue, item]));
  const inQueue = (id: string) => {
    const job = jobs.get(id);
    return !!job && pending(job);
  };
  const addLabels = {
    line: "lineShort",
    pause: "pause",
    streamer: "streamer",
    wait: "waiting",
  } as const;
  const q = cues.find((item) => item.id === selected) ?? cues[0];
  const i = cues.indexOf(q);
  const actor = actors.find((a) => a.id === q?.character);
  const missing = cues.filter(
    (item) =>
      item.kind === "line" &&
      !library.ready?.[item.id] &&
      library.sounds?.[item.id]?.portrait !== false &&
      !inQueue(item.id),
  );
  const active = q?.id;
  const rehearsing = !!seek;
  const list = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const added = useRef(false);
  useLayoutEffect(() => {
    const row = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (row && list.current)
      list.current.scrollTop =
        row.offsetTop - (list.current.clientHeight - row.offsetHeight) / 2;
    if (added.current) {
      added.current = false;
      editor.current?.querySelector<HTMLElement>("textarea,input")?.focus();
    }
    if (rehearsing) list.current?.scrollIntoView({ block: "nearest" });
  }, [active, i, rehearsing]);
  function add(kind: Cue["kind"]) {
    const item: Cue = { id: crypto.randomUUID(), kind };
    if (kind === "pause") item.millis = 1500;
    if (kind === "line") {
      item.character = actors[0].id;
      item.image = actors[0].images[0]?.id;
    }
    added.current = true;
    update({ cues: [...cues, item] });
    select(item.id);
  }
  function move(delta: number) {
    const next = cues.slice();
    next.splice(i, 1);
    if (delta) next.splice(i + delta, 0, q);
    update({ cues: next });
    select(delta ? q.id : (next[Math.min(i, next.length - 1)]?.id ?? ""));
  }
  function change(patch: Partial<Cue>) {
    update({
      cues: cues.map((item) => (item === q ? { ...q, ...patch } : item)),
    });
  }
  function field(
    label: string,
    value: string | undefined,
    apply: (text: string) => void,
  ) {
    return (
      <AIField label={label}>
        <textarea
          rows={2}
          value={value ?? ""}
          onChange={(e) => apply(e.target.value)}
        />
      </AIField>
    );
  }
  return (
    <>
      <div className="scene-row">
        {(["line", "pause", "streamer", "wait"] as const).map((k) => (
          <Button
            key={k}
            title={tr(k)}
            aria-label={"+ " + tr(k)}
            disabled={k === "line" && !actors.length}
            onClick={() => add(k)}
          >
            + {tr(addLabels[k])}
          </Button>
        ))}
      </div>
      {!actors.length && (
        <button type="button" className="pult-leaf" onClick={chooseCast}>
          {tr("chooseCast")} →
        </button>
      )}
      {q && (
        <>
          <div
            className="scene-cues"
            ref={list}
            role="group"
            aria-label={tr("script")}
          >
            {cues.map((item, n) => {
              const label =
                item.kind === "line"
                  ? actors.find((a) => a.id === item.character)?.label
                  : tr(
                      item.kind === "streamer"
                        ? "streamerShort"
                        : item.kind === "wait"
                          ? "action"
                          : item.kind,
                    );
              const summary =
                item.kind === "pause"
                  ? item.millis + " ms"
                  : item.hint || item.text || "…";
              const listening = playing === item.id;
              const action = tr(listening ? "stop" : "audition");
              const ready =
                library.sounds?.[item.id]?.compatible ??
                !!library.ready?.[item.id];
              const job = jobs.get(item.id);
              const indicator =
                job && (job.state === "queued" || job.state === "running")
                  ? job.state
                  : job?.state === "failed"
                    ? "failed"
                    : item.audio && !ready
                      ? "stale"
                      : undefined;
              return (
                <div className="scene-cue" key={item.id}>
                  <button
                    type="button"
                    className="pult-leaf"
                    aria-current={active === item.id || undefined}
                    onClick={() => (seek ? seek(n) : select(item.id))}
                  >
                    <small>{n + 1}</small>
                    {item.kind === "line" ? (
                      <Portrait
                        library={library}
                        image={actors
                          .find((a) => a.id === item.character)
                          ?.images.find((im) => im.id === item.image)}
                      />
                    ) : (
                      <i />
                    )}
                    <strong title={label}>{label}</strong>
                    <span title={summary}>{summary}</span>
                  </button>
                  {indicator && !item.audio ? (
                    <small
                      className={"scene-recording-marker " + indicator}
                      role="img"
                      aria-label={tr("queue." + indicator)}
                      title={tr("queue." + indicator)}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          d={
                            {
                              queued: "M12 3a9 9 0 1 0 .1 0M12 6v6l4 2",
                              running: "M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4",
                              failed: "M12 3L2 21h20zM12 9v6m0 2v2",
                              stale: "M4 12a8 8 0 1 1 3 6M4 4v8h8",
                            }[indicator]
                          }
                        />
                      </svg>
                    </small>
                  ) : item.kind === "line" && item.audio ? (
                    <IconButton
                      type="button"
                      className={
                        listening
                          ? "scene-listening"
                          : indicator
                            ? "scene-recording-marker " + indicator
                            : ""
                      }
                      disabled={library.sounds?.[item.id]?.available === false}
                      aria-label={action + " · " + (n + 1)}
                      title={
                        action +
                        (indicator ? " · " + tr("queue." + indicator) : "")
                      }
                      onClick={() => listen(item)}
                    >
                      {listening
                        ? "■"
                        : indicator
                          ? {
                              queued: "◷",
                              running: "◉",
                              failed: "⚠",
                              stale: "↻",
                            }[indicator]
                          : "▶"}
                    </IconButton>
                  ) : item.kind === "line" ? (
                    <small title={tr("missing")}>○</small>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="scene-row">
            <Button
              variant="primary"
              disabled={
                dirty ||
                rehearsing ||
                cues.some(
                  (item) => item.kind === "line" && !library.ready?.[item.id],
                )
              }
              onClick={rehearse}
            >
              {tr("rehearse")}
            </Button>
            {cues.some((item) => item.kind === "line") && (
              <Button
                disabled={dirty || recordings.blocked || !missing.length}
                onClick={() => void generate(missing)}
              >
                {tr("batch")} · {missing.length}
              </Button>
            )}
          </div>
          <div
            ref={editor}
            className="scene-cue-editor"
            onFocus={(event) => {
              if (event.target.matches("input, textarea, select"))
                stopRehearsal?.();
            }}
          >
            <div className="scene-row">
              <strong>
                {i + 1} · {tr(q.kind)}
              </strong>
              <Button
                aria-label={tr("earlier")}
                title={tr("earlier")}
                disabled={!i}
                onClick={() => move(-1)}
              >
                ↑
              </Button>
              <Button
                aria-label={tr("later")}
                title={tr("later")}
                disabled={i === cues.length - 1}
                onClick={() => move(1)}
              >
                ↓
              </Button>
              <Button variant="danger" onClick={() => move(0)}>
                {tr("remove")}
              </Button>
            </div>
            {q.kind === "line" ? (
              <>
                <div className="scene-row">
                  <AIField label={tr("speaker")}>
                    <select
                      value={q.character}
                      onChange={(e) =>
                        change({
                          character: e.target.value,
                          image: actors.find((a) => a.id === e.target.value)
                            ?.images[0]?.id,
                        })
                      }
                    >
                      {actors.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </AIField>
                  <PortraitPicker
                    key={q.id}
                    cue={q}
                    actor={actor}
                    library={library}
                    choose={(image) => change({ image })}
                  />
                </div>
                {field(tr("text"), q.text, (text) => change({ text }))}
                <div className="scene-row">
                  <TakeStatus
                    key={q.id + library.revision}
                    cue={q}
                    actor={actor}
                    library={library}
                    dirty={dirty}
                    heard={!!q.audio && heard === q.audio}
                    accept={() => accept(q)}
                    blocked={inQueue(q.id) || rehearsing}
                  />
                  <Button
                    disabled={
                      dirty ||
                      recordings.blocked ||
                      inQueue(q.id) ||
                      library.sounds?.[q.id]?.portrait === false
                    }
                    onClick={() => void generate(q)}
                  >
                    {tr(q.audio ? "replace" : "generate")}
                  </Button>
                  {q.audio && (
                    <Button
                      disabled={library.sounds?.[q.id]?.available === false}
                      onClick={() => listen(q)}
                    >
                      <span aria-hidden="true">
                        {playing === q.id ? "■" : "▶"}
                      </span>
                      {tr(playing === q.id ? "stop" : "audition")}
                    </Button>
                  )}
                </div>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={auto}
                    onChange={(e) => setAuto(e.target.checked)}
                  />
                  <span>{tr("autoListen")}</span>
                </label>
              </>
            ) : q.kind === "pause" ? (
              <AIField label={tr("ms")}>
                <input
                  type="number"
                  min={1}
                  max={3600000}
                  value={q.millis}
                  onChange={(e) => change({ millis: Number(e.target.value) })}
                />
              </AIField>
            ) : (
              <>
                {field(tr("hint"), q.hint, (hint) => change({ hint }))}
                {q.kind === "streamer" &&
                  field(tr("fact"), q.text, (text) => change({ text }))}
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
