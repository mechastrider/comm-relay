import { useState } from "react";
import { diffWordsWithSpace } from "diff";
import { useLocale, type Translate } from "../../app/locale";

type FieldChange = { path: string[]; local: unknown; incoming: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function changes(local: unknown, incoming: unknown, path: string[] = []): FieldChange[] {
  if (local === incoming) return [];
  if (isRecord(local) && isRecord(incoming) && Array.isArray(local) === Array.isArray(incoming)) {
    const keys = new Set([...Object.keys(local), ...Object.keys(incoming)]);
    return [...keys].flatMap(key => changes(local[key], incoming[key], [...path, key]));
  }
  return [{ path, local, incoming }];
}

const labels = new Map([
  ["action", "commands.actionLabel"], ["enabled", "commands.enabledLabel"],
  ["chat_address", "ai.direct"], ["names", "host.chatName"],
  ["aliases", "commands.aliasesLabel"], ["trigger", "ai.trigger"],
  ["duration_ms", "catalog.durationLabel"], ["sound", "catalog.soundLabel"],
  ["sound_volume", "catalog.soundVolumeLabel"], ["image_asset", "catalog.imageLabel"],
  ["image_fit", "catalog.imageFitLabel"], ["image_size_pct", "catalog.imageSizeLabel"],
  ["layout", "catalog.layoutLabel"], ["title", "progression.title"],
  ["description", "progression.description"], ["target", "progression.target"],
  ["name", "progression.name"], ["cooldown_seconds", "commands.cooldownLabel"],
  ["splash_template", "catalog.splashTemplate"], ["display_name", "viewers.displayName"],
  ["keyword_rules", "keywords.title"], ["groups", "keywords.groups"], ["instruction", "keywords.instruction"],
  ["character_id", "keywords.performer"], ["image_ids", "keywords.emotionSummary"], ["allow_typo", "keywords.typo"],
  ["exact_match", "keywords.whole"], ["priority_over_names", "keywords.priorityNames"],
]);

export function packFieldLabel(path: string[], t: Translate): string {
  return path.map(key => {
    const label = labels.get(key);
    if (label) return t(label);
    return /^\d+$/.test(key) ? "#" + (Number(key) + 1) : key;
  }).join(" › ");
}

function display(value: unknown, t: Translate): string {
  if (value === undefined) return t("packs.absent");
  if (typeof value === "string" && value.length > 0) return value;
  return JSON.stringify(value, null, 2);
}

function TextComparison({ local, incoming }: { local: string; incoming: string }) {
  const { t } = useLocale();
  const parts = diffWordsWithSpace(local, incoming, { maxEditLength: 1024, timeout: 60 });
  return <>{(["profile", "repository"] as const).map(side => <div key={side}>
    <strong>{t("packs." + side)}</strong>
    <div className="pack-record">{parts ? parts.map((part, i) => {
      if (part.removed) return side === "profile" && <del key={i}>{part.value}</del>;
      if (part.added) return side === "repository" && <ins key={i}>{part.value}</ins>;
      return part.value;
    }) : side === "profile" ? local : incoming}</div>
  </div>)}</>;
}

function LongText({ local, incoming }: { local: string; incoming: string }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{t("packs.compareText")}</summary>
    {open && <TextComparison local={local} incoming={incoming} />}
  </details>;
}

export function PackComparison({ local, incoming }: { local: unknown; incoming: unknown }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{t("packs.compare")}</summary>
    {open && <>
      {local === undefined || incoming === undefined
        ? <p>{t(local === undefined ? "packs.profileAbsent" : "packs.packAbsent")}</p>
        : <table className="pack-comparison"><thead><tr>
          {["field", "profile", "repository"].map(key => <th scope="col" key={key}>{t("packs." + key)}</th>)}
        </tr></thead><tbody>{changes(local, incoming).map(({ path, local: a, incoming: b }) => {
          const longText = typeof a === "string" && typeof b === "string" && (a.length + b.length > 240 || /\n/.test(a + b));
          return <tr key={JSON.stringify(path)}><th scope="row">{packFieldLabel(path, t)}</th>
            {longText ? <td colSpan={2}><LongText local={a} incoming={b} /></td>
              : <><td>{display(a, t)}</td><td>{display(b, t)}</td></>}
          </tr>;
        })}</tbody></table>}
      <details><summary>{t("packs.raw")}</summary>
        <p>{t("packs.profile")}</p><pre className="pack-record">{display(local, t)}</pre>
        <p>{t("packs.repository")}</p><pre className="pack-record">{display(incoming, t)}</pre>
      </details>
    </>}
  </details>;
}
