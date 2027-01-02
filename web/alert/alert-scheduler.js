const DEFAULT_MAX_PENDING = 20;
const DEFAULT_COMMAND_TTL_MS = 10_000;

function nonBlankString(value) {
  return typeof value === "string" && value.trim() !== "";
}

// Keep older command frames working: source and created_at were absent before
// the stable envelope, so they retain command scheduling and receive time.
// Avatar, quote, and sound are presentation-only optional fields.
export function isValidAlertEnvelope(alert) {
  if (!alert || typeof alert !== "object" || Array.isArray(alert)) {
    return false;
  }
  if (!nonBlankString(alert.name) || typeof alert.text !== "string") {
    return false;
  }
  if (
    !Number.isFinite(alert.points) ||
    !Number.isFinite(alert.duration_ms) ||
    alert.duration_ms <= 0
  ) {
    return false;
  }
  if (alert.source === "ai_message") {
    return (
      alert.points === 0 &&
      nonBlankString(alert.job_id) &&
      Number.isFinite(Date.parse(alert.expires_at))
    );
  }
  if (alert.source === "award" || alert.source === "contract") {
    const contract =
      nonBlankString(alert.contract_id) &&
      nonBlankString(alert.contract_title) &&
      nonBlankString(alert.contract_objective);
    return (
      alert.points > 0 &&
      nonBlankString(alert.award_name) &&
      (contract || (alert.source === "award" && nonBlankString(alert.award_id)))
    );
  }
  if (alert.source === "greeting") {
    return (
      alert.points === 0 &&
      (alert.greeting_kind === "new_viewer" ||
        alert.greeting_kind === "returning_viewer")
    );
  }
  if (alert.source === "progression") {
    return (
      nonBlankString(alert.viewer_id) &&
      ((alert.level && nonBlankString(alert.level.title)) ||
        (Array.isArray(alert.achievements) &&
          alert.achievements.some(function (item) {
            return item && nonBlankString(item.name);
          })))
    );
  }
  return true;
}

function laneFor(alert) {
  return alert &&
    (alert.source === "award" ||
      alert.source === "contract" ||
      alert.source === "progression")
    ? "award"
    : "command";
}

function createdAtMs(alert, receivedAt) {
  if (alert && typeof alert.created_at === "string") {
    const parsed = Date.parse(alert.created_at);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return receivedAt;
}

/**
 * Keeps alert delivery page-local: one visible item and two FIFO pending lanes.
 * The injected clock makes expiry deterministic without coupling it to DOM timers.
 */
export function createAlertScheduler(options = {}) {
  const now = typeof options.now === "function" ? options.now : Date.now;
  const maxPending = options.maxPending || DEFAULT_MAX_PENDING;
  const commandTTLms = options.commandTTLms || DEFAULT_COMMAND_TTL_MS;
  let visible = null;
  let dialogue = false;
  const replies = [];
  const awards = [];
  const commands = [];
  const seenAI = new Set();

  function isExpiredCommand(item, current) {
    if (item.alert.source === "ai_message")
      return current >= Date.parse(item.alert.expires_at);
    return item.lane === "command" && current - item.scheduledAt > commandTTLms;
  }

  function removeExpiredCommands() {
    const current = now();
    const active = commands.filter(function (item) {
      return !isExpiredCommand(item, current);
    });
    commands.splice(0, commands.length, ...active);
  }

  function pendingCount() {
    return awards.length + commands.length;
  }

  function takeNext() {
    if (visible) {
      return null;
    }
    removeExpiredCommands();
    for (let i = replies.length - 1; i >= 0; i--)
      if (isExpiredCommand(replies[i], now())) replies.splice(i, 1);
    if (dialogue) {
      const i = replies.findIndex((item) => item.alert.priority === 2);
      if (i >= 0) visible = replies.splice(i, 1)[0];
      else if (
        awards.length &&
        !awards[0].alert.sound_file &&
        !awards[0].alert.sound &&
        !awards[0].alert.voice
      )
        visible = awards.shift();
    } else
      visible = awards.shift() || replies.shift() || commands.shift() || null;
    return visible ? visible.alert : null;
  }

  function insert(item) {
    removeExpiredCommands();
    if (item.lane === "award") {
      if (pendingCount() >= maxPending) {
        if (commands.length > 0) {
          commands.shift();
        } else {
          awards.shift();
        }
      }
      awards.push(item);
      return true;
    }

    if (pendingCount() >= maxPending && item.alert.source === "ai_message") {
      const index = commands.findIndex(
        (entry) => entry.alert.source === "ai_message",
      );
      if (index < 0) return false;
      commands.splice(index, 1);
    }
    if (pendingCount() >= maxPending) {
      if (commands.length === 0) {
        return false;
      }
      commands.shift();
    }
    commands.push(item);
    return true;
  }

  return {
    dialogue(active) {
      dialogue = Boolean(active);
      return takeNext();
    },
    enqueue(alert) {
      if (!isValidAlertEnvelope(alert)) {
        return null;
      }
      if (alert.source === "ai_message") {
        if (seenAI.has(alert.job_id)) return null;
        seenAI.add(alert.job_id);
        if (seenAI.size > 2000) seenAI.delete(seenAI.values().next().value);
      }
      const receivedAt = now();
      const item = {
        alert,
        lane: laneFor(alert),
        scheduledAt: createdAtMs(alert, receivedAt),
      };

      if (isExpiredCommand(item, receivedAt)) {
        return null;
      }
      removeExpiredCommands();
      if (alert.source === "ai_message" && alert.priority) {
        replies.push(item);
        replies.sort((a, b) => a.alert.priority - b.alert.priority);
        return takeNext();
      }
      if (!visible) {
        insert(item);
        return takeNext();
      }
      insert(item);
      return null;
    },

    cancelAI(frame) {
      const matches = (item) =>
        item?.alert.source === "ai_message" &&
        !item.alert.scene &&
        (frame.all === true ||
          (Array.isArray(frame.job_ids) &&
            frame.job_ids.includes(item.alert.job_id)));
      const cancelVoice = (item) =>
        item?.alert.voice &&
        (frame.all === true ||
          frame.job_ids?.includes(item.alert.voice.job_id));
      const stopVoice = !!cancelVoice(visible);
      for (const item of [visible, ...awards]) {
        if (cancelVoice(item)) delete item.alert.voice;
      }
      for (let i = replies.length - 1; i >= 0; i--)
        if (matches(replies[i])) replies.splice(i, 1);
      const remaining = commands.filter((item) => !matches(item));
      commands.splice(0, commands.length, ...remaining);
      const canceledVisible = matches(visible);
      if (canceledVisible) visible = null;
      return {
        ...(stopVoice ? { stopVoice: true } : {}),
        canceledVisible,
        next: canceledVisible ? takeNext() : null,
      };
    },

    attachLevelVoice(frame) {
      if (dialogue) return null;
      if (
        !nonBlankString(frame.event_id) ||
        !(Date.parse(frame.expires_at) > now())
      )
        return null;
      const item = [visible, ...awards].find(
        (entry) =>
          entry?.alert.source === "progression" &&
          entry.alert.event_id === frame.event_id,
      );
      if (!item || item.alert.voice) return null;
      item.alert.voice = frame;
      return item === visible ? item.alert : null;
    },

    completeVisible() {
      visible = null;
      return takeNext();
    },

    reset() {
      seenAI.clear();
      dialogue = false;
      replies.length = 0;
      visible = null;
      awards.splice(0, awards.length);
      commands.splice(0, commands.length);
    },

    snapshot() {
      removeExpiredCommands();
      return {
        visible: visible ? visible.alert : null,
        awards: awards.map(function (item) {
          return item.alert;
        }),
        commands: commands.map(function (item) {
          return item.alert;
        }),
      };
    },
  };
}
