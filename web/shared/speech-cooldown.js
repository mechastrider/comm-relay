export function isSpeechCooldown(state) {
  return state === "viewer_cooldown" || state === "global_interval";
}

export function remainingLabel(deadline, now, t) {
  const seconds = Math.ceil((deadline - now) / 1000);
  return seconds > 0
    ? " · " + t("ai.remaining").replace("{seconds}", String(seconds))
    : "";
}

export async function forceSpeech(platform, id, t) {
  const response = await fetch("/api/ai-messages/force", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ platform, id }),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      result.code
        ? t("ai.state." + result.code)
        : result.error || response.statusText,
    );
  return t("ai.state." + result.state);
}
