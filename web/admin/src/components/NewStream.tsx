import { Button } from "./Button";
import { Field } from "./Field";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "../app/locale";
import { post, request } from "../services/api";
import { TimerDuration } from "./TimerDuration";
import { Dialog } from "./Dialog";
export function NewStream({
  id = "new-stream-button",
  onStarted,
}: {
  id?: string;
  onStarted: () => void;
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState(false),
    [title, setTitle] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [initial, setInitial] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(false);
  const edited = useRef(false);
  useEffect(() => {
    if (!open) return;
    setLoadFailed(false);
    setInitial(0);
    const controller = new AbortController();
    void request<{ enabled: boolean; duration_minutes: number }>(
      "/api/sessions/timer",
      {
        signal: controller.signal,
      },
    )
      .then((timer) => {
        if (controller.signal.aborted) return;
        setInitial(timer.duration_minutes);
        setMinutes(timer.duration_minutes);
        setEnabled(timer.enabled);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [open, attempt]);
  useEffect(() => {
    if (!open) return;
    edited.current = false;
    setTitle("");
    const controller = new AbortController();
    void request<{ title?: string }>("/api/sessions/title-suggestion", {
      signal: controller.signal,
    })
      .then((body) => {
        if (!edited.current && body.title) setTitle(body.title);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [open]);
  const start = async () => {
    if (pending.current || !initial || (enabled && !minutes)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await post("/api/sessions/start", {
        title,
        timer: { enabled, duration_minutes: enabled ? minutes : initial },
      });
      setOpen(false);
      setDone(true);
      onStarted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        id={id}
        className="btn-small has-tooltip"
        type="button"
        onClick={() => {
          setError("");
          setInitial(0);
          setOpen(true);
        }}
      >
        <span>{t("stream.newStream")}</span>
        <span className="ui-tooltip" role="tooltip">
          {t("stream.newStreamHint")}
        </span>
      </Button>
      {done && (
        <span className="visually-hidden" role="status">
          {t("stream.newStreamDone")}
        </span>
      )}
      <Dialog
        id="new-stream-prompt"
        className="prompt-dialog"
        open={open}
        onClose={() => {
          if (!pending.current) setOpen(false);
        }}
        title={t("stream.newStreamTitle")}
        actions={
          <>
            <Button
              id="new-stream-prompt-cancel"
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              {t("dialog.cancel")}
            </Button>
            <Button
              variant="primary"
              id="new-stream-prompt-confirm"
              type="submit"
              form="new-stream-form"
              disabled={busy || !initial || (enabled && !minutes)}
            >
              {t("stream.newStreamConfirm")}
            </Button>
          </>
        }
      >
        <form
          id="new-stream-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void start();
          }}
        >
          <p>{t("stream.newStreamMessage")}</p>
          <Field>
            <label htmlFor="new-stream-title">
              {t("stream.newStreamName")}
            </label>
            <input
              id="new-stream-title"
              type="text"
              maxLength={140}
              autoFocus
              value={title}
              disabled={busy}
              aria-describedby="new-stream-title-hint"
              onChange={(event) => {
                edited.current = true;
                setTitle(event.target.value);
              }}
            />
            <p id="new-stream-title-hint" className="field-hint">
              {t("stream.newStreamNameHint")}
            </p>
          </Field>
          {loadFailed && (
            <div role="alert">
              {t("timer.failed")}{" "}
              <Button type="button" onClick={() => setAttempt((n) => n + 1)}>
                {t("timer.retry")}
              </Button>
            </div>
          )}
          {open && initial > 0 && (
            <fieldset className="stream-setup" disabled={busy}>
              <label className="checkbox">
                <input
                  id="new-stream-timer"
                  type="checkbox"
                  checked={enabled}
                  onChange={(event) => setEnabled(event.target.checked)}
                />
                {t("timer.title")}
              </label>
              <fieldset
                className="stream-setup"
                hidden={!enabled}
                disabled={!enabled}
              >
                <TimerDuration initial={initial} onChange={setMinutes} />
              </fieldset>
            </fieldset>
          )}
          {error && <p role="alert">{error}</p>}
        </form>
      </Dialog>
    </>
  );
}
