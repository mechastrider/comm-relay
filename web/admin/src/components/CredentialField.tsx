import { useEffect, useId, useState } from "react";
import { useLocale } from "../app/locale";
import { Button } from "./Button";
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

export function CredentialField({ kind, endpoint = "", connection = false, label }: { kind: string; endpoint?: string; connection?: boolean; label?: string }) {
  const { t } = useLocale();
  const id = useId();
  const slot = connection ? kind : kind + "-api-key";
  const [status, setStatus] = useState<Status>();
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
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
      setStatus(await credential(slot, endpoint, action, action === "replace" ? value : "", connection));
      setValue(""); setMessage("");
    } catch (error) {
      setMessage(error instanceof Error && error.message === "413" ? "ai.credentialTooLarge" : "ai.credentialError");
    }
    finally { setBusy(false); }
  }
  return <Field>
    {status?.source === "desktop" && <>
      <label htmlFor={id}>{t(label ?? "ai.credentialKey")}</label>
      <input id={id} type="password" autoComplete="new-password" value={value}
        onChange={e => setValue(e.target.value)} />
      <div className="ai-actions">
        <Button type="button" disabled={busy || !value} onClick={() => void act("replace")}>{t("ai.credentialSave")}</Button>
        <Button type="button" disabled={busy || status.state === "missing"} onClick={() => void act("delete")}>{t("ai.credentialDelete")}</Button>
      </div>
    </>}
    {status && status.source !== "desktop" && <>
      {label && <strong>{t(label)}</strong>}
      <p>{t("ai.source." + status.source)}</p>
      {!connection && <Button type="button" disabled={busy} onClick={() => void act("bind")}>{t("ai.credentialBind")}</Button>}
    </>}
    <span role="status">{message ? t(message) : status && t("ai.credential." + status.state)}</span>
    {(message || kind === "youtube-client-secret" || status?.state === "tokenPending" || status?.state === "unavailable" || (connection && status?.source === "file")) && <Button type="button" disabled={busy} onClick={() => void act(status?.state === "tokenPending" ? "retry" : "status")}>{t("ai.credentialRetry")}</Button>}
  </Field>;
}
