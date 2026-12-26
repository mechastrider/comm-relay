import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "../app/locale";
import { Button, IconButton } from "./Button";
import { Field } from "./Field";

interface Status { source: "desktop" | "file" | "env"; state: string }

async function credential(slot: string, endpoint: string, action: string, value = "", connection = false): Promise<Status> {
  const response = await fetch("/api/credentials/" + (connection ? "connection" : "provider"), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slot, endpoint, action, value }),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json() as Promise<Status>;
}

export function SavedCredential({id, busy, replaceRef, onReplace}: {
  id: string;
  busy: boolean;
  replaceRef: React.Ref<HTMLButtonElement>;
  onReplace: () => void;
}) {
  const { t } = useLocale();
  const replaceLabel = t("ai.credentialReplace");
  return <>
    <span id={id + "-status"} role="status" className="credential-saved"><span aria-hidden="true">✓</span> {t("ai.credentialSaved")}</span>
    <IconButton ref={replaceRef} type="button" className="has-tooltip" aria-label={replaceLabel}
      aria-describedby={id + "-status"} disabled={busy} onClick={onReplace}>
      <svg className="icon-btn__icon" viewBox="0 0 24 24" aria-hidden="true"
        fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="m15 6 3 3M5 19l4-1L19 8a2.1 2.1 0 0 0-3-3L6 15z" />
      </svg>
      <span className="ui-tooltip" aria-hidden="true">{replaceLabel}</span>
    </IconButton>
  </>;
}

function CredentialHelpTooltip({ id }: { id: string }) {
  const { t } = useLocale();
  const tip = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const tooltip = tip.current;
    const button = tooltip?.parentElement;
    const heading = button?.closest(".credential-heading");
    if (!tooltip || !button || !heading) return;
    const place = () => {
      if (!button.matches(":hover, :focus")) return;
      let top = 0, bottom = window.innerHeight;
      for (let parent = heading.parentElement; parent; parent = parent.parentElement) {
        if (getComputedStyle(parent).overflowY === "visible") continue;
        const bounds = parent.getBoundingClientRect();
        top = Math.max(top, bounds.top + parent.clientTop);
        bottom = Math.min(bottom, bounds.top + parent.clientTop + parent.clientHeight);
      }
      const bounds = heading.getBoundingClientRect();
      const above = bounds.top - top;
      const below = bottom - bounds.bottom;
      const gap = parseFloat(getComputedStyle(heading).getPropertyValue("--primitive-space-3"));
      tooltip.toggleAttribute("data-below", above < tooltip.offsetHeight + gap && below > above);
    };
    button.addEventListener("focus", place);
    button.addEventListener("mouseenter", place);
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    return () => {
      button.removeEventListener("focus", place);
      button.removeEventListener("mouseenter", place);
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, true);
    };
  }, []);
  return <span ref={tip} id={id} className="ui-tooltip" role="tooltip">{t("ai.keyHelpText")}</span>;
}

export function CredentialField({ kind, endpoint = "", connection = false, label, replacementLabel = "ai.credentialNewKey" }: {
  kind: string;
  endpoint?: string;
  connection?: boolean;
  label?: string;
  replacementLabel?: string;
}) {
  const { t } = useLocale();
  const id = useId();
  const slot = connection ? kind : kind + "-api-key";
  const [status, setStatus] = useState<Status>();
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const desktop = status?.source === "desktop";
  const ready = desktop && status.state === "ready";
  const showSummary = ready && !editing;
  const unsaved = status?.state === "unsaved";
  const fieldLabel = t(label ?? "ai.credentialKey");

  useLayoutEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (showSummary ? replaceRef.current : inputRef.current)?.focus();
  }, [editing, showSummary, status?.state]);
  useEffect(() => {
    let active = true;
    credential(slot, endpoint, "status", "", connection).then(result => {
      if (active) { setStatus(result); setMessage(""); }
    }).catch(() => { if (active) setMessage("ai.credentialReload"); });
    return () => { active = false; };
  }, [slot, endpoint, connection]);
  async function act(action: string) {
    setBusy(true);
    try {
      const result = await credential(slot, endpoint, action, action === "replace" ? value : "", connection);
      if ((action === "replace" && result.state === "ready") || (action === "delete" && result.state === "missing")) {
        moveFocus.current = true;
        setEditing(false);
        setValue("");
      }
      setStatus(result);
      setMessage("");
    } catch (error) {
      if (!connection && desktop && error instanceof Error && error.message === "409") {
        setStatus({ source: "desktop", state: "unsaved" });
        setValue("");
        setMessage("");
        return;
      }
      setMessage(error instanceof Error && error.message === "413" ? "ai.credentialTooLarge" : "ai.credentialError");
    }
    finally { setBusy(false); }
  }
  function changeEditing(next: boolean) {
    moveFocus.current = true;
    setValue("");
    setMessage("");
    setEditing(next);
  }
  const deleteLabel = t("ai.credentialDelete");
  const deleteButton = (
    <IconButton type="button" className="has-tooltip" aria-label={deleteLabel}
      disabled={busy} onClick={() => void act("delete")}>
      <svg className="icon-btn__icon" viewBox="0 0 24 24" aria-hidden="true"
        fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" />
      </svg>
      <span className="ui-tooltip" aria-hidden="true">{deleteLabel}</span>
    </IconButton>
  );
  return <Field role={desktop ? "group" : undefined} aria-labelledby={desktop ? id + "-label" : undefined}>
    {(desktop || label || !connection) && (
      <div className="ai-actions credential-heading">
        {desktop && !showSummary
          ? <label id={id + "-label"} htmlFor={id}>{editing ? t(replacementLabel) : fieldLabel}</label>
          : <span id={id + "-label"} className="form__label">{fieldLabel}</span>}
        {showSummary && <>
          <SavedCredential id={id} busy={busy} replaceRef={replaceRef} onReplace={() => changeEditing(true)} />
          {deleteButton}
        </>}
        {!connection && (
          <IconButton type="button" className="has-tooltip credential-help" aria-label={t("ai.keyHelp")}
            aria-expanded={helpOpen} aria-controls={id + "-help"} aria-describedby={id + "-help-tip"}
            onClick={() => setHelpOpen(!helpOpen)}>
            <svg className="icon-btn__icon" viewBox="0 0 24 24" aria-hidden="true"
              fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.2.9-1.2 1.8m0 3h.01" />
            </svg>
            <CredentialHelpTooltip id={id + "-help-tip"} />
          </IconButton>
        )}
      </div>
    )}
    {!connection && <p id={id + "-help"} className="field-hint credential-help-text" hidden={!helpOpen}>{t("ai.keyHelpText")}</p>}
    {desktop && !showSummary && !unsaved && <>
      <input ref={inputRef} id={id} type="password" autoComplete="off" value={value} disabled={busy}
        aria-describedby={message ? id + "-error" : undefined}
        onChange={e => setValue(e.target.value)} />
      <div className="ai-actions">
        <Button type="button" disabled={busy || !value} onClick={() => void act("replace")}>{t(editing || connection ? "ai.save" : "ai.credentialSave")}</Button>
        {editing && <Button type="button" disabled={busy} onClick={() => changeEditing(false)}>{t("dialog.cancel")}</Button>}
        {!editing && status.state !== "missing" && deleteButton}
      </div>
    </>}
    {status && status.source !== "desktop" && <>
      <p>{t("ai.source." + status.source)}</p>
      {!connection && !unsaved && <Button type="button" disabled={busy} onClick={() => void act("bind")}>{t("ai.credentialBind")}</Button>}
    </>}
    {status && !ready && <span role="status">{t("ai.credential." + status.state)}</span>}
    {message && <span id={id + "-error"} role="alert" className="field-error">{t(message)}</span>}
    {(message || unsaved || kind === "youtube-client-secret" || status?.state === "tokenPending" || status?.state === "unavailable" || (connection && status?.source === "file")) && <Button type="button" disabled={busy} onClick={() => void act(status?.state === "tokenPending" ? "retry" : "status")}>{t("ai.credentialRetry")}</Button>}
  </Field>;
}
