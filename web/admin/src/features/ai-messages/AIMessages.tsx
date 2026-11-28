import { describeFailure, translateAIError } from "./errors";
import {
  useCallback,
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
import { AIFields, type ImageCommand } from "./AIFields";
import { firstAIErrorTarget, focusAIError } from "./error-focus";
import type { AIPage, AISettings, AIJob } from "./types";

export function AIMessages({
  onDirtyChange,
  surface,
  dock = false,
}: {
  dock?: boolean;
  surface: "providers" | "queue" | "characters" | "commands" | "speech";
  onDirtyChange: (value: boolean) => void;
}) {
  const runtime = useRuntime();
  const { t } = useLocale();
  const [draft, setDraft] = useState<AISettings | null>(null);
  const [enabledDraft, setEnabledDraft] = useState<boolean | null>(null);
  const [tab, setTab] = useState(surface === "queue" ? "review" : "settings");
  const [page, setPage] = useState<AIPage | null>(null);
  const [older, setOlder] = useState<AIJob[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [reviews, setReviews] = useState<AIJob[]>([]);
  const [commands, setCommands] = useState<ImageCommand[]>([]);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [errorFocus, setErrorFocus] = useState(0);
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errorSummaryRef = useRef<HTMLParagraphElement>(null);
  const [test, setTest] = useState<string | null>(null);
  const [retryJob, setRetryJob] = useState<AIJob | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const value = draft ?? runtime.config?.ai_messages;
  const enabled =
    enabledDraft ?? runtime.config?.features?.experimental_ai_messages ?? false;
  const dirty = draft !== null || enabledDraft !== null;
  useReportSaveStatus(dirty, busy);
  useEffect(() => {
    onDirtyChange(dirty || busy);
    return () => onDirtyChange(false);
  }, [dirty, busy, onDirtyChange]);
  useLayoutEffect(() => {
    if (!errorFocus) return;
    focusAIError(firstAIErrorTarget(formRef.current, errorSummaryRef.current));
  }, [errorFocus]);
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
    void request<{ commands: ImageCommand[] }>("/api/commands", {
      signal: controller.signal,
    })
      .then((result) => setCommands(result.commands))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : String(cause));
      });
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
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await action();
    } catch (cause) {
      if (cause instanceof ApiError) setFields(cause.fields);
      setError(cause instanceof Error ? cause.message : String(cause));
      if (focusError) setErrorFocus((token) => token + 1);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  function save() {
    if (!value) return;
    void run(async () => {
      await runtime.updateConfig(
        (latest) => ({
          ...latest,
          features: {
            ...latest.features,
            experimental_ai_messages:
              surface === "speech"
                ? enabled
                : !!latest.features?.experimental_ai_messages,
          },
          ai_messages: {
            ...(latest.ai_messages ?? value),
            ...(surface === "providers"
              ? { llm: value.llm, tts: value.tts }
              : surface === "commands"
                ? { commands: value.commands }
                : surface === "characters"
                  ? { characters: value.characters }
                  : {
                      characters: value.characters,
                      stream_context: value.stream_context,
                      limits: value.limits,
                      denylist: value.denylist
                        .map((x) => x.trim())
                        .filter(Boolean),
                    }),
          },
        }),
        surface,
      );
      setDraft(null);
      setEnabledDraft(null);
      setFields({});
      setFeedback(t("ai.saved"));
      await refresh();
    });
  }
  function act(job: AIJob, action: string) {
    void run(async () => {
      const updated = await post<AIJob>("/api/ai-messages/" + action, {
        job_id: job.id,
        expected_revision: job.revision,
      });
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
  const [kind, setKind] = useState("");
  const [target, setTarget] = useState("");
  const jobs = (tab === "review" ? review : allJobs).filter(
    (job) =>
      (!kind || kind === (job.kind || "speech")) &&
      (!target || target === job.target_id),
  );
  const current = allJobs.find((job) => job.id === selected);
  const nextCursor = cursor ?? page?.next_cursor;
  if (!value)
    return <p role="status">{runtime.configError || t("state.loading")}</p>;
  return (
    <div className="ai-workspace">
      {surface === "queue" && (
        <Tabs
          items={["review", "recent"].map((name) => ({
            id: name,
            label:
              t("ai." + name) +
              (name === "review" ? ` (${review.length})` : ""),
          }))}
          selected={tab}
          onSelect={setTab}
          label={t("ai.title")}
          idPrefix="ai"
          className="dialog-tabs settings-platform-tabs"
        />
      )}
      {(surface === "speech" || surface === "queue") && (
        <div className="ai-service-bar">
          <p className="field-hint" role="status">
            {t("ai.service")}:{" "}
            {t("ai.state." + (page?.service_state ?? "loading"))}
          </p>
          {tab !== "settings" && error && (
            <p role="alert" className="field-error">
              {translateAIError(error, t)}
            </p>
          )}
          {tab !== "settings" && feedback && <p role="status">{feedback}</p>}
          <div className="ai-actions">
            <Button
              type="button"
              disabled={
                busy ||
                (!runtime.config?.features?.experimental_ai_messages &&
                  !value.commands?.some((cmd) => cmd.enabled))
              }
              onClick={() =>
                void run(async () => {
                  await runtime.updateConfig(
                    (latest) => ({
                      ...latest,
                      features: {
                        ...latest.features,
                        experimental_ai_messages: false,
                      },
                      ai_messages: latest.ai_messages && {
                        ...latest.ai_messages,
                        commands: latest.ai_messages.commands?.map((cmd) => ({
                          ...cmd,
                          enabled: false,
                        })),
                      },
                    }),
                    "stop",
                  );
                  setEnabledDraft(null);
                  await refresh();
                })
              }
            >
              {t("ai.disable")}
            </Button>
            {page?.service_state !== "ready" &&
              page?.service_state !== "disabled" && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await post("/api/ai-messages/resume", {});
                      await refresh();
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
        role={surface === "queue" ? "tabpanel" : undefined}
        aria-labelledby={surface === "queue" ? `ai-${tab}-tab` : undefined}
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
            {surface === "speech" && (
              <div className="panel ai-enable-panel">
                <div className="form">
                  <p className="field-hint">
                    {t("ai.notice")}{" "}
                    <a href="#/settings/providers">
                      {t("settings.section.providers")}
                    </a>
                  </p>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => setEnabledDraft(e.target.checked)}
                    />
                    <span>{t("ai.enable")}</span>
                  </label>
                </div>
              </div>
            )}
            <fieldset disabled={busy} className="ai-fields">
              <AIFields
                value={value}
                change={(next) => {
                  setDraft(next);
                  setFields({});
                }}
                runUpload={(action) => void run(action)}
                surface={surface}
                commands={commands}
                errors={fields}
                credentials={page?.credentials}
              />
            </fieldset>
            <div className="settings-section__actions ai-save">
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
              <Button type="submit" variant="primary" disabled={busy || !dirty}>
                {t("ai.save")}
              </Button>
              <Button
                type="button"
                disabled={busy || !dirty}
                onClick={() => {
                  setDraft(null);
                  setEnabledDraft(null);
                  setFields({});
                }}
              >
                {t("ai.reset")}
              </Button>
              {surface === "providers" &&
                (["llm", "tts"] as const).map((profile) => (
                  <Button
                    key={profile}
                    type="button"
                    disabled={busy || dirty}
                    onClick={() => setTest(profile)}
                  >
                    {t("ai.test")} {profile.toUpperCase()}
                  </Button>
                ))}
            </div>
          </form>
        ) : (
          <>
            <select
              aria-label={t("ai.kind")}
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              <option value="">{t("ai.allKinds")}</option>
              <option value="speech">{t("interactive.speech")}</option>
              <option value="character_reply">{t("ai.direct")}</option>
            </select>
            <select
              aria-label={t("ai.character")}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            >
              <option value="">{t("ai.allCharacters")}</option>
              {value.characters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.label}
                </option>
              ))}
            </select>
            <p className="field-hint">{t("ai.dispatchedHint")}</p>
            {!page ? (
              <p role="status">{t("state.loading")}</p>
            ) : jobs.length === 0 ? (
              <p className="notice">{t("ai.empty")}</p>
            ) : (
              <ul className="ai-jobs">
                {jobs.map((job) => (
                  <li key={job.id} className="panel ai-job">
                    <Button type="button" onClick={() => setSelected(job.id)}>
                      {job.name} · {t("ai.state." + job.state)}
                    </Button>
                    <p>{job.prepared?.display_text ?? job.original_text}</p>
                    <small>{new Date(job.created_at).toLocaleString()} </small>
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
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await post("/api/ai-messages/clear-history", {});
                    setOlder([]);
                    setCursor(null);
                    await refresh();
                  }, false)
                }
              >
                {t("ai.clear")}
              </Button>
            )}
          </>
        )}
      </section>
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
        onClose={() => setTest(null)}
        title={t("ai.test")}
        actions={
          <>
            <Button type="button" onClick={() => setTest(null)}>
              {t("ai.close")}
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const result = await post<Record<string, unknown>>(
                    "/api/ai-messages/test",
                    { profile: test },
                  );
                  setTest(null);
                  setFeedback(
                    t("ai.testSuccess") +
                      " " +
                      String(result.elapsed_ms) +
                      " ms",
                  );
                }, false)
              }
            >
              {t("ai.testConfirm")}
            </Button>
          </>
        }
      >
        <p>{t("ai.testHint")}</p>
        {error && (
          <p role="alert" className="field-error">
            {translateAIError(error, t)}
          </p>
        )}
      </Dialog>
      <Dialog
        id="ai-review"
        open={!!current}
        onClose={() => setSelected(null)}
        title={t("ai.review")}
        actions={
          current && (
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
          )
        }
      >
        {error && (
          <p role="alert" className="field-error">
            {translateAIError(error, t)}
          </p>
        )}
        {current && (
          <>
            <p>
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
            <p>{current.reason}</p>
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
      </Dialog>
    </div>
  );
}
