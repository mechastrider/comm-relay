const admissionReasons = new Set(["scene_busy","scene_viewers_disabled","scene_closing","scene_closed","scene_changed","character_unavailable","already_greeted","session_changed","reaction_disabled","viewer_cooldown", "global_interval", "queue_full", "provider_backoff", "missing_viewer", "invalid_text", "duplicate_message"]);
const setupReasons = new Set(["authentication", "missing_key", "quota_exhausted", "configuration", "storage_error", "llm_not_configured", "tts_not_configured", "character_not_configured", "trigger_conflict"]);
const admissionDeclined = (state) => admissionReasons.has(state) || setupReasons.has(state);

export const aiTerminal = (state) => admissionDeclined(state) || ["skipped","dispatched", "rejected", "failed", "expired", "canceled", "not_accepted", "unavailable", "paused", "rate_limited", "invalid"].includes(state);

export function aiSeverity(state) {
  if (state === "failed") return "error";
  if (admissionDeclined(state) || ["rejected", "invalid", "expired", "canceled", "not_accepted", "unavailable", "paused", "rate_limited", "review_pending"].includes(state)) return "warning";
  return "neutral";
}

export function publicAILabel(status, t) {
  if(status.state==="canceled"&&["scene_changed","scene_closed"].includes(status.cancellation_reason))return t("ai.state."+status.cancellation_reason);
  if (admissionReasons.has(status.state)) return t("ai.state." + status.state);
  if (setupReasons.has(status.state)) return t("ai.public.unavailable");
  if(status.state==="skipped") return t("ai.state.skipped");
  const reply = status.kind === "character_reply" || status.kind==="keyword_reaction";
  if (status.kind==="host_reaction" && status.state==="dispatched") return t("host.reaction")+" · "+status.character_name;
  if (status.state === "dispatched") return reply ? t("ai.public.reply") + (status.character_name ? " · " + status.character_name : "") : t("ai.public.speech");
  if (status.state === "rejected") return t(reply ? "ai.public.replyRejected" : "ai.public.speechRejected");
  if (["queued", "preparing", "verifying", "synthesizing", "ready"].includes(status.state)) return t(reply ? "ai.public.preparingReply" : "ai.public.preparingSpeech");
  const key = "ai.public." + (status.state || "queued");
  const label=t(key);return !label||label===key?t("ai.public.unavailable"):label;
}

// Bounded source/status reconciliation; raw text is never part of the projection.
export function createAIChat({ exists, render, update, t, limit = 200 }) {
  const items = new Map();
  const deleted = new Set();
  const keyOf = (platform, id) => platform + "\0" + id;
  function itemFor(key) {
    if (!items.has(key)) {
      items.set(key, { source: {}, status: {state:"queued", revision:0}, rendered:false, finalDelivered:false });
      if (items.size > limit) items.delete(items.keys().next().value);
    }
    return items.get(key);
  }
  function paint(key, item) {
    const status = item.status;
    const frame = { ...item.source, type:"message", is_command:false, is_ai_message:true, ai_projected:true,
      message: status.state === "rejected" ? "" : (status.display_text || ""), fragments:[],
      ai_state:status.state, ai_label:publicAILabel(status,t), ai_severity:aiSeverity(status.state) };
    if (exists(key)) update(key,frame);
    else if (!item.rendered || (aiTerminal(status.state) && !item.finalDelivered)) render(frame);
    item.rendered=true;
    if (aiTerminal(status.state)) item.finalDelivered=true;
  }
  return {
    message(frame) {
      const key=keyOf(frame.platform,frame.id);
      if (deleted.has(key)) return;
      const item=itemFor(key);
      item.source={...item.source,...frame};
      if (!item.status.revision) item.status.kind = /^\s*!(?:say|m)(?:\s|$)/i.test(frame.message || "") ? "speech" : "character_reply";
      if (frame.ai_status && Number(frame.ai_status.revision)>=Number(item.status.revision)) item.status=frame.ai_status;
      else if (!item.status.revision && frame.ai_state) item.status={state:frame.ai_state,display_text:frame.ai_display_text || "",kind:frame.ai_kind,revision:0};
      paint(key,item);
    },
    status(status) {
      const key=keyOf(status.message_platform,status.message_id);
      if (deleted.has(key)) return;
      const item=itemFor(key);
      if (Number(status.revision || 0) <= Number(item.status.revision) && item.status.revision) return;
      item.status=status;
      item.source={...item.source,platform:status.message_platform,id:status.message_id,display_name:status.name || item.source.display_name,user:status.name || item.source.user};
      paint(key,item);
    },
    remove(platform,id) { const key=keyOf(platform,id); items.delete(key); deleted.add(key); if(deleted.size>limit) deleted.delete(deleted.values().next().value); },
    clear() { items.clear(); deleted.clear(); },
  };
}
