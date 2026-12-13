import { useViewState } from "../../app/navigation";
import { SplitPane } from "../../components/SplitPane";
import { useRef, useState } from "react";
import { useRuntime } from "../../app/runtime";
import { useLocale } from "../../app/locale";
import { CharacterPreview } from "./CharacterPreview";
import { AIField } from "./AIFields";
import type { AISettings } from "./types";
import { useKeywordRules } from "./KeywordRules";
import {
  type ReactionGuard,
  ReactionEditor,
  ReactionRow,
} from "./ReactionEditor";

const events = ["hi", "bye", "gg", "new_viewer", "returning_viewer"];
type Draft = { enabled: boolean; instruction: string; use_history?: boolean };

export function Reactions() {
  const { t } = useLocale(),
    runtime = useRuntime();
  const config = runtime.config?.ai_messages;
  if (!config)
    return <p role="status">{runtime.configError || t("state.loading")}</p>;
  return <ReactionCatalog config={config} />;
}
function ReactionCatalog({ config }: { config: AISettings }) {
  const { t } = useLocale(),
    runtime = useRuntime();
  const guardRef = useRef<ReactionGuard>(null);
  const [event, select] = useViewState("reactions.event", "");
  const [draft, setDraft] = useState<Draft>();
  const [notice, setNotice] = useState("");
  const keywords = useKeywordRules(config, guardRef, choose);
  function choose(next: () => void) {
    const change = () => {
      setDraft(undefined);
      select("");
      keywords.close();
      setNotice("");
      next();
    };
    if (guardRef.current) guardRef.current.request(change);
    else change();
  }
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
    requestAnimationFrame(() =>
      document.getElementById("reaction-" + event)?.focus(),
    );
    select("");
    setDraft(undefined);
  }
  return (
    <SplitPane
      name="reactions"
      initial={0.42}
      detail={!!event || !!keywords.detail}
      onBack={() => choose(() => {})}
      list={
        <>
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
                  active={event === key}
                  enabled={!!config.reactions?.[key]?.enabled}
                  onEdit={() => {
                    setNotice("");
                    if (event !== key) choose(() => select(key));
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
          {keywords.list}
        </>
      }
    >
      {keywords.detail}
      {!event && !keywords.detail && (
        <p className="empty-state">{t("pult.select")}</p>
      )}
      {event && (
        <ReactionEditor
          key={event}
          title={t("host." + event)}
          dirty={!!draft}
          guardRef={guardRef}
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
        </ReactionEditor>
      )}
    </SplitPane>
  );
}
