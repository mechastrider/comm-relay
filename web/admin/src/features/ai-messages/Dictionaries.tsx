import { Dialog } from "../../components/Dialog";
import { SplitPane } from "../../components/SplitPane";
import { useViewState } from "../../app/navigation";
import { useDraftGuard } from "../../components/useDraftGuard";
import { useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "../../app/locale";
import { useRuntime } from "../../app/runtime";
import { Button } from "../../components/Button";
import { AIField } from "./AIFields";
import { useReportSaveStatus } from "../../app/save-status";
import { ApiError } from "../../services/api";
import type { AISettings, DictionaryArticle } from "./types";

function catalog(ai?: AISettings) {
  return {
    dictionaries: ai?.dictionaries ?? [],
    articles: (ai?.articles ?? []).map((a) => ({
      ...a,
      aliases: a.aliases ?? [],
    })),
  };
}
type Catalog = ReturnType<typeof catalog>;

export function Dictionaries() {
  const { t } = useLocale();
  const runtime = useRuntime();
  const saved = catalog(runtime.config?.ai_messages);
  const latestCatalog = useRef(saved);
  useLayoutEffect(() => {
    latestCatalog.current = saved;
  }, [saved]);
  const [draft, setDraft] = useState<Catalog | null>(null);
  const [base, setBase] = useState("");
  const [id, select] = useViewState("dictionary.id", "");
  const [newArticleID, setNewArticleID] = useState("");
  const newTitle = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const title = newTitle.current;
    if (!title) return;
    title
      .closest("details")
      ?.scrollIntoView({ block: "start", inline: "nearest" });
    title.focus();
  }, [newArticleID]);
  const [query, setQuery] = useViewState("dictionary.search", "");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState("");
  const [issues, setIssues] = useState<Record<string, string>>({});
  const fields = useRef<HTMLFieldSetElement>(null);
  const revealErrors = useRef(false);
  function search(next: string) {
    setEditing("");
    setQuery(next);
  }
  useLayoutEffect(() => {
    if (!revealErrors.current || busy) return;
    revealErrors.current = false;
    const invalid = fields.current?.querySelectorAll<HTMLElement>(
      '[aria-invalid="true"]',
    );
    invalid?.forEach((field) => {
      const row = field.closest("details");
      if (row) row.open = true;
    });
    invalid?.[0]?.focus({ preventScroll: true });
    invalid?.[0]?.scrollIntoView({ block: "center" });
  }, [issues, busy]);
  const [removal, confirmRemoval] = useState<{
    name: string;
    title: string;
    apply: () => void;
  } | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  useReportSaveStatus(!!draft, busy);
  const value = draft ?? saved;
  const counts = new Map<string, number>();
  for (const { dictionary_id: key } of value.articles)
    counts.set(key, (counts.get(key) ?? 0) + 1);
  const dictionary = value.dictionaries.find((d) => d.id === id);
  function reset() {
    setEditing("");
    setIssues({});
    setDraft(null);
    setError("");
    setFeedback("");
  }
  const guard = useDraftGuard(!!draft, busy, { reset, save });
  function edit(next: Catalog) {
    if (!draft) setBase(JSON.stringify(saved));
    setDraft(next);
    setFeedback("");
    setError("");
  }
  function article(next: DictionaryArticle, key: string) {
    setEditing(next.id);
    clearIssue(next.id + "." + key);
    edit({
      ...value,
      articles: value.articles.map((a) => (a.id === next.id ? next : a)),
    });
  }
  function clearIssue(key: string) {
    if (!issues[key]) return;
    setIssues((previous) => {
      const remaining = { ...previous };
      delete remaining[key];
      return remaining;
    });
  }
  async function save() {
    if (!draft || busy) return false;
    setBusy(true);
    setError("");
    try {
      const updated = await runtime.updateConfig((latest) => {
        if (JSON.stringify(catalog(latest.ai_messages)) !== base)
          throw new Error(t("dict.changed"));
        return {
          ...latest,
          ai_messages: {
            ...latest.ai_messages,
            ...draft,
            articles: draft.articles.map((a) =>
              a.dictionary_id !== id
                ? a
                : {
                    ...a,
                    aliases: a.aliases.map((s) => s.trim()).filter(Boolean),
                  },
            ),
          },
        };
      }, "dictionaries");
      latestCatalog.current = catalog(updated.ai_messages);
      setDraft(null);
      setEditing("");
      setIssues({});
      setFeedback(t("ai.saved"));
      return true;
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fields).length) {
        const problem: Record<string, string> = {};
        for (const path of Object.keys(e.fields)) {
          const match =
            /^ai_messages\.(articles|dictionaries)\.(\d+)\.(title|text|aliases|name)$/.exec(
              path,
            );
          if (!match) continue;
          const [, group, index, field] = match;
          const record =
            group === "articles"
              ? draft.articles[Number(index)]
              : draft.dictionaries[Number(index)];
          if (record)
            problem[record.id + "." + field] = t("dict.invalid." + field);
        }
        revealErrors.current = true;
        search("");
        setIssues(problem);
        setError(t("ai.error.validation"));
      } else setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <SplitPane
        name="dictionaries"
        detail={!!dictionary || !!draft}
        onBack={() => guard.request(() => select(""))}
        list={
          <>
            <div className="audience-catalog-list__header">
              <h2 className="audience-catalog-list__title">
                {t("interactive.dictionaries")}
              </h2>
              <Button
                disabled={busy || !runtime.config}
                variant="primary"
                onClick={() =>
                  guard.request(() => {
                    const next = {
                      id: crypto.randomUUID(),
                      name: t("dict.new"),
                      enabled: true,
                    };
                    const source = latestCatalog.current;
                    setBase(JSON.stringify(source));
                    setDraft({
                      ...source,
                      dictionaries: [...source.dictionaries, next],
                    });
                    setFeedback("");
                    setError("");
                    select(next.id);
                    search("");
                  })
                }
              >
                {t("dict.add")}
              </Button>
            </div>
            {value.dictionaries.map((d) => (
              <button
                type="button"
                className="audience-catalog-items__item dictionary-row"
                key={d.id}
                aria-current={d.id === dictionary?.id || undefined}
                disabled={busy}
                onClick={() => {
                  if (d.id !== dictionary?.id)
                    guard.request(() => {
                      select(d.id);
                      search("");
                      setFeedback("");
                    });
                }}
              >
                <span className="audience-catalog-items__primary">
                  {d.name || t("dict.new")} ({counts.get(d.id) ?? 0})
                </span>
                <span className="audience-catalog-items__meta">
                  {t(
                    d.enabled
                      ? "commands.enabledShort"
                      : "commands.disabledShort",
                  )}
                </span>
              </button>
            ))}
          </>
        }
      >
        {!dictionary && (
          <p className="empty-state">
            {t(draft ? "dict.pendingRemoval" : "dict.select")}
          </p>
        )}
        {dictionary && (
          <h2 className="pult-title">{dictionary.name || t("dict.new")}</h2>
        )}
        <fieldset
          ref={fields}
          className="ai-fields pult-scroll"
          disabled={busy || !runtime.config}
        >
          {dictionary && (
            <>
              <AIField label={t("dict.name")} error={issues[id + ".name"]}>
                <input
                  type="text"
                  value={dictionary.name}
                  onChange={(e) => {
                    clearIssue(id + ".name");
                    edit({
                      ...value,
                      dictionaries: value.dictionaries.map((d) =>
                        d.id === id ? { ...d, name: e.target.value } : d,
                      ),
                    });
                  }}
                />
              </AIField>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={dictionary.enabled}
                  onChange={(e) =>
                    edit({
                      ...value,
                      dictionaries: value.dictionaries.map((d) =>
                        d.id === id ? { ...d, enabled: e.target.checked } : d,
                      ),
                    })
                  }
                />
                <span>{t("dict.enabled")}</span>
              </label>
              <Button
                variant="danger"
                onClick={() =>
                  confirmRemoval({
                    name: dictionary.name,
                    title: t("dict.remove"),
                    apply: () =>
                      edit({
                        dictionaries: value.dictionaries.filter(
                          (d) => d.id !== id,
                        ),
                        articles: value.articles.filter(
                          (a) => a.dictionary_id !== id,
                        ),
                      }),
                  })
                }
              >
                {t("dict.remove")}
              </Button>
              <AIField label={t("dict.search")}>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </AIField>
              {value.articles
                .filter(
                  (a) =>
                    a.dictionary_id === id &&
                    (editing === a.id ||
                      [a.title, ...a.aliases].some((s) =>
                        s.toLowerCase().includes(query.toLowerCase()),
                      )),
                )
                .map((a) => (
                  <details
                    className="character-disclosure"
                    key={a.id}
                    open={a.id === newArticleID || undefined}
                    onToggle={(event) => {
                      if (!event.currentTarget.open && editing === a.id)
                        setEditing("");
                    }}
                  >
                    <summary>{a.title || t("dict.newArticle")}</summary>
                    <div className="ai-form">
                      <AIField
                        label={t("dict.title")}
                        error={issues[a.id + ".title"]}
                      >
                        <input
                          type="text"
                          ref={a.id === newArticleID ? newTitle : undefined}
                          value={a.title}
                          onChange={(e) =>
                            article({ ...a, title: e.target.value }, "title")
                          }
                        />
                      </AIField>
                      <AIField
                        label={t("dict.aliases")}
                        error={issues[a.id + ".aliases"]}
                      >
                        <textarea
                          value={a.aliases.join("\n")}
                          onChange={(e) =>
                            article(
                              {
                                ...a,
                                aliases: e.target.value.split("\n"),
                              },
                              "aliases",
                            )
                          }
                        />
                      </AIField>
                      <AIField
                        label={t("dict.text")}
                        error={issues[a.id + ".text"]}
                      >
                        <textarea
                          value={a.text}
                          onChange={(e) =>
                            article({ ...a, text: e.target.value }, "text")
                          }
                        />
                      </AIField>
                      <Button
                        variant="danger"
                        onClick={() =>
                          confirmRemoval({
                            name: a.title,
                            title: t("dict.deleteArticle"),
                            apply: () =>
                              edit({
                                ...value,
                                articles: value.articles.filter(
                                  (v) => v.id !== a.id,
                                ),
                              }),
                          })
                        }
                      >
                        {t("dict.deleteArticle")}
                      </Button>
                    </div>
                  </details>
                ))}
              <Button
                onClick={() => {
                  search("");
                  const articleID = crypto.randomUUID();
                  setNewArticleID(articleID);
                  edit({
                    ...value,
                    articles: [
                      ...value.articles,
                      {
                        id: articleID,
                        dictionary_id: id,
                        title: "",
                        aliases: [],
                        text: "",
                      },
                    ],
                  });
                }}
              >
                {t("dict.newArticle")}
              </Button>
            </>
          )}
        </fieldset>
        {(dictionary || draft) && (
          <footer className="pult-actions">
            {error ? (
              <p role="alert" className="field-error">
                {error}
              </p>
            ) : (
              <span
                role="status"
                className={draft ? "pult-dirty" : "pult-success"}
              >
                {draft ? t("pult.unsaved") : feedback}
              </span>
            )}
            <Button disabled={busy || !draft} onClick={guard.cancel}>
              {t("dict.cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={busy || !draft}
              onClick={() => void save()}
            >
              {t("dict.save")}
            </Button>
          </footer>
        )}
      </SplitPane>
      {guard.dialog}
      <Dialog
        id="dictionary-remove"
        open={!!removal}
        title={removal?.title ?? ""}
        onClose={() => confirmRemoval(null)}
        actions={
          <>
            <Button onClick={() => confirmRemoval(null)}>
              {t("dialog.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                removal?.apply();
                confirmRemoval(null);
              }}
            >
              {t("catalog.delete")}
            </Button>
          </>
        }
      >
        <p>{removal?.name}</p>
        <p>{t("dict.pendingRemoval")}</p>
      </Dialog>
    </>
  );
}
