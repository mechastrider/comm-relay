import schema from "./fields.json";
import {
  extractSectionValuesFromConfig,
  applySectionToConfig,
} from "./model.js";
import type { PublicConfig } from "../../services/types";
import type { FieldValues } from "./Fields";

export type Section = "platforms" | "network" | "data" | "application";
export const sections: Section[] = [
  "platforms",
  "network",
  "data",
  "application",
];
interface Field {
  section: string;
  path: string;
  kind: string;
  scale?: number;
}
export const fields: Record<string, Field> = schema;
function readPath(object: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === "object"
          ? (value as Record<string, unknown>)[key]
          : undefined,
      object,
    );
}
function writePath(
  object: Record<string, unknown>,
  path: string,
  value: unknown,
) {
  const keys = path.split(".");
  let current = object;
  for (const key of keys.slice(0, -1)) {
    if (!current[key] || typeof current[key] !== "object") current[key] = {};
    current = current[key] as Record<string, unknown>;
  }
  current[keys[keys.length - 1]] = value;
}
export function sectionValues(
  config: PublicConfig,
  section: Section,
): FieldValues {
  const source = extractSectionValuesFromConfig(config, section);
  return Object.fromEntries(
    Object.entries(fields)
      .filter(([, field]) => field.section === section)
      .map(([id, field]) => {
        const value = readPath(source, field.path);
        return [
          id,
          field.kind === "boolean"
            ? Boolean(value)
            : field.kind === "lines"
              ? Array.isArray(value)
                ? value.join("\n")
                : ""
              : String(
                  typeof value === "number"
                    ? value * (field.scale ?? 1)
                    : (value ?? ""),
                ),
        ];
      }),
  );
}
/** Build a full update from the fresh server snapshot, never from another draft. */
export function configUpdateBase(config: PublicConfig) {
  return {
    ...config,
    network: {
      socks5: {
        address: config.network.socks5.address,
        username: config.network.socks5.username,
        password: "",
      },
    },
    youtube: {
      ...config.youtube,
      oauth: { client_id: config.youtube.oauth.client_id, client_secret: "" },
    },
  };
}
export function composeSectionUpdate(
  config: PublicConfig,
  section: Section,
  values: FieldValues,
  page: string,
  baseline: FieldValues,
  conflict: string,
) {
  const fresh = sectionValues(config, section);
  const draft: Record<string, unknown> = {};
  for (const [id, field] of Object.entries(fields)) {
    if (field.section !== section) continue;
    const edited = values[id] !== baseline[id];
    if (edited && fresh[id] !== baseline[id] && fresh[id] !== values[id])
      throw new Error(conflict);
    const raw = edited ? values[id] : fresh[id];
    const value =
      field.kind === "boolean"
        ? Boolean(raw)
        : field.kind === "number"
          ? String(raw).trim()
            ? Number(raw) / (field.scale ?? 1)
            : Number.NaN
          : field.kind === "lines"
            ? String(raw)
                .split(/[\n,]/)
                .map((item) => item.trim())
                .filter(Boolean)
            : String(raw ?? "");
    writePath(draft, field.path, value);
  }
  const latest = configUpdateBase(config);
  const updated = applySectionToConfig(latest, section, draft);
  // Only the visible leaf owns changes. Siblings may have changed on the server.
  if (page && section === "platforms")
    return { ...latest, [page]: updated[page] };
  if (page && section === "network") {
    return page === "proxy"
      ? { ...latest, network: updated.network }
      : { ...latest, server_port: updated.server_port };
  }
  return updated;
}
