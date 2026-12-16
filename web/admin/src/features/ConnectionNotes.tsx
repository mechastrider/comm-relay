import { Link } from "react-router";
import { useLocale } from "../app/locale";

const topics = {
  twitch: ["twitchAccess", "twitchProxy"],
  youtubePage: ["pageAccess", "pageChanges"],
  youtubeApi: ["apiAccess", "apiQuota"],
  vk: ["vkAccess", "vkChanges"],
  goodgame: ["goodgameAccess", "goodgameHistory"],
  about: ["local", "network", "secrets", "backup"],
};

export function ConnectionNotes({ topic }: { topic: keyof typeof topics }) {
  const { t } = useLocale();
  const platform = topic !== "about";
  return (
    <details className="connection-notes field-hint">
      <summary>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
          <circle cx="8" cy="8" r="6.5" />
          <path d="M8 7v4M8 4.5v1" strokeWidth="1.5" />
        </svg>
        {t(platform ? "notes.connection" : "notes.privacy")}
      </summary>
      <ul>
        {topics[topic].map((key) => <li key={key}>{t("notes." + key)}</li>)}
        {platform && <li>{t("notes.retry")}</li>}
      </ul>
      {platform && <Link to="/settings/diagnostics">{t("notes.diagnostics")}</Link>}
    </details>
  );
}
