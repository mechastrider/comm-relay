import { useEffect, useRef, useState } from "react";
import { useRuntime } from "../../app/runtime";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { CharacterPreview } from "./CharacterPreview";
import { AIField, AISection } from "./AIFields";
import type { AISettings } from "./types";

import { KeywordRules } from "./KeywordRules";

const events = ["hi", "bye", "gg", "new_viewer", "returning_viewer"];

type Draft = { enabled: boolean; instruction: string; use_history?: boolean };
function Reaction({
  event,
  config,
  draft,
  setDraft,
  onBusy,
}: {
  event: string;
  config: AISettings;
  draft?: Draft;
  setDraft: (value?: Draft) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { t } = useLocale();
  const runtime = useRuntime();
  const fallback: Draft = {
    enabled: false,
    instruction: t("host.instruction." + event),
  };
  const saved = config.reactions?.[event] ?? fallback;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState("");
  const greeting = ["hi", "new_viewer", "returning_viewer"].includes(event);
  const value: Draft = draft ?? saved;
  async function save() {
    setError("");
    setMessage("");
    setBusy(true);
    onBusy(true);
    try {
      await runtime.updateConfig(
        (latest) => ({
          ...latest,
          ai_messages: {
            ...latest.ai_messages!,
            reactions: { ...latest.ai_messages?.reactions, [event]: value },
          },
        }),
        "reaction-" + event,
      );
      setDraft();
      setMessage(t("ai.saved"));
    } catch (error) {
      setError(
        error instanceof Error ? error.message : t("ai.error.operation"),
      );
      requestAnimationFrame(() => input.current?.focus());
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  return (
    <form
      aria-label={t("host." + event)}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset className="ai-fields" disabled={busy}>
        <AISection title={t("host." + event)}>
          <p className="field-hint">
            {t("host.trigger")} ·{" "}
            {event.includes("viewer") ? t("host.event." + event) : "!" + event}
          </p>
          <p className="field-hint">
            {t("host.effect")} ·{" "}
            {config.characters.find((ch) => ch.id === config.host_id)?.label ??
              t("host.unassigned")}
          </p>
          <AIField label={t("host.instruction")} error={error}>
            <textarea
              ref={input}
              value={value.instruction}
              required={value.enabled}
              maxLength={1000}
              onChange={(e) =>
                setDraft({ ...value, instruction: e.target.value })
              }
            />
          </AIField>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={value.enabled}
              disabled={!config.host_id}
              onChange={(e) =>
                setDraft({ ...value, enabled: e.target.checked })
              }
            />
            <span>{t("characters.enabled")}</span>
          </label>
          {greeting && <label className="checkbox">
            <input type="checkbox" checked={!!value.use_history} onChange={(e) => setDraft({...value,use_history:e.target.checked})} />
            <span>{t("host.useHistory")}</span>
          </label>}
          <Button type="submit" disabled={!draft}>
            {t("ai.save")}
          </Button>
          {greeting && config.host_id && <details className="character-disclosure">
            <summary>{t("host.previewGreeting")}</summary>
            <CharacterPreview characterID={config.host_id} limit={1000} greeting={{event, instruction:value.instruction,use_history:!!value.use_history}} />
          </details>}
          {message && (
            <p className="field-hint" role="status">
              {message}
            </p>
          )}
        </AISection>
      </fieldset>
    </form>
  );
}

export function Reactions({
  onDirtyChange,
}: {
  onDirtyChange: (dirty: boolean) => void;
}) {
  const runtime = useRuntime();
  const { t } = useLocale();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(0);
  const [keywordDirty,setKeywordDirty]=useState(false);
  const dirty = keywordDirty || Object.keys(drafts).length > 0 || saving > 0;
  useEffect(() => {
    onDirtyChange(dirty);
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, onDirtyChange]);
  const config = runtime.config?.ai_messages;
  if (!config)
    return <p role="status">{runtime.configError || t("state.loading")}</p>;
  return (
    <div className="ai-workspace">
      <KeywordRules config={config} onDirty={setKeywordDirty}/>
      {events.map((event) => (
        <Reaction
          key={event}
          config={config}
          event={event}
          draft={drafts[event]}
          setDraft={(value) =>
            setDrafts((current) => {
              const next = { ...current };
              if (value) next[event] = value;
              else delete next[event];
              return next;
            })
          }
          onBusy={(busy) => setSaving((n) => n + (busy ? 1 : -1))}
        />
      ))}
    </div>
  );
}
