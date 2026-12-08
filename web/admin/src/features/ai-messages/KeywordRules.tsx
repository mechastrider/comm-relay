import { useState } from "react";
import { Link } from "react-router";
import { useLocale } from "../../app/locale";
import { useRuntime } from "../../app/runtime";
import { Button } from "../../components/Button";
import { KeywordEditor, type ChangeRules } from "./KeywordEditor";
import { ReactionRow } from "./ReactionDialog";
import type { AISettings, KeywordRule } from "./types";

export function KeywordRules({
  config,
  onDirty,
}: {
  config: AISettings;
  onDirty: (value: boolean) => void;
}) {
  const { t } = useLocale(),
    runtime = useRuntime();
  const rules = config.keyword_rules ?? [];
  const [editor, setEditor] = useState<{ rule: KeywordRule; isNew: boolean }>();
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const update: ChangeRules = async (compose) => {
    await runtime.updateConfig(
      (latest) => ({
        ...latest,
        ai_messages: {
          ...latest.ai_messages!,
          keyword_rules: compose(latest.ai_messages?.keyword_rules ?? []),
        },
      }),
      "keyword-rules",
    );
  };
  function open(rule: KeywordRule, isNew = false) {
    setError("");
    setNotice("");
    setEditor({ rule, isNew });
  }
  async function move(id: string, delta: number) {
    setMoving(true);
    setError("");
    setNotice("");
    try {
      await update((current) => {
        const i = current.findIndex((r) => r.id === id);
        if (i < 0 || i + delta < 0 || i + delta >= current.length)
          return current;
        const next = [...current];
        next.splice(i, 1);
        next.splice(i + delta, 0, current[i]);
        return next;
      });
      setNotice(t("ai.saved"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ai.error.operation"));
    } finally {
      setMoving(false);
    }
  }
  return (
    <section className="panel" aria-labelledby="keyword-rules-heading">
      <header className="audience-catalog-list__header">
        <h3 id="keyword-rules-heading" className="audience-catalog-list__title">
          {t("keywords.title")}
        </h3>
        <Button
          id="keyword-add"
          type="button"
          className="btn-small"
          disabled={moving || rules.length >= 32}
          onClick={() =>
            open(
              {
                id: crypto.randomUUID(),
                name: "",
                groups: [[""]],
                enabled: false,
                allow_typo: false,
                instruction: "",
              },
              true,
            )
          }
        >
          {t("keywords.add")}
        </Button>
      </header>
      <ul className="audience-catalog-items">
        {rules.map((r, i) => {
          const name = config.characters.find(
            (ch) => ch.id === (r.character_id || config.host_id),
          )?.label;
          const performer = r.character_id
            ? name || t("host.unassigned")
            : [t("keywords.host"), name].filter(Boolean).join(" · ");
          const trigger = r.groups
            .map((g) =>
              g.length > 1 && r.groups.length > 1
                ? "(" + g.join(" / ") + ")"
                : g.join(" / "),
            )
            .join(" + ");
          return (
            <ReactionRow
              key={r.id}
              id={"keyword-" + r.id}
              name={r.name}
              trigger={trigger}
              performer={performer}
              enabled={r.enabled}
              onEdit={() => open(r)}
            >
              {rules.length > 1 && (
                <div className="reaction-order">
                  {[-1, 1].map((delta) => {
                    const label = t(
                      delta < 0 ? "keywords.up" : "keywords.down",
                    );
                    return (
                      <Button
                        key={delta}
                        type="button"
                        className="btn-small"
                        title={label}
                        aria-label={label + " · " + r.name}
                        disabled={
                          moving || i + delta < 0 || i + delta >= rules.length
                        }
                        onClick={() => void move(r.id, delta)}
                      >
                        {delta < 0 ? "↑" : "↓"}
                      </Button>
                    );
                  })}
                </div>
              )}
            </ReactionRow>
          );
        })}
      </ul>
      {!rules.length && (
        <p className="audience-catalog-editor__empty field-hint">
          {t("keywords.empty")}
        </p>
      )}
      <Link className="reaction-settings-link" to="/interactive/settings">
        {t("keywords.limits")}
      </Link>
      {notice && (
        <p className="field-hint" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {editor && (
        <KeywordEditor
          config={config}
          initial={editor.rule}
          isNew={editor.isNew}
          update={update}
          onDirty={onDirty}
          onClose={() => setEditor(undefined)}
          onSaved={() => {
            const id = editor.rule.id;
            setEditor(undefined);
            setNotice(t("ai.saved"));
            requestAnimationFrame(() =>
              (
                document.getElementById("keyword-" + id) ??
                document.getElementById("keyword-add")
              )?.focus(),
            );
          }}
        />
      )}
    </section>
  );
}
