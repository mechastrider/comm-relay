import { useState, useEffect, useRef, useId, useLayoutEffect } from "react";
import { useLocale } from "../../app/locale";
import { post } from "../../services/api";
import { SavedCredential } from "../../components/CredentialField";
import { Field } from "../../components/Field";
import { copyText } from "../../services/clipboard";
import { Dialog } from "../../components/Dialog";
import { Button } from "../../components/Button";
import { AIField, AISection } from "./AIFields";
import type { AISettings } from "./types";

type Status = {
  state: string;
  last_request: string;
  failure: string;
  key_saved?: boolean;
};
const path = "/api/ai-messages/external-control";

export function ExternalDialogue({
  value,
  change,
}: {
  value: AISettings;
  change: (next: AISettings) => void;
}) {
  const { t } = useLocale();
  const [status, setStatus] = useState<Status>();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const replace = useRef<HTMLButtonElement>(null);
  const focusAfterHide = useRef(false);
  const [saved, setSaved] = useState(false);
  const [copyResult, setCopyResult] = useState<boolean>();
  const [secret, setSecret] = useState("");
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useLayoutEffect(() => {
    if (secret) input.current?.focus();
    else if (focusAfterHide.current) {
      focusAfterHide.current = false;
      replace.current?.focus();
    }
  }, [secret]);
  useEffect(() => {
    let active = true;
    const refresh = (inspect = false) =>
      void post<Status>(path, { inspect })
        .then((s) => {
          if (!active) return;
          setStatus(s);
          if (s.key_saved) setSaved(true);
        })
        .catch(() => {
          if (active) setStatus(undefined);
        });
    refresh(true);
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  const e = value.external ?? {
    enabled: false,
    name: t("external.streamer"),
    role: "",
    hide_question: false,
    recent_chat: false,
    cooldown_seconds: 3,
    requests_per_hour: 60,
  };
  const patch = (fields: Partial<typeof e>) =>
    change({ ...value, external: { ...e, ...fields } });
  async function rotate() {
    setConfirm(false);
    setBusy(true);
    setError(false);
    try {
      const result = await post<{ token: string }>(path, { rotate: true });
      setSaved(true);
      setCopyResult(undefined);
      setSecret(result.token ?? "");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const m = value.moderation ?? {
    profile: "standard",
    custom_instructions: "",
  };
  const d = value.dialogue ?? {
    disabled: false,
    no_followup: false,
    window_seconds: 3,
    warn_seconds: 30,
  };
  const [phrase, setPhrase] = useState("");
  const [actor, setActor] = useState("");
  const [result, setResult] = useState("");
  async function check() {
    setBusy(true);
    setResult("");
    try {
      const r = await post<{
        stage: string;
        prepared: {
          input_decision: string;
          reason: string;
          display_text: string;
        };
      }>("/api/ai-messages/preview", {
        kind: "moderation",
        character_id: actor,
        text: phrase,
      });
      setResult(
        [
          t("mod." + r.stage),
          t("mod." + r.prepared.input_decision),
          r.prepared.reason,
          r.prepared.input_decision==="allow"?r.prepared.display_text:"",
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } catch {
      setResult(t("ai.error.operation"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <AISection title={t("mod.title")}>
        <AIField label={t("mod.profile")}>
          <select
            value={m.profile || "standard"}
            onChange={(ev) =>
              change({
                ...value,
                moderation: { ...m, profile: ev.target.value },
              })
            }
          >
            {["family", "standard", "adult_no_obscenity", "custom"].map((p) => (
              <option key={p} value={p}>
                {t("mod." + p)}
              </option>
            ))}
          </select>
        </AIField>
        {m.profile === "custom" && (
          <AIField label={t("mod.custom")}>
            <textarea
              rows={3}
              maxLength={2000}
              value={m.custom_instructions}
              onChange={(ev) =>
                change({
                  ...value,
                  moderation: { ...m, custom_instructions: ev.target.value },
                })
              }
            />
          </AIField>
        )}
        <AIField label={t("mod.actor")}>
          <select value={actor} onChange={(ev) => setActor(ev.target.value)}>
            <option value="">—</option>
            {value.characters?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </AIField>
        <AIField label={t("mod.phrase")}>
          <input
            type="text"
            value={phrase}
            onChange={(ev) => setPhrase(ev.target.value)}
          />
        </AIField>
        <Button
          type="button"
          disabled={busy || !actor || !phrase.trim()}
          onClick={() => void check()}
        >
          {t("mod.test")}
        </Button>
        {result && <p role="status">{result}</p>}
      </AISection>
      <AISection title={t("dlg.title")}>
        {(["disabled", "no_followup"] as const).map((k) => (
          <label key={k} className="checkbox">
            <input
              type="checkbox"
              checked={!d[k]}
              onChange={(ev) =>
                change({
                  ...value,
                  dialogue: { ...d, [k]: !ev.target.checked },
                })
              }
            />
            <span>{t("dlg." + k)}</span>
          </label>
        ))}
        {(["window_seconds", "warn_seconds"] as const).map((k) => (
          <AIField key={k} label={t("dlg." + k)}>
            <input
              type="number"
              min={1}
              max={k === "window_seconds" ? 30 : 300}
              value={d[k] || (k === "window_seconds" ? 3 : 30)}
              onChange={(ev) =>
                change({
                  ...value,
                  dialogue: { ...d, [k]: Number(ev.target.value) },
                })
              }
            />
          </AIField>
        ))}
      </AISection>
      <AISection title={t("external.title")}>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={e.enabled}
            onChange={(ev) => patch({ enabled: ev.target.checked })}
          />
          <span>{t("external.enable")}</span>
        </label>
        <p className="field-hint">{t("external.hint")}</p>
        <AIField label={t("external.address")}>
          <input type="text" readOnly value={window.location.origin} />
        </AIField>
        <Field role="group" aria-labelledby={id + "-label"}>
          <div className="ai-actions credential-heading">
            <span className="form__label" id={id + "-label"}>
              {t("ai.credentialKey")}
            </span>
            {secret ? null : saved ? (
              <SavedCredential
                id={id}
                busy={busy}
                replaceRef={replace}
                onReplace={() => setConfirm(true)}
              />
            ) : (
              <Button
                type="button"
                disabled={busy}
                onClick={() => setConfirm(true)}
              >
                {t("external.rotate")}
              </Button>
            )}
          </div>
          {secret && (
            <>
              <input
                type="text"
                readOnly
                ref={input}
                value={secret}
                autoComplete="off"
                aria-label={t("ai.credentialNewKey")}
                aria-describedby={id + "-hint"}
                onFocus={(event) => event.target.select()}
              />
              <p className="field-hint" id={id + "-hint"}>
                {t("external.token")}
              </p>
              <div className="ai-actions">
                <Button
                  type="button"
                  onClick={async () => {
                    const field = input.current;
                    const ok = await copyText(secret, field);
                    if (field?.isConnected) setCopyResult(ok);
                  }}
                >
                  {t("external.copy")}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    focusAfterHide.current = true;
                    setSecret("");
                  }}
                >
                  {t("external.hide")}
                </Button>
                {copyResult === true && (
                  <span role="status" className="credential-saved">
                    {t("obs.copyCopied")}
                  </span>
                )}
                {copyResult === false && (
                  <span role="alert" className="field-error">
                    {t("external.manual")}
                  </span>
                )}
              </div>
            </>
          )}
        </Field>
        <Dialog
          id="external-rotate"
          open={confirm}
          title={t("external.rotate")}
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Button type="button" onClick={() => setConfirm(false)}>
                {t("characters.cancel")}
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => void rotate()}
              >
                {t("external.rotate")}
              </Button>
            </>
          }
        >
          <p>{t("external.confirm")}</p>
        </Dialog>
        {error && (
          <p role="alert" className="field-error">
            {t("external.credentialError")}
          </p>
        )}
        {status && (
          <p role="status" className="field-hint">
            {t("external.status")} {status.state} · {t("external.last")}{" "}
            {status.last_request
              ? new Date(status.last_request).toLocaleString()
              : "—"}{" "}
            · {t("external.failure")} {status.failure || "—"}
          </p>
        )}
        <AIField label={t("external.streamer")}>
          <input
            type="text"
            required={e.enabled}
            maxLength={80}
            value={e.name}
            onChange={(ev) => patch({ name: ev.target.value })}
          />
        </AIField>
        <AIField label={t("external.role")}>
          <textarea
            rows={2}
            maxLength={2000}
            value={e.role}
            onChange={(ev) => patch({ role: ev.target.value })}
          />
        </AIField>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={!e.hide_question}
            onChange={(ev) => patch({ hide_question: !ev.target.checked })}
          />
          <span>{t("external.show")}</span>
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={e.recent_chat}
            onChange={(ev) => patch({ recent_chat: ev.target.checked })}
          />
          <span>{t("external.chat")}</span>
        </label>
        {e.recent_chat && !value.chat_context?.recent_messages && (
          <p className="field-hint">{t("external.empty")}</p>
        )}
        {(["cooldown_seconds", "requests_per_hour"] as const).map((key) => (
          <AIField key={key} label={t("external." + key)}>
            <input
              type="number"
              min={key === "cooldown_seconds" ? 0 : 1}
              max={3600}
              value={e[key]}
              onChange={(ev) => patch({ [key]: Number(ev.target.value) })}
            />
          </AIField>
        ))}
      </AISection>
    </>
  );
}
