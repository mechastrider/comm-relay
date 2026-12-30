import { validateDraft, type DraftActions } from "../../components/useDraftGuard";
import { mergeEdits } from "../settings/mergeEdits";
import { useViewState } from "../../app/navigation";
import { SplitPane } from "../../components/SplitPane";
import { JournalNav } from "../../components/JournalNav";
import { Link } from "react-router";
import { testSpeech, type SpeechTest } from "./speech-test";
import { HistorySummary } from "./HistorySummary";
import { JobAudit } from "./JobAudit";
import {
  describeFailure,
  describeReason,
  describeProviderTestError,
  translateAIError,
} from "./errors";
import {
  useCallback,
  type Ref,
  useImperativeHandle,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useRuntime } from "../../app/runtime";
import { useLocale } from "../../app/locale";
import { useReportSaveStatus } from "../../app/save-status";
import { ApiError, request, post } from "../../services/api";
import { Tabs } from "../../components/Tabs";
import { Button, IconButton } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { defaultDecisionsModel } from "./types";
import { AIFields } from "./AIFields";
import { firstAIErrorTarget, focusAIError } from "./error-focus";
import type { AIPage, AISettings, AIJob } from "./types";

export function AIMessages({
  onDirtyChange,
  surface,
  dock = false,
  profile,
  actionsRef,
  onCancel,
  onBusyChange,
  queueView,
}: {
  dock?: boolean;
  profile?: "llm" | "tts";
  actionsRef?: Ref<DraftActions>;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
  queueView?: "review" | "recent";
  surface: "providers" | "queue" | "characters" | "commands" | "speech";
  onDirtyChange: (value: boolean) => void;
}) {
  const runtime = useRuntime();
  const { t } = useLocale();
  const baseline = useRef<AISettings | null>(null);
  const [draft, setDraft] = useState<AISettings | null>(null);
  const [tab, setTab] = useState(
    surface === "queue" ? (queueView ?? "review") : "settings",
  );
  const [clearing, setClearing] = useState(false);
  const [pendingCapture, setPendingCapture] = useState<boolean | null>(null);
  const [page, setPage] = useState<AIPage | null>(null);
  const [older, setOlder] = useState<AIJob[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [reviews, setReviews] = useState<AIJob[]>([]);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [errorFocus, setErrorFocus] = useState(0);
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errorSummaryRef = useRef<HTMLParagraphElement>(null);
  const [test, setTest] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<
    | { kind: "success"; elapsedMs: number; resumeRequired?: boolean; speech?: SpeechTest }
    | { kind: "error"; message: string }
    | null
  >(null);
  const sampleHost = useRef<HTMLDivElement>(null);
  const sampleRequest = useRef<AbortController | null>(null);
  const [sampleStart, setSampleStart] = useState<number>();
  useEffect(() => () => sampleRequest.current?.abort(), [test]);
  const testCloseRef = useRef<HTMLButtonElement>(null);
  const [retryJob, setRetryJob] = useState<AIJob | null>(null);
  const viewKey = "ai-" + (queueView ?? surface);
  const [selected, setSelected] = useViewState<string | null>(
    viewKey + "-id",
    null,
  );
  // Return control only after the review dialog has released focus in this frame.
  const completion = useRef<{platform?: string; messageID?: string; state: string} | null>(null);
  useEffect(() => {
    if (selected || !completion.current) return;
    window.parent.postMessage(
      { type: "comm-relay:review-complete", ...completion.current },
      window.location.origin,
    );
    completion.current = null;
  }, [selected]);
  const value = draft ?? runtime.config?.ai_messages;
  const dirty = draft !== null;
  useReportSaveStatus(dirty, busy);
  useEffect(() => {
    onDirtyChange(dirty);
    onBusyChange?.(busy);
    return () => {
      onDirtyChange(false);
      onBusyChange?.(false);
    };
  }, [dirty, busy, onDirtyChange, onBusyChange]);
  useLayoutEffect(() => {
    if (!errorFocus) return;
    focusAIError(firstAIErrorTarget(formRef.current, errorSummaryRef.current));
  }, [errorFocus]);
  useLayoutEffect(() => {
    if (testResult?.kind === "success") testCloseRef.current?.focus();
  }, [testResult]);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const [next, pending] = await Promise.all([
      request<AIPage>("/api/ai-messages?limit=100", { signal }),
      request<AIPage>("/api/ai-messages?limit=100&state=review_pending", {
        signal,
      }),
    ]);
    setPage(next);
    setReviews(pending.items);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    const poll = async () => {
      if (loading || document.visibilityState === "hidden") return;
      loading = true;
      try {
        await refresh(controller.signal);
      } catch (cause) {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        loading = false;
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 2000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [refresh]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  async function run(action: () => Promise<void>, focusError = true) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await action();
      return true;
    } catch (cause) {
      if (cause instanceof ApiError) setFields(cause.fields);
      setError(cause instanceof Error ? cause.message : String(cause));
      if (focusError) setErrorFocus((token) => token + 1);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  function runProviderTest(profile: string | null) {
    if (!profile) return;
    void run(async () => {
      setTestResult(null);
      try {
        const controller = new AbortController();
        sampleRequest.current = controller;
        setSampleStart(undefined);
        const result = profile === "tts" && sampleHost.current
          ? await testSpeech(controller.signal, sampleHost.current, setSampleStart)
          : await post<SpeechTest>("/api/ai-messages/test", { profile });
        setTestResult({
          kind: "success",
          elapsedMs: result.elapsed_ms,
          speech: profile === "tts" ? result : undefined,
          resumeRequired: result.resume_required,
        });
      } catch (cause) {
        sampleRequest.current?.abort();
        setTestResult({
          kind: "error",
          message: describeProviderTestError(cause, t),
        });
      }
    }, false);
  }
  function reset() {
    setDraft(null);
    setFields({});
    setError("");
    setFeedback("");
  }
  useImperativeHandle(actionsRef, () => ({ save, reset }));
  async function save() {
    if (!value || !validateDraft(formRef.current)) return false;
    return run(async () => {
      await runtime.updateConfig(
        (latest) => {
          const fresh = latest.ai_messages ?? value;
          const before = baseline.current ?? fresh;
          const edit = <K extends keyof AISettings>(key: K) =>
            mergeEdits(before[key], value[key], fresh[key], t("settings.concurrentEdit"));
          const changes = surface === "providers"
            ? profile
              ? { [profile]: edit(profile) }
              : { llm: edit("llm"), tts: edit("tts") }
            : surface === "commands"
              ? { commands: edit("commands") }
              : surface === "characters"
                ? { characters: edit("characters") }
                : {
                    characters: edit("characters"),
                    secondary_check: edit("secondary_check"),
                    stream_context: edit("stream_context"),
                    limits: edit("limits"),
                    chat_context: edit("chat_context"),
                    external: edit("external"),moderation:edit("moderation"),dialogue:edit("dialogue"),
                    denylist: edit("denylist").map((x) => x.trim()).filter(Boolean),
                  };
          return {...latest,ai_messages:{...fresh,...changes}};
        },
        surface,
      );
      setDraft(null);
      setFields({});
      setFeedback(t("ai.saved"));
    });
  }
  function act(job: AIJob, action: string) {
    void run(async () => {
      const updated = await post<AIJob>("/api/ai-messages/" + action, {
        job_id: job.id,
        expected_revision: job.revision,
      });
      if (dock && (action === "approve" || action === "reject")) {
        completion.current = {
          platform: job.platform,
          messageID: job.message_id,
          state: updated.state,
        };
        setSelected(null);
      }
      setOlder((items) =>
        items.map((item) => (item.id === job.id ? updated : item)),
      );
      await refresh();
      setFeedback(t("ai.state." + updated.state));
      setSelected(null);
    }, false);
  }
  const review = reviews;
  const allJobs = [
    ...new Map(
      [...older, ...(page?.items ?? []), ...review].map((job) => [job.id, job]),
    ).values(),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const [kind, setKind] = useViewState(viewKey + "-kind", "");
  const [target, setTarget] = useViewState(viewKey + "-target", "");
  const jobs = (tab === "review" ? review : allJobs).filter(
    (job) =>
      (!kind || kind === (job.kind || "speech")) &&
      (!target || target === (job.target_id || job.prepared?.character_id)),
  );
  const current = jobs.find((job) => job.id === selected);
  const selectedRow = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    if (!dock && selectedRow.current?.clientWidth)
      selectedRow.current.scrollIntoView({ block: "nearest" });
  }, [current?.id, dock]);
  const historyDetail = tab === "recent" && current?.state !== "review_pending";
  const nextCursor = cursor ?? page?.next_cursor;
  if (!value)
    return <p role="status">{runtime.configError || t("state.loading")}</p>;
  const jobList = (
    <>
      <select
        aria-label={t("ai.kind")}
        value={kind}
        onChange={(event) => {
          setSelected(null);
          setKind(event.target.value);
        }}
      >
        <option value="">{t("ai.allKinds")}</option>
        <option value="speech">{t("interactive.speech")}</option>
        <option value="keyword_reaction">{t("keywords.title")}</option>
        <option value="host_reaction">{t("host.reaction")}</option>
        <option value="character_reply">{t("ai.direct")}</option>
      </select>
      <select
        aria-label={t("ai.character")}
        value={target}
        onChange={(event) => {
          setSelected(null);
          setTarget(event.target.value);
        }}
      >
        <option value="">{t("ai.allCharacters")}</option>
        {value.characters.map((ch) => (
          <option key={ch.id} value={ch.id}>
            {ch.label}
          </option>
        ))}
      </select>
      {tab === "recent" && <p className="field-hint">{t("ai.dispatchedHint")}</p>}
      {!page ? (
        <p role="status">{t("state.loading")}</p>
      ) : jobs.length === 0 ? (
        <p className="empty-state" role="status">
          {t(kind || target ? "pult.noResults" : tab === "review" ? "ai.reviewEmpty" : "ai.empty")}
        </p>
      ) : (
        <ul className="ai-jobs">
          {jobs.map((job) => (
            <li
              key={job.id}
              ref={current?.id === job.id ? selectedRow : null}
              className="panel ai-job"
              data-selected={current?.id === job.id}
            >
              <Button
                type="button"
                aria-pressed={job.id === current?.id}
                onClick={() => setSelected(job.id)}
              >
                {job.keyword?.name ||
                  t(
                    job.kind === "keyword_reaction"
                      ? "keywords.title"
                      : job.reaction
                        ? "host." + job.reaction
                        : job.kind === "character_reply"
                          ? "ai.direct"
                          : "interactive.speech",
                  )}{" "}
                · {job.character_name && job.character_name + " · "}
                {job.streamer && "🎙 "}{job.name} · {t("ai.state." + job.state)}
              </Button>
              <p>{job.prepared?.display_text ?? job.original_text}</p>
              <small>
                {new Date(job.created_at).toLocaleString()}{" "}
                {job.updated_at &&
                  [
                    "skipped",
                    "dispatched",
                    "failed",
                    "expired",
                    "rejected",
                    "canceled",
                  ].includes(job.state) &&
                  " · " +
                    (Date.parse(job.updated_at) - Date.parse(job.created_at)) +
                    " ms"}{" "}
              </small>
              {job.error_code && (
                <p className="field-error">{describeFailure(job, t)}</p>
              )}
              {job.retryable && job.state === "failed" && (
                <IconButton
                  type="button"
                  className="icon-btn--compact has-tooltip"
                  aria-label={t("ai.retry")}
                  disabled={busy || page?.service_state !== "ready"}
                  onClick={() => setRetryJob(job)}
                >
                  <span aria-hidden="true">↻</span>
                  <span className="ui-tooltip" role="tooltip">
                    {t("ai.retry")}
                  </span>
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {tab === "recent" && !dock && page && (
        <label>
          <input
            type="checkbox"
            checked={pendingCapture ?? !!page.capture}
            disabled={busy}
            onChange={(event) => {
              const enabled = event.target.checked;
              void run(async () => {
                setPendingCapture(enabled);
                try {
                  await post("/api/ai-messages/capture", { enabled });
                  await refresh();
                } finally {
                  setPendingCapture(null);
                }
              }, false);
            }}
          />
          {t("ai.capture")}
        </label>
      )}
      {tab === "recent" && nextCursor && (
        <Button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const next = await request<AIPage>(
                "/api/ai-messages?limit=100&before_id=" +
                  encodeURIComponent(nextCursor),
              );
              setOlder((previous) => [...previous, ...next.items]);
              setCursor(next.next_cursor ?? "");
            }, false)
          }
        >
          {t("ai.more")}
        </Button>
      )}
      {tab === "recent" && !dock && (
        <Button
          type="button"
          variant="danger"
          disabled={busy}
          onClick={() => setClearing(true)}
        >
          {t("ai.clear")}
        </Button>
      )}
    </>
  );
  const detailTitle = t(historyDetail ? "ai.historyDetail" : "ai.review");
  const actions = current && (
    <>
      {current.state === "review_pending" ? (
        <>
          <Button
            type="button"
            variant="primary"
            disabled={busy}
            onClick={() => act(current, "approve")}
          >
            {t("ai.approve")}
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => act(current, "reject")}
          >
            {t("ai.reject")}
          </Button>
        </>
      ) : (
        ![
          "dispatched",
          "skipped",
          "rejected",
          "expired",
          "canceled",
          "failed",
        ].includes(current.state) && (
          <Button
            type="button"
            disabled={busy}
            onClick={() => act(current, "cancel")}
          >
            {t("ai.cancel")}
          </Button>
        )
      )}
      <Button type="button" onClick={() => setSelected(null)}>
        {t("ai.close")}
      </Button>
    </>
  );
  const body = (
    <>
      {error && (
        <p role="alert" className="field-error">
          {translateAIError(error, t)}
        </p>
      )}
      {current && historyDetail && (
        <div className="ai-history-detail">
          <HistorySummary job={current} dock={dock} />
          <JobAudit
            key={current.id}
            id={current.id}
            revision={current.revision}
            dock={dock}
            addressed={current.kind === "character_reply"}
            history
          />
          <SpeechMetrics metrics={current.stage_timings} />
          {current.stage_timings?.queue != null && (
            <small>
              {t("ai.queueTime")} {current.stage_timings.queue} ms
            </small>
          )}
          {!!current.usage?.length && (
            <details>
              <summary>{t("ai.usage")}</summary>
              <pre>{JSON.stringify(current.usage, null, 2)}</pre>
            </details>
          )}
        </div>
      )}
      {current && !historyDetail && (
        <>
          <p>
            {current.keyword && current.keyword.name + " · "}
            {current.character_name && current.character_name + " · "}
            {current.name} · {t("ai.state." + current.state)}
          </p>
          <h3>{t("ai.original")}</h3>
          <p>{current.original_text}</p>
          <h3>{t("ai.display")}</h3>
          <p>{current.prepared?.display_text}</p>
          <h3>{t("ai.spoken")}</h3>
          <p>{current.prepared?.segments.map((s) => s.text).join(" ")}</p>
          <p>
            {current.prepared?.character_id} / {current.prepared?.image_id}
          </p>
          {current.presentation.image_asset && (
            <img
              className="ai-preview"
              alt={current.prepared?.image_id ?? ""}
              src={
                "/overlay/assets/" +
                encodeURIComponent(current.presentation.image_asset)
              }
            />
          )}
          <p>{describeReason(current, t)}</p>
          <JobAudit
            key={current.id}
            id={current.id}
            revision={current.revision}
            dock={dock}
            addressed={current.kind === "character_reply"}
          />
          <SpeechMetrics metrics={current.stage_timings} />
          {current.stage_timings?.queue != null && (
            <p>
              {t("ai.queueTime")} {current.stage_timings.queue} ms
            </p>
          )}
          {current.error_code && (
            <small>{t("ai.jobId", { id: current.id })}</small>
          )}
          {current.error_code && (
            <p role="alert" className="field-error">
              {describeFailure(current, t)}
            </p>
          )}
          {current.review_expires_at && (
            <p>
              {t("ai.expires")}:{" "}
              {Math.max(
                0,
                Math.ceil(
                  (Date.parse(current.review_expires_at) - Date.now()) / 1000,
                ),
              )}{" "}
              {t("ai.seconds")}
            </p>
          )}
          <p>
            {t("ai.usage")}:{" "}
            {current.usage?.length
              ? JSON.stringify(current.usage)
              : t("ai.unknown")}
          </p>
        </>
      )}
    </>
  );
  return (
    <div className="ai-workspace">
      {surface === "queue" && !queueView && (
        <Tabs
          items={["review", "recent"].map((name) => ({
            id: name,
            label:
              t("ai." + name) +
              (name === "review" ? ` (${review.length})` : ""),
          }))}
          selected={tab}
          onSelect={(next) => {
            setSelected(null);
            setTab(next);
          }}
          label={t("ai.title")}
          idPrefix="ai"
          className="dialog-tabs settings-platform-tabs"
        />
      )}
      {(surface === "speech" || surface === "queue") && (
        <div className="ai-service-bar">
          <div className="ai-actions">
            <p className="field-hint" role="status">
              {t("ai.service")}:{" "}
              {t(
                "ai.state." +
                  ((surface === "speech" ? page?.speech_state : undefined) ??
                    page?.service_state ??
                    "loading"),
              )}
            </p>
            {surface === "speech" && (
              <Link className="btn-physical btn-small" to="/settings/providers">
                {t("ai.configureProviders")} <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
          {tab !== "settings" && !current && error && (
            <p role="alert" className="field-error">
              {translateAIError(error, t)}
            </p>
          )}
          {tab !== "settings" && feedback && <p role="status">{feedback}</p>}
          <div className="ai-actions">
            <Button
              type="button"
              variant="danger"
              disabled={busy || page?.service_state === "paused"}
              onClick={() =>
                void run(async () => {
                  await post("/api/ai-messages/stop", {});
                  await refresh();
                  setFeedback(t("ai.stopped"));
                })
              }
            >
              {t("ai.stop")}
            </Button>
            {page?.service_state !== "ready" && (
              <Button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await post("/api/ai-messages/resume", {});
                    await refresh();
                    setFeedback(t("ai.resumed"));
                  })
                }
              >
                {t("ai.resume")}
              </Button>
            )}
          </div>
        </div>
      )}
      <section
        id={`ai-${tab}-panel`}
        role={surface === "queue" && !queueView ? "tabpanel" : undefined}
        aria-labelledby={
          surface === "queue" && !queueView ? `ai-${tab}-tab` : undefined
        }
      >
        {tab === "settings" ? (
          <form
            ref={formRef}
            className="settings-section__form ai-form"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <fieldset disabled={busy} className="ai-fields">
              <AIFields
                value={value}
                change={(next) => {
                  if (!draft) baseline.current = value;
                  setDraft(next);
                  setFeedback("");
                  setError("");
                  setFields({});
                }}
                surface={surface}
                profileKind={profile}
                testDecisions={dirty || busy ? undefined : () => {
                  setTestResult(null);
                  setTest("decisions");
                }}
                errors={fields}
                savedProviders={runtime.config?.ai_messages}
              />
            </fieldset>
            <div className="pult-actions ai-save">
              {Object.entries(fields).map(([key, message]) => (
                <p
                  key={key}
                  role="alert"
                  className="field-error"
                  data-ai-error
                  tabIndex={-1}
                >
                  {translateAIError(message, t)}
                </p>
              ))}
              {error && (
                <p
                  ref={errorSummaryRef}
                  role="alert"
                  tabIndex={-1}
                  data-ai-error-summary
                  className="field-error"
                >
                  {translateAIError(error, t)}
                </p>
              )}
              {feedback && <p role="status">{feedback}</p>}
              {dirty && !error && (
                <span className="pult-dirty">{t("settings.sectionDirty")}</span>
              )}
              {surface === "providers" &&
                (["llm", "tts"] as const)
                  .filter((k) => !profile || profile === k)
                  .map((profile) => (
                    <Button
                      key={profile}
                      type="button"
                      disabled={busy || dirty}
                      onClick={(event) => {
                        event.currentTarget.focus();
                        setTestResult(null);
                        setTest(profile);
                      }}
                    >
                      {t("ai.test")} {profile.toUpperCase()}
                    </Button>
                  ))}
              <Button
                type="button"
                disabled={busy || !dirty}
                onClick={onCancel ?? reset}
              >
                {t("pult.undo")}
              </Button>
              <Button type="submit" variant="primary" disabled={busy || !dirty}>
                {t(busy ? "shell.saving" : "catalog.save")}
              </Button>
            </div>
          </form>
        ) : dock ? (
          <>
            {jobList}
            <Dialog
              id="ai-review"
              open={!!current}
              onClose={() => setSelected(null)}
              title={detailTitle}
              actions={actions}
            >
              {body}
            </Dialog>
          </>
        ) : (
          <SplitPane
            name={viewKey}
            initial={0.45}
            list={jobList}
            detail={!!current}
            onBack={() => setSelected(null)}
            ready={!!page}
          >
            {current ? (
              <section
                className="pult-page"
                id="ai-review"
                aria-label={detailTitle}
              >
                <header className="pult-title">
                  {detailTitle}
                  <JournalNav
                    entries={jobs}
                    current={current.id}
                    select={setSelected}
                    busy={busy}
                  />
                </header>
                <div key={current.id} className="pult-scroll">
                  {body}
                </div>
                <div className="pult-actions">{actions}</div>
              </section>
            ) : jobs.length > 0 ? (
              <p className="empty-state">{t("pult.select")}</p>
            ) : null}
          </SplitPane>
        )}
      </section>
      <Dialog
        id="ai-clear-history"
        open={clearing}
        onClose={() => setClearing(false)}
        title={t("ai.clear")}
        actions={
          <>
            <Button onClick={() => setClearing(false)}>
              {t("dialog.cancel")}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                setClearing(false);
                void run(async () => {
                  await post("/api/ai-messages/clear-history", {});
                  setSelected(null);
                  setOlder([]);
                  setCursor(null);
                  await refresh();
                }, false);
              }}
            >
              {t("catalog.delete")}
            </Button>
          </>
        }
      >
        <p>{t("ai.clearWarning")}</p>
      </Dialog>
      <Dialog
        id="ai-paid-retry"
        title={t("ai.retry")}
        open={!!retryJob}
        onClose={() => setRetryJob(null)}
        actions={
          <>
            <Button onClick={() => setRetryJob(null)}>{t("ai.close")}</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (retryJob) act(retryJob, "retry");
                setRetryJob(null);
              }}
            >
              {t("ai.retry")}
            </Button>
          </>
        }
      >
        <p>{retryJob?.original_text}</p>
      </Dialog>
      <Dialog
        id="ai-paid-test"
        open={test !== null}
        onClose={() => {
          if (!busy) setTest(null);
        }}
        title={t(test === "decisions" ? "ai.decisionsTest" : "ai.test")}
        actions={
          <>
            <Button
              ref={testCloseRef}
              type="button"
              variant={testResult?.kind === "success" ? "primary" : "secondary"}
              disabled={busy}
              onClick={() => setTest(null)}
            >
              {t("ai.close")}
            </Button>
            {testResult?.kind !== "success" && (
              <Button
                type="button"
                variant="primary"
                disabled={busy}
                onClick={() => runProviderTest(test)}
              >
                {t("ai.testConfirm")}
              </Button>
            )}
          </>
        }
      >
        {test === "decisions" && (
          <p>{t("ai.decisionsModel")} · {value.llm.decisions_model?.trim() || defaultDecisionsModel}</p>
        )}
        {testResult?.kind === "error" && (
          <p role="alert" className="field-error">
            {testResult.message}
          </p>
        )}
        <div role="status">
          {busy && t("ai.testPending")}
          {testResult?.kind === "success" &&
            t("ai.testSuccess", { elapsed: testResult.elapsedMs })}
        </div>
        {test === "tts" && <div ref={sampleHost} role="group" aria-label={t("characters.listen")} />}
        {test && testResult?.kind === "success" && testResult.speech?.audio &&
          <SpeechSample result={testResult.speech} start={sampleStart} />}
        {testResult?.kind === "success" && testResult.resumeRequired && (
          <p>
            {t("ai.resumeAfterTest")}{" "}
            <Link to="/interactive/queue">{t("interactive.queue")}</Link>
          </p>
        )}
        {!busy && testResult?.kind !== "success" && <p>{t(test === "decisions" ? "ai.decisionsTestHint" : test === "tts" ? "speech.testHint" : "ai.testHint")}</p>}
      </Dialog>
    </div>
  );
}

function SpeechMetrics({ metrics }: { metrics?: Record<string, number> }) {
  const { t } = useLocale();
  if (!metrics || metrics.characters == null) return null;
  return <dl className="speech-metrics">
    {["prepare", "verify", "connect", "first_audio", "synthesize", "playback_start", "characters"].map(key =>
      metrics[key] != null && <div key={key}>
        <dt>{t("speech." + key)}</dt>
        <dd>{key === "characters" ? metrics[key] : t("speech.ms", { value: metrics[key] })}</dd>
      </div>)}
  </dl>;
}

function SpeechSample({ result, start }: { result: SpeechTest; start?: number }) {
  const { t } = useLocale();
  return <>
    <p>{result.model} · {t("speech.seconds", { value: result.duration_seconds?.toFixed(2) ?? "" })}</p>
    <SpeechMetrics metrics={result.metrics} />
    {start != null && <p>{t("speech.sampleStart", { value: start })}</p>}
    {result.socket_closed && <p>{t("speech.closed")}</p>}
    <p className="field-hint">{t("speech.replay")}</p>

  </>;
}
