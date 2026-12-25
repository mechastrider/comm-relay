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
  proxy: [
    "conn.proxyAddress",
    "conn.username",
    "conn.password",
    "conn.socks5Proxy",
  ],
  llm: [
    "ai.model",
    "ai.provider",
    "ai.serviceTier", "ai.reasoning", "Fast",
    "ai.decisionsModel", "ai.decisionsFallback", "ai.decisionsTest",
    "ai.outputMode",
    "ai.timeout",
    "ai.base_url",
    "ai.keyHelp",
  ],
  tts: ["ai.model", "ai.timeout", "ai.base_url", "ai.keyHelp"],
  data: [
    "pult.dataSearch",
    "iface.viewerStats",
    "iface.activityIntervalSeconds",
    "iface.activitySessionLimit",
    "iface.activityXP",
    "iface.buffsPerAwardPerViewer",
    "iface.buffMaxUniqueViewers",
    "iface.dayResetHour",
    "iface.streamerDisplayName",
    "iface.hideCommandMessages",
    "iface.hideCommandCooldownOverlay",
    "iface.customAvatarsEnabled",
    "leaderboardVisibility.heading",
    "leaderboardVisibility.policy",
    "leaderboardVisibility.policyAlways",
    "leaderboardVisibility.policyAutomatic",
    "leaderboardVisibility.policyOnRequest",
    "leaderboardVisibility.displaySeconds",
    "leaderboardVisibility.cooldownSeconds",
    "leaderboardVisibility.dirtyIntervalSeconds",
    "leaderboardVisibility.showOnAward",
    "leaderboardVisibility.showOnRankChange",
  ],
  application: [
    "pult.appSearch",
    "iface.language",
    "sound.alertTone",
    "sound.playCommands",
    "sound.test",
    "sound.playOnMessage",
    "sound.volume",
    "sound.soundType",
    "sound.chime",
    "sound.ping",
    "sound.soft",
    "sound.alert",
    "rich.emoteProviders",
    "rich.twitchEmotes",
    "rich.youtubeEmoji",
    "rich.vkEmoji",
    "rich.ffz",
    "rich.bttv",
    "rich.sevenTv",
    "rich.imagePreviews",
    "rich.enablePreviews",
    "rich.allowedHosts",
    "rich.maxWidth",
    "rich.maxHeight",
    "rich.maxPerMessage",
  ],
  speech: [
    "mod.title", "mod.profile", "mod.family", "mod.standard",
    "mod.adult_no_obscenity", "mod.custom", "mod.actor", "mod.phrase", "mod.test",
    "dlg.title", "dlg.disabled", "dlg.no_followup", "dlg.window_seconds", "dlg.warn_seconds",
    "ai.secondary", "ai.secondaryLabel", "Decisions",
    "ai.policy",
    "ai.context",
    "ai.denylist",
    "ai.chatContext.title",
    "ai.chatContext.dialogue_pairs",
    "ai.chatContext.dialogue_bytes",
    "ai.chatContext.recent_messages",
    "ai.chatContext.recent_window_seconds",
    "ai.chatContext.twitchQuote",
    "ai.limits",
    "ai.limit.input_max_chars",
    "ai.limit.speech_max_chars",
    "ai.limit.banner_hold_seconds",
    "ai.limit.audio_max_seconds",
    "ai.limit.viewer_cooldown_seconds",
    "ai.limit.global_interval_seconds",
    "ai.limit.queue_capacity",
    "ai.limit.lifetime_seconds",
    "ai.limit.review_capacity",
    "ai.limit.review_ttl_seconds",
    "ai.limit.keyword_air_pause_seconds",
    "ai.limit.keyword_requests_per_hour",
  ],
  twitch: ["pult.channel", "conn.channel"],
  youtube: [
    "pult.channel",
    "conn.channelHandle",
    "conn.connectionMode",
    "conn.chatTransport",
    "conn.oauthClientId",
    "conn.oauthClientSecret",
    "conn.liveVideoUrl",
    "conn.useSocks5",
  ],
  vk: ["pult.channel", "conn.channelSlug", "conn.useSocks5"],
  goodgame: ["pult.channel", "conn.channel"],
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
    const matches = items.filter((item) => {
      const labels = [
        title,
        pageTitle(item, t),
        ...(group === "platforms" ? [t("notes.connection")] : []),
        ...(hints[item] ?? []).map((k) => t(k)),
      ];
      // Match word starts so "ключ" does not match "подключение".
      return labels.some(
        (label) =>
          label
            .toLocaleLowerCase()
            .split(/[^\p{L}\p{N}]+/u)
            .some((word) => word.startsWith(filter)) ||
          label.toLocaleLowerCase().startsWith(filter) ||
          (filter.includes(" ") && label.toLocaleLowerCase().includes(filter)),
      );
    });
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
