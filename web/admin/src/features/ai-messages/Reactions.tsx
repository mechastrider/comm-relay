import { useState } from "react";
import { useRuntime } from "../../app/runtime";
import { useLocale } from "../../app/locale";
import { CharacterPreview } from "./CharacterPreview";
import { AIField } from "./AIFields";
import { KeywordRules } from "./KeywordRules";
import { ReactionDialog, ReactionRow } from "./ReactionDialog";

const events = ["hi", "bye", "gg", "new_viewer", "returning_viewer"];
type Draft = { enabled: boolean; instruction: string; use_history?: boolean };

export function Reactions({
  onDirtyChange,
}: {
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useLocale(),
    runtime = useRuntime();
  const config = runtime.config?.ai_messages;
  const [event, select] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [notice, setNotice] = useState("");
  if (!config)
    return <p role="status">{runtime.configError || t("state.loading")}</p>;
  const host =
    config.characters.find((ch) => ch.id === config.host_id)?.label ??
    t("host.unassigned");
  const performer = config.host_id ? t("keywords.host") + " · " + host : host;
  const trigger = (key: string) =>
    key.includes("viewer") ? t("host.event." + key) : "!" + key;
  const saved = config.reactions?.[event] ?? {
    enabled: false,
    instruction: t("host.instruction." + event),
  };
  const value = draft ?? saved;
  function close() {
    select("");
    setDraft(undefined);
  }
  return (
    <div className="ai-workspace">
      <section className="panel" aria-labelledby="builtin-reactions-title">
        <header className="audience-catalog-list__header">
          <h3
            id="builtin-reactions-title"
            className="audience-catalog-list__title"
          >
            {t("host.builtins")}
          </h3>
        </header>
        <ul className="audience-catalog-items">
          {events.map((key) => (
            <ReactionRow
              key={key}
              id={"reaction-" + key}
              name={t("host." + key)}
              trigger={trigger(key)}
              performer={performer}
              enabled={!!config.reactions?.[key]?.enabled}
              onEdit={() => {
                setNotice("");
                select(key);
              }}
            />
          ))}
        </ul>
        {notice && (
          <p role="status" className="field-hint">
            {notice}
          </p>
        )}
      </section>
      <KeywordRules config={config} onDirty={onDirtyChange} />
      {event && (
        <ReactionDialog
          title={t("host." + event)}
          dirty={!!draft}
          onDirtyChange={onDirtyChange}
          onClose={close}
          onSaved={() => {
            close();
            setNotice(t("ai.saved"));
          }}
          onSave={async () => {
            await runtime.updateConfig(
              (latest) => ({
                ...latest,
                ai_messages: {
                  ...latest.ai_messages!,
                  reactions: {
                    ...latest.ai_messages?.reactions,
                    [event]: value,
                  },
                },
              }),
              "reaction-" + event,
            );
          }}
        >
          {(error) => (
            <>
              <p className="field-hint">
                {trigger(event)} · {performer}
              </p>
              <AIField label={t("host.instruction")} error={error}>
                <textarea
                  required={value.enabled}
                  maxLength={1000}
                  value={value.instruction}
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
              {["hi", "new_viewer", "returning_viewer"].includes(event) && (
                <>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={!!value.use_history}
                      onChange={(e) =>
                        setDraft({ ...value, use_history: e.target.checked })
                      }
                    />
                    <span>{t("host.useHistory")}</span>
                  </label>
                  {config.host_id && (
                    <details className="character-disclosure">
                      <summary>{t("host.previewGreeting")}</summary>
                      <CharacterPreview
                        characterID={config.host_id}
                        limit={1000}
                        greeting={{
                          event,
                          instruction: value.instruction,
                          use_history: !!value.use_history,
                        }}
                      />
                    </details>
                  )}
                </>
              )}
            </>
          )}
        </ReactionDialog>
      )}
    </div>
  );
}
