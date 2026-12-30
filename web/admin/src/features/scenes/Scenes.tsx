import { SceneDock } from "./SceneDock";
import { RecordingPanel } from "./RecordingPanel";
import { useRecordings } from "./recordings";
import { useEffect, useState, useRef, useEffectEvent } from "react";
import { readPreference, writePreference, useLocale } from "../../app/locale";
import { useViewState } from "../../app/navigation";
import { useRuntime } from "../../app/runtime";
import { useReportSaveStatus } from "../../app/save-status";
import { Button } from "../../components/Button";
import { SplitPane } from "../../components/SplitPane";
import { Tabs } from "../../components/Tabs";
import { useDraftGuard } from "../../components/useDraftGuard";
import { AIField } from "../ai-messages/AIFields";
import { post } from "../../services/api";
import {
  loadLibrary,
  normalize,
  message,
  project,
  type Library,
  type Cue,
  type Draft,
  type Scene,
  type Episode,
} from "./model";
import { LocalPlayback, type Playback } from "./Rehearsal";
import { SceneTree } from "./SceneTree";
import { ScriptEditor } from "./ScriptEditor";

const autoKey = "commRelay.scenes.listenAfterGeneration";
const tabs = ["episodes", "live", "settings"] as const;
const sections = ["script", "participants", "contextTab"] as const;

export function Scenes() {
  const { t } = useLocale();
  const tr = (key: string) => t("scenes." + key);
  const runtime = useRuntime();
  const cast = runtime.config?.ai_messages?.characters ?? [];
  const [tab, select] = useState<(typeof tabs)[number]>("episodes");
  const [section, show] = useState<(typeof sections)[number]>("script");
  const [id, choose] = useViewState("scenes.record", "");
  const [cue, setCue] = useState("");
  const [saved, receive] = useState<Library>();
  const [draft, setDraft] = useState<Draft>();
  const [busy, working] = useState(false);
  const [error, fail] = useState("");
  const [status, report] = useState("");
  const [heard, setHeard] = useState<string>();
  const [preview, play] = useState<Playback>();
  const [auto, setAuto] = useState(
    () => readPreference(autoKey, "false") === "true",
  );
  const [playbackNotice, notice] = useState<"finished" | "audioError">();
  useEffect(() => {
    if (playbackNotice !== "finished") return;
    const timer = window.setTimeout(() => notice(undefined), 3500);
    return () => clearTimeout(timer);
  }, [playbackNotice]);
  const recordings = useRecordings();
  const autoplay = useRef<{ cue: string; job?: string } | undefined>(undefined);
  function stop() {
    autoplay.current = undefined;
    play(undefined);
    notice(undefined);
  }
  function listen(item: Cue) {
    autoplay.current = undefined;
    notice(undefined);
    play(
      preview?.mode === "listen" && preview.cue.id === item.id
        ? undefined
        : { mode: "listen", cue: item },
    );
  }
  function rehearse(cues: Cue[], index: number) {
    autoplay.current = undefined;
    setCue(cues[index].id);
    play({ mode: "rehearse", cues, index });
  }
  function seek(index: number) {
    if (rehearsal) rehearse(rehearsal.cues, index);
  }
  function advance() {
    if (preview?.mode === "listen") setHeard(preview.cue.audio);
    if (preview?.mode === "rehearse") {
      if (preview.index + 1 < preview.cues.length) {
        seek(preview.index + 1);
        return;
      }
      notice("finished");
    }
    play(undefined);
  }
  const [reload, refresh] = useState(0);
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
  }, [t, reload]);
  const lib = saved && project(saved, draft);
  const episodes = lib?.episodes ?? [];
  const ep = episodes.find(
    (e) => e.id === id || e.scenes.some((s) => s.id === id),
  );
  const sc = ep?.scenes.find((s) => s.id === id);
  const actors = cast.filter((ch) => sc && Object.hasOwn(sc.cast, ch.id));
  const rehearsal = preview?.mode === "rehearse" ? preview : undefined;
  const removed = draft && draft.kind !== "settings" && draft.remove;
  const editing = tab === "settings" || !!ep || !!removed;
  function reset() {
    stop();
    setDraft(undefined);
    fail("");
    report("");
  }
  function edit(next: Draft) {
    if (rehearsal || (next.kind !== "settings" && next.remove)) stop();
    notice(undefined);
    setDraft(next);
    fail("");
    report("");
  }
  function open(next: string) {
    stop();
    choose(next);
    show("script");
    setCue("");
    fail("");
    report("");
  }
  function newEpisode() {
    const value = {
      id: crypto.randomUUID(),
      title: tr("episode") + " " + (episodes.length + 1),
      scenes: [],
    };
    open(value.id);
    edit({ kind: "episode", value, position: episodes.length });
  }
  function newScene(parent: Episode) {
    const value = {
      id: crypto.randomUUID(),
      title: tr("scene") + " " + (parent.scenes.length + 1),
      cast: {},
      cues: [],
    };
    open(value.id);
    show("contextTab");
    edit({
      kind: "scene",
      parent: parent.id,
      value,
      position: parent.scenes.length,
    });
  }
  function changeScene(patch: Partial<Scene>) {
    if (!ep || !sc) return;
    edit({
      kind: "scene",
      parent: ep.id,
      value: { ...sc, ...patch },
      position: ep.scenes.indexOf(sc),
    });
  }
  function changeEpisode(patch: Partial<Episode>) {
    if (ep)
      edit({
        kind: "episode",
        value: { ...ep, ...patch },
        position: episodes.indexOf(ep),
      });
  }
  function order(delta: number) {
    if (!ep) return;
    if (sc)
      edit({
        kind: "scene",
        value: sc,
        parent: ep.id,
        position: ep.scenes.indexOf(sc) + delta,
        remove: !delta,
      });
    else
      edit({
        kind: "episode",
        value: ep,
        position: episodes.indexOf(ep) + delta,
        remove: !delta,
      });
  }
  async function save() {
    stop();
    if (!saved || !draft) return false;
    if (!removed && tab === "episodes") {
      if (!(sc ?? ep)?.title.trim()) {
        if (sc) show("contextTab");
        fail(tr("invalid"));
        return false;
      }
      const bad = sc?.cues.find((q) =>
        q.kind === "line"
          ? !q.text?.trim() ||
            !q.image ||
            !Object.hasOwn(sc.cast, q.character ?? "")
          : q.kind === "pause" &&
            (!Number.isInteger(q.millis) ||
              !q.millis ||
              q.millis < 1 ||
              q.millis > 3600000),
      );
      if (bad) {
        show("script");
        setCue(bad.id);
        fail(tr("invalid"));
        return false;
      }
    }
    working(true);
    try {
      const latest = await loadLibrary();
      if (latest.edit_revision !== saved.edit_revision) {
        fail(tr("conflict"));
        return false;
      }
      receive(
        normalize(
          await post<Library>("/api/scenes/save", {
            ...project(latest, draft),
            merge_revision: saved.edit_revision,
          }),
        ),
      );
      if (removed) choose("");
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
  async function accept(cue: Cue) {
    if (!saved || draft || busy || !cue.audio || heard !== cue.audio) return;
    stop();
    working(true);
    fail("");
    report("");
    try {
      receive(
        normalize(
          await post<Library>("/api/scenes/accept-take", {
            id: cue.id,
            revision: saved.revision,
            expected: saved.sounds?.[cue.id]?.expected,
          }),
        ),
      );
      report(tr("saved"));
    } catch (e) {
      fail(message(e, t));
      refresh((n) => n + 1);
    } finally {
      working(false);
    }
  }
  async function generate(request: Cue | Cue[]) {
    if (!saved || !sc || draft) return;
    stop();
    fail("");
    report("");
    const single = Array.isArray(request) ? undefined : request;
    const pending = single && auto ? { cue: single.id } : undefined;
    autoplay.current = pending;
    const result = await recordings.command(
      single ? "single" : "missing",
      single?.id ?? sc.id,
      saved.edit_revision,
    );
    if (pending && autoplay.current === pending) {
      const job = result?.items?.find((item) => item.cue === pending.cue);
      autoplay.current = job ? { cue: pending.cue, job: job.id } : undefined;
    }
  }
  const done = recordings.completed.map((item) => item.id).join(",");
  const applyTakes = useEffectEvent((next: Library) => {
    if (!saved || saved.edit_revision !== next.edit_revision) return;
    receive(next);
    const pending = autoplay.current;
    if (
      !pending?.job ||
      !recordings.completed.some((item) => item.id === pending.job)
    )
      return;
    autoplay.current = undefined;
    const selected = sc?.cues.find((q) => q.id === cue) ?? sc?.cues[0];
    if (
      !auto ||
      draft ||
      preview ||
      selected?.id !== pending.cue ||
      !next.ready?.[pending.cue]
    )
      return;
    const take = next.episodes
      .flatMap((e) => e.scenes)
      .find((s) => s.id === sc?.id)
      ?.cues.find((q) => q.id === pending.cue);
    if (take?.audio) play({ mode: "listen", cue: take });
  });
  useEffect(() => {
    if (!done) return;
    let active = true;
    void loadLibrary().then(
      (next) => {
        if (active) applyTakes(next);
      },
      (e) => {
        if (active) fail(message(e, t));
      },
    );
    return () => {
      active = false;
    };
  }, [done, t]);
  useReportSaveStatus(!!draft, busy);
  const guard = useDraftGuard(!!draft, busy, { save, reset });
  const position = sc ? ep!.scenes.indexOf(sc) : ep ? episodes.indexOf(ep) : -1;
  const count = sc ? ep!.scenes.length : episodes.length;
  const record = sc ?? ep;
  const field = (
    key: string,
    value: string | undefined,
    apply: (v: string) => void,
  ) => (
    <AIField key={key} label={tr(key)}>
      {key === "title" ? (
        <input
          type="text"
          required
          value={value ?? ""}
          onChange={(e) => apply(e.target.value)}
        />
      ) : (
        <textarea
          rows={3}
          value={value ?? ""}
          placeholder={key === "viewerRole" ? tr("defaultRole") : undefined}
          onChange={(e) => apply(e.target.value)}
        />
      )}
    </AIField>
  );
  const footer = (
    <footer className="pult-actions">
      {playbackNotice === "audioError" ? (
        <span className="field-error" role="alert">
          {tr("audioError")}
        </span>
      ) : error ? (
        <span className="field-error" role="alert" tabIndex={-1}>
          {error}
        </span>
      ) : (
        <span role="status" className={draft ? "pult-dirty" : "pult-success"}>
          {draft
            ? draft.kind === "episode" && !removed
              ? tr("saveEpisode")
              : t("pult.unsaved")
            : playbackNotice === "finished"
              ? tr("finished")
              : status}
        </span>
      )}
      {error && (
        <Button
          disabled={busy}
          onClick={() =>
            guard.request(() => {
              reset();
              refresh((n) => n + 1);
            }, true)
          }
        >
          {tr("reload")}
        </Button>
      )}
      {editing && (
        <>
          <Button disabled={busy || !draft} onClick={guard.cancel}>
            {t("dict.cancel")}
          </Button>
          <Button
            disabled={busy || !draft}
            variant="primary"
            onClick={() => void save()}
          >
            {t("dict.save")}
          </Button>
        </>
      )}
    </footer>
  );
  const list = (
    <SceneTree
      episodes={episodes}
      disabled={busy || !saved}
      current={id}
      onSelect={(next) => {
        if (next !== id) guard.request(() => open(next));
      }}
      onCreate={() => guard.request(newEpisode)}
    />
  );
  const ordering = (
    <div className="scene-row">
      <Button
        title={tr("earlier")}
        aria-label={tr("earlier")}
        disabled={position <= 0}
        onClick={() => order(-1)}
      >
        ↑
      </Button>
      <Button
        title={tr("later")}
        aria-label={tr("later")}
        disabled={position >= count - 1}
        onClick={() => order(1)}
      >
        ↓
      </Button>
      <Button variant="danger" onClick={() => order(0)}>
        {tr("remove")}
      </Button>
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
            items={tabs.map((id) => ({ id, label: id === "live" ? t("nav.live") : tr(id) }))}
            selected={tab}
            onSelect={(next) => {
              if (!busy)
                guard.request(() => {
                  stop();
                  select(next);
                  fail("");
                  report("");
                });
            }}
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
          {tab === "live" ? (
            <SceneDock initialScene={sc?.id} embedded />
          ) : !saved ? (
            <>
              {!error && <p role="status">{t("ai.state.loading")}</p>}
              {footer}
            </>
          ) : tab === "settings" && lib ? (
            <div className="pult-page">
              <h2 className="pult-title">{tr("actionPolicy")}</h2>
              <fieldset disabled={busy} className="ai-fields pult-scroll">
                <p className="field-hint">{tr("policyInfo")}</p>
                {(["drop_awards", "drop_progress"] as const).map((key) => (
                  <label key={key} className="checkbox">
                    <input
                      type="checkbox"
                      checked={!lib.policy[key]}
                      onChange={() =>
                        edit({
                          kind: "settings",
                          value: { ...lib.policy, [key]: !lib.policy[key] },
                        })
                      }
                    />
                    <span>{tr(key.slice(5))}</span>
                  </label>
                ))}
                <p className="field-hint">{tr("drop")}</p>
              </fieldset>
              {footer}
            </div>
          ) : (
            <SplitPane
              name="scenes"
              detail={editing}
              onBack={() => {
                if (!busy) guard.request(() => open(""));
              }}
              list={list}
            >
              {!record || !ep ? (
                <p className="empty-state">
                  {removed
                    ? tr("pendingRemoval")
                    : episodes.length
                      ? tr("select")
                      : tr("empty")}
                </p>
              ) : (
                <>
                  <h2 className="pult-title">
                    <span>{record.title || tr(sc ? "scene" : "episode")}</span>
                    {!sc && (
                      <Button
                        variant="primary"
                        disabled={busy || !!draft}
                        onClick={() => newScene(ep)}
                      >
                        {tr("newScene")}
                      </Button>
                    )}
                  </h2>
                  {sc && (
                    <Tabs
                      items={sections.map((id) => ({ id, label: tr(id) }))}
                      selected={section}
                      onSelect={(next) => {
                        if (!busy && section !== next) {
                          stop();
                          show(next);
                        }
                      }}
                      label={tr("scene")}
                      idPrefix="scene-detail"
                      className="audience-tabs console-tabs"
                    />
                  )}
                  <fieldset
                    key={record.id + section}
                    disabled={busy || !runtime.config}
                    className="ai-fields pult-scroll scene-fields"
                    role={sc ? "tabpanel" : undefined}
                    id={sc ? "scene-detail-" + section + "-panel" : undefined}
                    aria-labelledby={
                      sc ? "scene-detail-" + section + "-tab" : undefined
                    }
                  >
                    {!sc ? (
                      <>
                        {(
                          [
                            "title",
                            "description",
                            "context",
                            "streamer",
                            "viewers",
                          ] as const
                        ).map((k) =>
                          field(
                            k === "streamer"
                              ? "streamerRole"
                              : k === "viewers"
                                ? "viewerRole"
                                : k,
                            ep[k],
                            (v) => changeEpisode({ [k]: v }),
                          ),
                        )}
                        {ordering}
                      </>
                    ) : section === "contextTab" ? (
                      <>
                        {(["title", "description", "context"] as const).map(
                          (k) =>
                            field(k, sc[k], (v) => changeScene({ [k]: v })),
                        )}
                        {ordering}
                      </>
                    ) : section === "participants" ? (
                      <>
                        <p className="field-hint">{tr("castHelp")}</p>
                        {!cast.length && <p>{tr("noCast")}</p>}
                        {cast.map((ch) => {
                          const included = Object.hasOwn(sc.cast, ch.id);
                          return (
                            <div key={ch.id} className="scene-person">
                              <label className="checkbox">
                                <input
                                  type="checkbox"
                                  checked={included}
                                  disabled={sc.cues.some(
                                    (q) => q.character === ch.id,
                                  )}
                                  onChange={() => {
                                    const next = { ...sc.cast };
                                    if (included) delete next[ch.id];
                                    else next[ch.id] = "";
                                    changeScene({
                                      cast: next,
                                      script_only: sc.script_only?.filter(
                                        (id) => id !== ch.id,
                                      ),
                                    });
                                  }}
                                />
                                <span>{ch.label}</span>
                              </label>
                              {included && (
                                <label className="checkbox">
                                  <input
                                    type="checkbox"
                                    checked={
                                      sc.script_only?.includes(ch.id) ?? false
                                    }
                                    onChange={(e) =>
                                      changeScene({
                                        script_only: e.target.checked
                                          ? [...(sc.script_only ?? []), ch.id]
                                          : sc.script_only?.filter(
                                              (id) => id !== ch.id,
                                            ),
                                      })
                                    }
                                  />
                                  <span>
                                    {tr("scriptOnly")} · {ch.label}
                                  </span>
                                </label>
                              )}
                              {included && !sc.script_only?.includes(ch.id) && (
                                <AIField
                                  label={tr("knowledge") + " · " + ch.label}
                                >
                                  <textarea
                                    rows={2}
                                    value={sc.cast[ch.id]}
                                    onChange={(e) =>
                                      changeScene({
                                        cast: {
                                          ...sc.cast,
                                          [ch.id]: e.target.value,
                                        },
                                      })
                                    }
                                  />
                                </AIField>
                              )}
                            </div>
                          );
                        })}
                      </>
                    ) : (
                      <ScriptEditor
                        scene={sc}
                        actors={actors}
                        update={changeScene}
                        dirty={!!draft}
                        library={saved}
                        rehearse={() => {
                          notice(undefined);
                          report("");
                          rehearse(sc.cues, 0);
                        }}
                        playing={
                          preview?.mode === "listen"
                            ? preview.cue.id
                            : undefined
                        }
                        seek={rehearsal ? seek : undefined}
                        stopRehearsal={rehearsal ? stop : undefined}
                        listen={listen}
                        heard={heard}
                        accept={accept}
                        auto={auto}
                        setAuto={(value) => {
                          setAuto(value);
                          writePreference(autoKey, String(value));
                        }}
                        generate={generate}
                        selected={cue}
                        select={(value) => {
                          stop();
                          setCue(value);
                        }}
                        chooseCast={() => {
                          stop();
                          show("participants");
                        }}
                      />
                    )}
                  </fieldset>
                </>
              )}
              {preview && (
                <LocalPlayback
                  key={preview.mode}
                  seek={seek}
                  playback={preview}
                  advance={advance}
                  stop={stop}
                  failed={() => {
                    play(undefined);
                    notice("audioError");
                  }}
                />
              )}
              {(editing || error || status) && footer}
            </SplitPane>
          )}
        </div>
        <RecordingPanel library={saved} />
      </div>
      {guard.dialog}
    </section>
  );
}
