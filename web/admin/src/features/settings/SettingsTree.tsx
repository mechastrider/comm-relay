import { useState } from "react";
import { useLocale } from "../../app/locale";
import { useNavigation } from "../../app/navigation";

const groups = {
  platforms: ["twitch", "youtube", "vk", "goodgame"],
  network: ["server", "proxy"],
  data: ["data"],
  application: ["application"],
  speech: ["speech"],
  providers: ["llm", "tts"],
  diagnostics: ["diagnostics"],
};
type Group = keyof typeof groups;
const names: Record<string, string> = {
  twitch: "Twitch",
  youtube: "YouTube",
  vk: "VK Live",
  goodgame: "GoodGame",
};
const labels: Record<string, string> = {
  server: "settings.serverHeading",
  proxy: "conn.socks5Proxy",
  llm: "ai.llm",
  tts: "ai.tts",
};
const hints: Record<string, string[]> = {
  server: ["settings.serverPort"],
  proxy: ["conn.socks5Intro"],
  llm: ["ai.model", "ai.timeout", "ai.base_url"],
  tts: ["ai.model", "ai.timeout", "ai.base_url"],
  application: ["pult.appSearch"],
  data: ["pult.dataSearch"],
  speech: ["ai.policy"],
  twitch: ["pult.channel"],
  youtube: ["pult.channel"],
  vk: ["pult.channel"],
  goodgame: ["pult.channel"],
};
export function resolvePage(route?: string, leaf?: string) {
  const section = Object.hasOwn(groups, route ?? "")
    ? (route as Group)
    : "platforms";
  const page =
    groups[section].find((item) => item === leaf) ?? groups[section][0];
  return { section, page };
}
export function pageTitle(page: string, t: (key: string) => string) {
  return names[page] ?? t(labels[page] ?? "settings.section." + page);
}
export function SettingsTree({
  page,
  select,
}: {
  page: string;
  select: (route: string) => void;
}) {
  const { t } = useLocale();
  const { lists } = useNavigation();
  const [query, setQuery] = useState(lists.get("settings")?.query ?? "");
  const filter = query.trim().toLocaleLowerCase();
  const [closed, setClosed] = useState<string[]>([]);
  const entries = Object.entries(groups).map(([group, items]) => {
    const title = t("settings.section." + group);
    const matches = items.filter((item) =>
      [title, pageTitle(item, t), ...(hints[item] ?? []).map((k) => t(k))]
        .join(" ")
        .toLocaleLowerCase()
        .includes(filter),
    );
    if (!matches.length) return null;
    const expanded = !!filter || !closed.includes(group);
    return (
      <div key={group}>
        {items.length > 1 && (
          <button
            className="pult-group"
            type="button"
            aria-expanded={expanded}
            disabled={!!filter}
            onClick={() =>
              setClosed(
                expanded
                  ? [...closed, group]
                  : closed.filter((k) => k !== group),
              )
            }
          >
            {expanded ? "▾" : "▸"} {title}
          </button>
        )}
        {expanded &&
          matches.map((item) => {
            const path =
              "/settings/" + group + (items[0] === item ? "" : "/" + item);
            return (
              <a
                key={item}
                className="pult-leaf"
                id={
                  group === "platforms" && item !== "twitch"
                    ? "connections-" + item + "-tab"
                    : "settings-" + (items[0] === item ? group : item) + "-tab"
                }
                href={"#" + path}
                aria-current={page === item ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  select(path);
                }}
              >
                {pageTitle(item, t)}
              </a>
            );
          })}
      </div>
    );
  });
  return (
    <nav
      className="pult-tree"
      aria-label={t("settings.navLabel")}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement) return;
        const links = Array.from(e.currentTarget.querySelectorAll("a"));
        const i = links.indexOf(e.target as HTMLAnchorElement);
        if (i < 0) return;
        const next = {
          ArrowUp: i - 1,
          ArrowDown: i + 1,
          Home: 0,
          End: links.length - 1,
        }[e.key];
        if (next !== undefined) {
          e.preventDefault();
          links[next]?.focus();
        }
      }}
    >
      <div className="pult-search">
        <input
          type="search"
          value={query}
          aria-label={t("pult.findSetting")}
          placeholder={t("pult.findSetting")}
          onChange={(e) => {
            setQuery(e.target.value);
            lists.set("settings", {
              ...lists.get("settings"),
              query: e.target.value,
            });
          }}
        />
      </div>
      {entries.some(Boolean) ? (
        entries
      ) : (
        <p className="empty-state">{t("pult.noResults")}</p>
      )}
    </nav>
  );
}
