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
    (item) => item.kind === "line" && !library.ready?.[item.id],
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
              const ready = !!library.ready?.[item.id];
              return (
                <div className="scene-cue" key={item.id}>
                  <button
                    type="button"
                    className="pult-leaf"
                    aria-current={active === item.id || undefined}
                    onClick={() => (seek ? seek(n) : select(item.id))}
                  >
                    <small>{n + 1}</small>
                    <strong title={label}>{label}</strong>
                    <span title={summary}>{summary}</span>
                  </button>
                  {item.kind === "line" && item.audio ? (
                    <IconButton
                      type="button"
                      className={listening ? "scene-listening" : ""}
                      aria-label={action + " · " + (n + 1)}
                      title={action + (!ready ? " · " + tr("stale") : "")}
                      onClick={() => listen(item)}
                    >
                      {listening ? "■" : "▶"}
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
              disabled={dirty || rehearsing || !!missing.length}
              onClick={rehearse}
            >
              {tr("rehearse")}
            </Button>
            {cues.some((item) => item.kind === "line") && (
              <Button
                disabled={dirty || !missing.length}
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
                  <AIField label={tr("emotion")}>
                    <select
                      value={q.image}
                      onChange={(e) => change({ image: e.target.value })}
                    >
                      {!actor?.images.some((im) => im.id === q.image) && (
                        <option disabled value={q.image}>
                          {tr("unknownEmotion")} · {q.image}
                        </option>
                      )}
                      {actor?.images.map((im) => (
                        <option key={im.id} value={im.id}>
                          {im.description || im.id}
                        </option>
                      ))}
                    </select>
                  </AIField>
                </div>
                {field(tr("text"), q.text, (text) => change({ text }))}
                <div className="scene-row">
                  <span className="field-hint">
                    {dirty
                      ? tr("check")
                      : tr(
                          library.ready?.[q.id]
                            ? "ready"
                            : q.audio
                              ? "stale"
                              : "missing",
                        )}
                  </span>
                  <Button disabled={dirty} onClick={() => void generate(q)}>
                    {tr(q.audio ? "replace" : "generate")}
                  </Button>
                  {q.audio && (
                    <Button onClick={() => listen(q)}>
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
