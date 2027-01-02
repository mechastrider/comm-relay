import { useState } from "react";
import { useLocale } from "../../app/locale";
import { useViewState } from "../../app/navigation";
import { Button } from "../../components/Button";
import { ready, type Library, type Episode } from "./model";

export function SceneTree({
  episodes,
  current,
  onSelect,
  onCreate,
  performance,
  disabled,
}: {
  episodes: Episode[];
  current: string;
  onSelect: (id: string) => void;
  onCreate?: () => void;
  performance?: { library: Library; active?: string };
  disabled: boolean;
}) {
  const { t } = useLocale();
  const [query, search] = useViewState(
    performance ? "scenes.live.search" : "scenes.search",
    "",
  );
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
        {onCreate && (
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
        )}
      </div>
      {episodes.length > 0 && (
        <div className="form__field scene-search">
          <input
            type="search"
            aria-label={t("pult.search")}
            placeholder={t("pult.search")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      )}
      {visible.map(({ ep, children }) => {
        const expanded = !!term || !collapsed.includes(ep.id);
        const toggle = () =>
          fold(
            expanded
              ? [...collapsed, ep.id]
              : collapsed.filter((id) => id !== ep.id),
          );
        return (
          <div key={ep.id}>
            <div className="scene-branch">
              <button
                className="pult-group"
                aria-label={ep.title}
                aria-expanded={expanded}
                disabled={!children.length || !!term}
                onClick={toggle}
              >
                {expanded ? "▾" : "▸"}
              </button>
              <button
                className="pult-leaf"
                disabled={performance ? !children.length || !!term : disabled}
                aria-current={current === ep.id || undefined}
                onClick={() => {
                  if (performance) return toggle();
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
                  disabled={
                    disabled ||
                    (!!performance?.active && performance.active !== s.id)
                  }
                  className="pult-leaf scene-child"
                  aria-current={current === s.id || undefined}
                  onClick={() => onSelect(s.id)}
                >
                  <small>{term ? ep.scenes.indexOf(s) + 1 : i + 1}</small>
                  <span>{s.title}</span>
                  {performance && (
                    <small className="scene-readiness">
                      {t(
                        "scenes." +
                          (performance.active === s.id
                            ? "onAir"
                            : !s.cues.length
                              ? "emptySteps"
                              : ready(s, performance.library)
                                ? "queue.done"
                                : "missing"),
                      )}
                    </small>
                  )}
                </button>
              ))}
          </div>
        );
      })}
      {!visible.length && (
        <p className="empty-state">
          {t(episodes.length ? "pult.noResults" : "scenes.empty")}
        </p>
      )}
    </>
  );
}
