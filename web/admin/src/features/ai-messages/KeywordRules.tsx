import { useViewState } from "../../app/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useLocale } from "../../app/locale";
import { useRuntime } from "../../app/runtime";
import { Button } from "../../components/Button";
import { KeywordEditor, type ChangeRules } from "./KeywordEditor";
import { type Ref } from "react";
import { ReactionRow, type ReactionGuard } from "./ReactionEditor";
import type { AISettings, KeywordRule } from "./types";

export function useKeywordRules(
  config: AISettings,
  guardRef: Ref<ReactionGuard>,
  choose: (next: () => void) => void,
) {
  const { t } = useLocale(),
    runtime = useRuntime();
  const rules = config.keyword_rules ?? [];
  const [selectedID, select] = useViewState("reactions.keyword", "");
  const [params] = useSearchParams();
  const requested = params.get("rule");
  const [editor, setEditor] = useState(() => {
    const rule = rules.find((item) => item.id === selectedID);
    return rule ? { rule, isNew: false } : undefined;
  });
  function close() {
    select("");
    setEditor(undefined);
  }
  const returnTo = useRef("");
  useLayoutEffect(() => {
    if (editor || !returnTo.current) return;
    const row = document.getElementById("keyword-" + returnTo.current);
    const target = row ?? document.getElementById("keyword-add");
    if (target) {
      target.focus();
      returnTo.current = "";
    }
  }, [editor, config.keyword_rules]);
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
    choose(() => {
      if (!isNew) select(rule.id);
      setEditor({ rule, isNew });
    });
  }
  const openRequested = useEffectEvent((id: string) => {
    const rule = rules.find(item => item.id === id);
    if (!rule) {
      setError(t("ai.ruleMissing"));
      return;
    }
    if (editor?.rule.id !== id) open(rule);
  });
  useEffect(() => {
    if (requested) openRequested(requested);
  }, [requested]);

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
  const list = (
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
              trigger={r.exact_match ? `${t(r.priority_over_names ? "keywords.priorityShort" : "keywords.wholeShort")} · ${trigger}` : trigger}
              performer={performer}
              active={editor?.rule.id === r.id}
              enabled={r.enabled}
              onEdit={() => {
                if (editor?.rule.id !== r.id) open(r);
              }}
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
    </section>
  );
  const detail = editor && (
    <KeywordEditor
      key={editor.rule.id}
      config={config}
      initial={editor.rule}
      isNew={editor.isNew}
      update={update}
      guardRef={guardRef}
      onClose={close}
      onSaved={() => {
        returnTo.current = editor.rule.id;
        close();
        setNotice(t("ai.saved"));
      }}
    />
  );
  return { list, detail, close };
}
