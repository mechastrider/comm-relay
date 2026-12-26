import { useState } from "react";
import { useLocale } from "../../app/locale";
import { useViewState } from "../../app/navigation";
import { Button } from "../../components/Button";
import type { Episode } from "./model";

export function SceneTree({
  episodes,
  current,
  onSelect,
  onCreate,
  disabled,
}: {
  episodes: Episode[];
  current: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
  disabled: boolean;
}) {
  const { t } = useLocale();
  const [query, search] = useViewState("scenes.search", "");
  const [collapsed, fold] = useState<string[]>([]);
  const term = query.trim().toLocaleLowerCase();
  const matches = (title: string) => title.toLocaleLowerCase().includes(term);
  const visible = episodes
    .map((ep) => ({
      ep,
      children: matches(ep.title)
        ? ep.scenes
        : ep.scenes.filter((s) => matches(s.title)),
    }))
    .filter(({ ep, children }) => matches(ep.title) || children.length);
  return (
    <>
      <div className="audience-catalog-list__header">
        <h2 className="audience-catalog-list__title">{t("scenes.episodes")}</h2>
        <Button
          variant="primary"
          disabled={disabled}
          onClick={() => {
            search("");
            onCreate();
          }}
        >
          {t("scenes.newEpisode")}
        </Button>
      </div>
      <div className="form__field scene-search">
        <input
          type="search"
          aria-label={t("pult.search")}
          placeholder={t("pult.search")}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {visible.map(({ ep, children }) => {
        const expanded = !!term || !collapsed.includes(ep.id);
        return (
          <div key={ep.id}>
            <div className="scene-branch">
              <button
                className="pult-group"
                aria-label={ep.title}
                aria-expanded={expanded}
                disabled={!children.length || !!term}
                onClick={() =>
                  fold(
                    expanded
                      ? [...collapsed, ep.id]
                      : collapsed.filter((id) => id !== ep.id),
                  )
                }
              >
                {expanded ? "▾" : "▸"}
              </button>
              <button
                className="pult-leaf"
                disabled={disabled}
                aria-current={current === ep.id || undefined}
                onClick={() => {
                  fold(collapsed.filter((id) => id !== ep.id));
                  onSelect(ep.id);
                }}
              >
                <span>{ep.title}</span>
                <small>{ep.scenes.length}</small>
              </button>
            </div>
            {expanded &&
              children.map((s, i) => (
                <button
                  key={s.id}
                  disabled={disabled}
                  className="pult-leaf scene-child"
                  aria-current={current === s.id || undefined}
                  onClick={() => onSelect(s.id)}
                >
                  <small>{term ? ep.scenes.indexOf(s) + 1 : i + 1}</small>
                  <span>{s.title}</span>
                </button>
              ))}
          </div>
        );
      })}
      {!visible.length && (
        <p className="empty-state">
          {t(term ? "pult.noResults" : "scenes.empty")}
        </p>
      )}
    </>
  );
}
