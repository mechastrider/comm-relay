export interface Level {
  id: string;
  title: string;
  emblem?: string;
  min_xp: number;
  announce: boolean;
  like_quota: number;
  buff_quota: number;
}
export interface Revision {
  metric: string;
  response_type?: string;
  character_id?: string;
  image_id?: string;
  rule_id?: string;
  subject_id?: string;
  subject_ids?: string[];
  subject_label?: string;
  target: number;
  repeatable: boolean;
}
export interface Achievement {
  icon_asset?: string;
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  secret: boolean;
  announce: boolean;
  revision: Revision;
}
export interface ProgressionSettings {
  host_voice: boolean;
  level_enabled: boolean;
  achievement_enabled: boolean;
  layout: string;
  sound: string;
  sound_volume: number;
  duration_ms: number;
}
export type FieldValue = string | boolean | string[];
export type Values = Record<string, FieldValue>;
export type Group = "level" | "achievement" | "settings";
export const fieldMap: Record<Group, Record<string, string>> = {
  level: {
    id: "id",
    title: "title",
    emblem: "emblem",
    xp: "min_xp",
    announce: "announce",
    "like-quota": "like_quota",
    "buff-quota": "buff_quota",
  },
  achievement: {
    icon: "icon_asset",
    id: "id",
    name: "name",
    description: "description",
    metric: "metric",
    response_type: "response_type",
    character_id: "character_id",
    image_id: "image_id",
    rule_id: "rule_id",
    subject: "subject_id",
    subjects: "subject_ids",
    target: "target",
    enabled: "enabled",
    secret: "secret",
    repeatable: "repeatable",
    announce: "announce",
  },
  settings: {
    "host-voice": "host_voice",
    "level-alert-enabled": "level_enabled",
    "achievement-alert-enabled": "achievement_enabled",
    "alert-layout": "layout",
    "alert-sound": "sound",
    "alert-volume": "sound_volume",
    "alert-duration": "duration_ms",
  },
};
const numeric = new Set([
  "min_xp",
  "like_quota",
  "buff_quota",
  "target",
  "sound_volume",
  "duration_ms",
]);
export function valuesFor(group: Group, source: object): Values {
  const record = source as Record<string, unknown>;
  const values: Values = {};
  for (const [field, key] of Object.entries(fieldMap[group])) {
    const id =
      "progression-" + (group === "settings" ? "" : group + "-") + field;
    const value = record[key];
    if (key === "subject_ids") values[id] = Array.isArray(value) ? value : [];
    else if (
      key === "metric" &&
      value === "character_reply_count" &&
      Array.isArray(record.subject_ids)
    )
      values[id] = "character_reply_list";
    else values[id] = typeof value === "boolean" ? value : String(value ?? "");
  }
  return values;
}
export function payloadFor(
  group: Group,
  values: Values,
): Record<string, FieldValue | number> {
  const payload = Object.fromEntries(
    Object.entries(fieldMap[group]).map(([field, key]) => {
      const value =
        values[
          "progression-" + (group === "settings" ? "" : group + "-") + field
        ];
      return [key, numeric.has(key) ? Number(value) : value];
    }),
  );
  if (group === "achievement") {
    if (payload.metric !== "ai_response_count") {
      for (const key of [
        "response_type",
        "character_id",
        "image_id",
        "rule_id",
      ])
        delete payload[key];
    }
    payload.subject_label = payload.subject_id;
    if (
      payload.metric === "character_reply_list" ||
      payload.metric === "achievement_all"
    ) {
      if (payload.metric === "character_reply_list")
        payload.metric = "character_reply_count";
      payload.target = Array.isArray(payload.subject_ids)
        ? payload.subject_ids.length
        : 0;
      payload.repeatable = false;
    } else {
      delete payload.subject_ids;
    }
  }
  return payload;
}
export const emptyLevel: Level = {
  id: "",
  title: "",
  emblem: "shield",
  min_xp: 0,
  announce: true,
  like_quota: 1,
  buff_quota: 1,
};
export const emptyAchievement: Achievement = {
  id: "",
  name: "",
  description: "",
  enabled: true,
  secret: false,
  announce: true,
  revision: {
    metric: "message_count",
    subject_id: "",
    target: 1,
    repeatable: false,
  },
};
export const emptySettings: ProgressionSettings = {
  host_voice: false,
  level_enabled: true,
  achievement_enabled: true,
  layout: "card",
  sound: "",
  sound_volume: 70,
  duration_ms: 5000,
};
