import { useEffect, useState } from "react";
import { useLocale } from "../../app/locale";
import { useRuntime } from "../../app/runtime";
import { useReportSaveStatus } from "../../app/save-status";
import { Button } from "../../components/Button";
import { Tabs } from "../../components/Tabs";
import { useDraftGuard } from "../../components/useDraftGuard";
import { AIField, AISection } from "../ai-messages/AIFields";
import { post } from "../../services/api";
import {
  loadLibrary,
  normalize,
  message,
  ready,
  type Library,
  type Cue,
} from "./model";
import { Rehearsal } from "./Rehearsal";
import "./scenes.css";

const uid = () => crypto.randomUUID();
const tabs = ["episodes", "script", "settings"] as const;
export function Scenes() {
  const { t } = useLocale();
  const tr = (key: string) => t("scenes." + key);
  const cast = useRuntime().config?.ai_messages?.characters ?? [];
  const [tab, select] = useState<(typeof tabs)[number]>("episodes");
  const [saved, receive] = useState<Library>();
  const [draft, setDraft] = useState<Library>();
  const [episode, setEpisode] = useState("");
  const [scene, setScene] = useState("");
  const [busy, working] = useState(false);
  const [error, fail] = useState("");
  const [status, report] = useState("");
  const [preview, rehearse] = useState<Cue[]>();
  useEffect(() => {
    let active = true;
    void loadLibrary().then(
      (l) => {
        if (active) receive(l);
      },
      (e) => {
        if (active) fail(message(e, t));
      },
    );
    return () => {
      active = false;
    };
  }, [t]);
  const lib = draft ?? saved;
  const episodes = lib?.episodes ?? [];
  const ep = episodes.find((e) => e.id === episode) ?? episodes[0];
  const sc = ep?.scenes.find((s) => s.id === scene) ?? ep?.scenes[0];
  const actors = cast.filter((ch) => sc && Object.hasOwn(sc.cast, ch.id));
  const lines = sc?.cues.filter((q) => q.kind === "line") ?? [];
  const missing = lines.filter((q) => !lib?.ready?.[q.id]);
  function reset() {
    setDraft(undefined);
    fail("");
    report("");
  }
  function edit(change: (next: Library) => void) {
    if (!lib) return;
    const next = structuredClone(lib);
    change(next);
    setDraft(next);
    fail("");
    report("");
  }
  const changeEpisode = (change: (e: typeof ep) => void) =>
    edit((l) => change(l.episodes.find((e) => e.id === ep.id)!));
  const changeScene = (change: (s: NonNullable<typeof sc>) => void) =>
    changeEpisode((e) => change(e.scenes.find((s) => s.id === sc?.id)!));
  async function save() {
    if (!draft) return false;
    if (
      episodes.some(
        (e) =>
          !e.title.trim() ||
          e.scenes.some(
            (s) =>
              !s.title.trim() ||
              s.cues.some(
                (q) =>
                  q.kind === "line" &&
                  (!q.text?.trim() ||
                    !q.image ||
                    !Object.hasOwn(s.cast, q.character ?? "")),
              ),
          ),
      )
    ) {
      fail(tr("invalid"));
      return false;
    }
    working(true);
    try {
      receive(normalize(await post<Library>("/api/scenes/save", draft)));
      reset();
      report(tr("saved"));
      return true;
    } catch (e) {
      fail(message(e, t));
      return false;
    } finally {
      working(false);
    }
  }
  async function generate(cues: Cue[]) {
    if (!saved || draft) return;
    working(true);
    fail("");
    let l = saved;
    try {
      for (const [i, q] of cues.entries()) {
        report(tr("working") + " " + (i + 1) + " / " + cues.length);
        l = normalize(
          await post<Library>("/api/scenes/generate", {
            id: q.id,
            revision: l.revision,
          }),
        );
        receive(l);
      }
      report(tr("saved"));
    } catch (e) {
      report("");
      fail(message(e, t));
    } finally {
      working(false);
    }
  }
  useReportSaveStatus(!!draft, busy);
  const guard = useDraftGuard(!!draft, busy, { save, reset });
  function order<T extends { id: string }>(
    list: T[],
    item: T,
    update: (value: T[]) => void,
  ) {
    const i = list.indexOf(item);
    function move(delta: number) {
      const next = [...list];
      next.splice(i, 1);
      if (delta) next.splice(i + delta, 0, item);
      update(structuredClone(next));
    }
    return (
      <div className="scene-row">
        <Button
          aria-label={tr("earlier")}
          disabled={!i}
          onClick={() => move(-1)}
        >
          ↑
        </Button>
        <Button
          aria-label={tr("later")}
          disabled={i === list.length - 1}
          onClick={() => move(1)}
        >
          ↓
        </Button>
        <Button onClick={() => move(0)}>{tr("remove")}</Button>
      </div>
    );
  }
  function field(
    label: string,
    value: string | undefined,
    update: (text: string) => void,
  ) {
    return (
      <AIField label={label}>
        {label === tr("title") ? (
          <input
            type="text"
            required
            value={value ?? ""}
            onChange={(e) => update(e.target.value)}
          />
        ) : (
          <textarea
            rows={2}
            value={value ?? ""}
            onChange={(e) => update(e.target.value)}
          />
        )}
      </AIField>
    );
  }
  function add(kind: Cue["kind"]) {
    const cue: Cue = { id: uid(), kind };
    if (kind === "pause") cue.millis = 1500;
    if (kind === "line") {
      cue.character = actors[0].id;
      cue.image = actors[0].images[0]?.id;
    }
    changeScene((s) => s.cues.push(cue));
  }
  const choose = (
    <div className="scene-row">
      {ep && (
        <AIField label={tr("episode")}>
          <select value={ep.id} onChange={(e) => setEpisode(e.target.value)}>
            {episodes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        </AIField>
      )}
      {tab === "episodes" && (
        <Button
          onClick={() => {
            const id = uid();
            edit((l) =>
              l.episodes.push({
                id,
                title: tr("episode") + " " + (episodes.length + 1),
                scenes: [],
              }),
            );
            setEpisode(id);
          }}
        >
          {tr("newEpisode")}
        </Button>
      )}
      {sc && (
        <AIField label={tr("scene")}>
          <select value={sc.id} onChange={(e) => setScene(e.target.value)}>
            {ep.scenes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </AIField>
      )}
      {ep && (
        <Button
          onClick={() => {
            const id = uid();
            changeEpisode((e) =>
              e.scenes.push({
                id,
                title: tr("scene") + " " + (e.scenes.length + 1),
                cast: {},
                cues: [],
              }),
            );
            setScene(id);
            select("script");
          }}
        >
          {tr("newScene")}
        </Button>
      )}
    </div>
  );
  return (
    <section id="workspace-scenes" className="workspace workspace--active">
      <div className="audience-workspace interactive-workspace">
        <header className="audience-toolbar audience-toolbar--primary">
          <h1 className="workspace-heading" tabIndex={-1}>
            {t("nav.scenes")}
          </h1>
          <Tabs
            items={tabs.map((id) => ({ id, label: tr(id) }))}
            selected={tab}
            onSelect={select}
            label={t("nav.scenes")}
            idPrefix="scenes"
            className="audience-tabs console-tabs"
          />
        </header>
        <div
          className="audience-panel"
          role="tabpanel"
          id={"scenes-" + tab + "-panel"}
          aria-labelledby={"scenes-" + tab + "-tab"}
        >
          <div className="scene-scroll">
            {lib && (
              <fieldset className="scene-editor" disabled={busy || !!preview}>
                {tab !== "settings" && choose}
                {tab === "settings" ? (
                  <AISection title={tr("actionPolicy")}>
                    <p>{tr("policyInfo")}</p>
                    {(["drop_awards", "drop_progress"] as const).map((key) => (
                      <label key={key}>
                        <input
                          type="checkbox"
                          checked={!lib.policy[key]}
                          onChange={() =>
                            edit((l) => {
                              l.policy[key] = !l.policy[key];
                            })
                          }
                        />{" "}
                        {tr(key.slice(5))}
                      </label>
                    ))}
                    <p>{tr("drop")}</p>
                  </AISection>
                ) : !ep ? (
                  <p>{tr("empty")}</p>
                ) : tab === "episodes" ? (
                  <>
                    <AISection title={tr("episode")}>
                      {order(episodes, ep, (list) =>
                        edit((l) => {
                          l.episodes = list;
                        }),
                      )}
                      {(
                        [
                          "title",
                          "description",
                          "context",
                          "streamer",
                          "viewers",
                        ] as const
                      ).map((key) => (
                        <div key={key}>
                          {field(
                            tr(
                              key === "streamer"
                                ? "streamerRole"
                                : key === "viewers"
                                  ? "viewerRole"
                                  : key,
                            ),
                            ep[key],
                            (value) =>
                              changeEpisode((e) => {
                                e[key] = value;
                              }),
                          )}
                        </div>
                      ))}
                      <small>
                        {tr("viewerRole")} · {tr("defaultRole")}
                      </small>
                    </AISection>
                    {ep.scenes.map((item, i) => (
                      <div className="scene-row" key={item.id}>
                        <Button
                          onClick={() => {
                            setScene(item.id);
                            select("script");
                          }}
                        >
                          {i + 1}. {item.title} · {item.cues.length}
                        </Button>
                        {order(ep.scenes, item, (list) =>
                          changeEpisode((e) => {
                            e.scenes = list;
                          }),
                        )}
                      </div>
                    ))}
                  </>
                ) : (
                  sc && (
                    <>
                      <AISection title={tr("scene")}>
                        {(["title", "description", "context"] as const).map(
                          (key) => (
                            <div key={key}>
                              {field(tr(key), sc[key], (value) =>
                                changeScene((s) => {
                                  s[key] = value;
                                }),
                              )}
                            </div>
                          ),
                        )}
                      </AISection>
                      <AISection title={tr("cast")}>
                        {!actors.length && <p>{tr("noCast")}</p>}
                        {cast.map((ch) => (
                          <div key={ch.id}>
                            <label>
                              <input
                                type="checkbox"
                                disabled={lines.some(
                                  (q) => q.character === ch.id,
                                )}
                                checked={Object.hasOwn(sc.cast, ch.id)}
                                onChange={() =>
                                  changeScene((s) => {
                                    if (Object.hasOwn(s.cast, ch.id))
                                      delete s.cast[ch.id];
                                    else s.cast[ch.id] = "";
                                  })
                                }
                              />{" "}
                              {ch.label}
                            </label>
                            {Object.hasOwn(sc.cast, ch.id) &&
                              field(
                                tr("knowledge") + " · " + ch.label,
                                sc.cast[ch.id],
                                (value) =>
                                  changeScene((s) => {
                                    s.cast[ch.id] = value;
                                  }),
                              )}
                          </div>
                        ))}
                      </AISection>
                      {sc.cues.map((q, i) => {
                        const change = (patch: Partial<Cue>) =>
                          changeScene((s) => Object.assign(s.cues[i], patch));
                        const actor = actors.find((a) => a.id === q.character);
                        return (
                          <AISection
                            key={q.id}
                            title={String(i + 1) + " · " + tr(q.kind)}
                          >
                            {order(sc.cues, q, (list) =>
                              changeScene((s) => {
                                s.cues = list;
                              }),
                            )}
                            {q.kind === "line" ? (
                              <>
                                <div className="scene-row">
                                  <AIField label={tr("speaker")}>
                                    <select
                                      value={q.character}
                                      onChange={(e) =>
                                        change({
                                          character: e.target.value,
                                          image: actors.find(
                                            (a) => a.id === e.target.value,
                                          )?.images[0]?.id,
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
                                      onChange={(e) =>
                                        change({ image: e.target.value })
                                      }
                                    >
                                      {!actor?.images.some(
                                        (im) => im.id === q.image,
                                      ) && (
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
                                {field(tr("text"), q.text, (text) =>
                                  change({ text }),
                                )}
                                <div className="scene-row">
                                  <span>
                                    {draft
                                      ? tr("check")
                                      : tr(
                                          lib.ready?.[q.id]
                                            ? "ready"
                                            : q.audio
                                              ? "stale"
                                              : "missing",
                                        )}
                                  </span>
                                  <Button
                                    disabled={!!draft}
                                    onClick={() => void generate([q])}
                                  >
                                    {tr(q.audio ? "replace" : "generate")}
                                  </Button>
                                  {q.audio && (
                                    <Button onClick={() => rehearse([q])}>
                                      {tr("audition")}
                                    </Button>
                                  )}
                                </div>
                              </>
                            ) : q.kind === "pause" ? (
                              <AIField label={tr("ms")}>
                                <input
                                  type="number"
                                  min={1}
                                  max={3600000}
                                  value={q.millis}
                                  onChange={(e) =>
                                    change({ millis: Number(e.target.value) })
                                  }
                                />
                              </AIField>
                            ) : (
                              <>
                                {field(tr("hint"), q.hint, (hint) =>
                                  change({ hint }),
                                )}
                                {q.kind === "streamer" &&
                                  field(tr("fact"), q.text, (text) =>
                                    change({ text }),
                                  )}
                              </>
                            )}
                          </AISection>
                        );
                      })}
                      <div className="scene-row">
                        {(["line", "pause", "streamer", "wait"] as const).map(
                          (k) => (
                            <Button
                              key={k}
                              disabled={k === "line" && !actors.length}
                              onClick={() => add(k)}
                            >
                              + {tr(k)}
                            </Button>
                          ),
                        )}
                      </div>
                      <div className="scene-row">
                        <Button
                          disabled={!!draft || !missing.length}
                          onClick={() => void generate(missing)}
                        >
                          {tr("batch")} · {missing.length}
                        </Button>
                        <Button
                          variant="primary"
                          disabled={
                            !!draft || !sc.cues.length || !ready(sc, lib)
                          }
                          onClick={() => rehearse(sc.cues)}
                        >
                          {tr("rehearse")}
                        </Button>
                      </div>
                    </>
                  )
                )}
              </fieldset>
            )}
          </div>
          {preview && (
            <Rehearsal cues={preview} close={() => rehearse(undefined)} />
          )}
          <footer className="pult-actions scene-row">
            {error ? (
              <span role="alert" className="field-error">
                {error}
              </span>
            ) : (
              <span
                role="status"
                className={draft ? "pult-dirty" : "pult-success"}
              >
                {draft ? t("pult.unsaved") : status}
              </span>
            )}
            {error && (
              <Button
                disabled={busy}
                onClick={() =>
                  guard.request(
                    () =>
                      void loadLibrary().then(
                        (l) => {
                          receive(l);
                          reset();
                        },
                        (e) => fail(message(e, t)),
                      ),
                    true,
                  )
                }
              >
                {tr("reload")}
              </Button>
            )}
            <Button disabled={!draft || busy} onClick={guard.cancel}>
              {t("dict.cancel")}
            </Button>
            <Button
              disabled={!draft || busy}
              variant="primary"
              onClick={() => void save()}
            >
              {t("dict.save")}
            </Button>
          </footer>
        </div>
      </div>
      {guard.dialog}
    </section>
  );
}
