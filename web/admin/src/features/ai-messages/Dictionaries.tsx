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
  const [id, select] = useState("");
  const [newArticleID, setNewArticleID] = useState("");
  const [query, search] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  useReportSaveStatus(!!draft, busy);
  const value = draft ?? saved;
  const dictionary = value.dictionaries.find((d) => d.id === id);
  function reset() {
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
  function article(next: DictionaryArticle) {
    edit({
      ...value,
      articles: value.articles.map((a) => (a.id === next.id ? next : a)),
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
      setFeedback(t("ai.saved"));
      return true;
    } catch (e) {
      setError(
        e instanceof ApiError && Object.keys(e.fields).length
          ? Object.entries(e.fields)
              .map(([field, msg]) => field + " · " + msg)
              .join(" / ")
          : String(e),
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="characters-workspace">
      <div className="character-toolbar">
        <h2>{t("interactive.dictionaries")}</h2>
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
      <fieldset className="ai-fields" disabled={busy || !runtime.config}>
        <AIField label={t("dict.select")}>
          <select
            value={dictionary?.id ?? ""}
            onChange={(e) => {
              const next = e.target.value;
              guard.request(() => {
                select(next);
                search("");
                setFeedback("");
              });
            }}
          >
            <option value="">{t("dict.select")}</option>
            {value.dictionaries.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} (
                {value.articles.filter((a) => a.dictionary_id === d.id).length})
                · {t(d.enabled ? "characters.enabled" : "characters.disabled")}
              </option>
            ))}
          </select>
        </AIField>

        {dictionary && (
          <>
            <AIField label={t("dict.name")}>
              <input
                type="text"
                value={dictionary.name}
                onChange={(e) =>
                  edit({
                    ...value,
                    dictionaries: value.dictionaries.map((d) =>
                      d.id === id ? { ...d, name: e.target.value } : d,
                    ),
                  })
                }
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
                edit({
                  dictionaries: value.dictionaries.filter((d) => d.id !== id),
                  articles: value.articles.filter(
                    (a) => a.dictionary_id !== id,
                  ),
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
                  [a.title, ...a.aliases].some((s) =>
                    s.toLowerCase().includes(query.toLowerCase()),
                  ),
              )
              .map((a) => (
                <details
                  className="character-disclosure"
                  key={a.id}
                  open={a.id === newArticleID || undefined}
                >
                  <summary>{a.title || t("dict.newArticle")}</summary>
                  <div className="ai-form">
                    <AIField label={t("dict.title")}>
                      <input
                        type="text"
                        value={a.title}
                        onChange={(e) =>
                          article({ ...a, title: e.target.value })
                        }
                      />
                    </AIField>
                    <AIField label={t("dict.aliases")}>
                      <textarea
                        value={a.aliases.join("\n")}
                        onChange={(e) =>
                          article({ ...a, aliases: e.target.value.split("\n") })
                        }
                      />
                    </AIField>
                    <AIField label={t("dict.text")}>
                      <textarea
                        value={a.text}
                        onChange={(e) =>
                          article({ ...a, text: e.target.value })
                        }
                      />
                    </AIField>
                    <Button
                      variant="danger"
                      onClick={() =>
                        edit({
                          ...value,
                          articles: value.articles.filter((v) => v.id !== a.id),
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
        <div className="settings-section__actions ai-save">
          <Button
            variant="primary"
            disabled={!draft}
            onClick={() => void save()}
          >
            {t("dict.save")}
          </Button>
          <Button disabled={!draft} onClick={guard.cancel}>
            {t("dict.cancel")}
          </Button>
        </div>
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        {feedback && <p role="status">{feedback}</p>}
      </fieldset>
      {guard.dialog}
    </section>
  );
}
