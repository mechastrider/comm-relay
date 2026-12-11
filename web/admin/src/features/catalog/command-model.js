export const COMMAND_ACTION_ALERT = "alert";
export const COMMAND_ACTION_SHOW_LEADERBOARD = "show_leaderboard";
export const COMMAND_ACTION_LIKE = "like";
export const COMMAND_ACTION_BUFF = "buff";

export const screenEffects = ["effect_snow", "effect_frost", "effect_fireworks"];

export function normalizeCommandAction(value) {
  if (screenEffects.includes(value)) return value;
  if (value === COMMAND_ACTION_SHOW_LEADERBOARD) {
    return COMMAND_ACTION_SHOW_LEADERBOARD;
  }
  if (value === COMMAND_ACTION_LIKE) {
    return COMMAND_ACTION_LIKE;
  }
  if (value === COMMAND_ACTION_BUFF) {
    return COMMAND_ACTION_BUFF;
  }
  return COMMAND_ACTION_ALERT;
}

export function commandUsesAlertPresentation(value) {
  return normalizeCommandAction(value) === COMMAND_ACTION_ALERT;
}

export function phraseRuleFromDraft(draft) {
  return {
    enabled: draft.phrase_enabled,
    groups: draft.phrase_groups.trim() ? draft.phrase_groups.split("\n").map(line => line.split("|").map(phrase => phrase.trim())) : [],
    allow_typo: draft.phrase_typo,
    pause_seconds: Number(draft.phrase_pause),
  };
}

export function buildCommandPayload(common, presentation) {
  const action = normalizeCommandAction(common && common.action);
  const payload = {
    trigger: String(common && common.trigger || ""),
    aliases: Array.isArray(common && common.aliases) ? common.aliases : [],
    enabled: common ? Boolean(common.enabled) : true,
    action: action,
    cooldown_seconds: Number(common && common.cooldown_seconds),
  };
  if (screenEffects.includes(action)) return { ...payload, duration_ms: presentation.duration_ms, effect_density_pct: common.effect_density_pct, phrase_rule: common.phrase_rule };
  if (action === COMMAND_ACTION_ALERT) {
    return Object.assign(payload, presentation || {});
  }
  if (action === COMMAND_ACTION_LIKE) {
    return Object.assign(payload, {
      award_id: String(common && common.award_id != null ? common.award_id : ""),
    });
  }
  if (action === COMMAND_ACTION_BUFF) {
    return Object.assign(payload, {
      points: Number(common && common.points),
    });
  }
  return payload;
}
