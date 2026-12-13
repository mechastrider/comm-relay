import { clock, durationEditor, localTime, remaining } from "./stream-time.js";

const endpoint = "/api/sessions/timer";

function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function button(label, fn) {
  const node = element("button", "btn-physical btn-small", label);
  node.type = "button";
  node.addEventListener("click", fn);
  return node;
}

export function mountTimer(host, translate) {
  const t = (key, vars) => translate("timer." + key, vars);
  let snapshot,
    editor,
    duration,
    pending = false,
    online = false;
  let disposed = false,
    stale = true,
    reading = false,
    again = false;
  let generation = 0;
  const trigger = button("", open);
  trigger.className = "stream-clock";
  trigger.setAttribute("aria-haspopup", "dialog");
  const icon = element("span", "stream-clock-icon");
  const digits = element("span");
  digits.setAttribute("role", "timer");
  digits.setAttribute("aria-live", "off");
  trigger.append(icon, digits);
  host.append(trigger);

  const dialog = element("dialog", "stream-panel");
  const header = element("header");
  const title = element("strong");
  const close = button("×", () => dialog.close());
  header.append(title, close);
  const body = element("div", "stream-panel-body");
  const balance = element("strong", "stream-balance");
  const facts = element("dl");
  const values = new Map();
  for (const key of ["started", "duration", "added", "finish", "elapsed"]) {
    const term = element("dt");
    const detail = element("dd");
    facts.append(term, detail);
    values.set(key, { term, detail });
  }
  const controls = element("fieldset");
  const status = element("div", "stream-feedback");
  status.setAttribute("role", "status");
  const warning = element("div", "stream-warning");
  const retry = button("", refresh);
  body.append(balance, facts, controls, status, warning, retry);
  dialog.append(header, body);
  document.body.append(dialog);

  function tick() {
    const now = Date.now();
    const value = snapshot?.enabled
      ? remaining(snapshot.deadline_at, now)
      : null;
    const label = [t("title"), value && t(value.level), stale && t("offline")]
      .filter(Boolean)
      .join(" · ");
    if (trigger.title !== label) {
      trigger.title = label;
      trigger.setAttribute("aria-label", label);
    }
    trigger.dataset.level = value?.level ?? "off";
    trigger.classList.toggle("is-stale", stale && !!snapshot);
    digits.textContent = value?.text ?? "";
    if (!dialog.open) return;
    controls.disabled = pending || stale || !snapshot;
    const message = stale ? t(online ? "failed" : "offline") : "";
    if (warning.textContent !== message) warning.textContent = message;
    retry.hidden = !online || (!stale && !!snapshot);
    retry.disabled = reading;
    balance.hidden = !value;
    facts.hidden = !value;
    if (!value) return;
    balance.dataset.level = value.level;
    balance.textContent = value.text;
    const start = Date.parse(snapshot.started_at);
    const end = Date.parse(snapshot.deadline_at);
    const added = Math.round((end - start) / 60000) - snapshot.duration_minutes;
    const details = [
      ["started", localTime(start, now)],
      ["duration", t("mins", { minutes: snapshot.duration_minutes })],
      ["added", t("mins", { minutes: added })],
      ["finish", localTime(end, now)],
      ["elapsed", clock(Math.max(0, Math.floor((now - start) / 1000)))],
    ];
    for (const [key, text] of details) {
      const { term, detail } = values.get(key);
      if (term.textContent !== t(key)) term.textContent = t(key);
      if (detail.textContent !== text) detail.textContent = text;
    }
  }

  function showEditor() {
    const anchor = snapshot.enabled ? Date.parse(snapshot.started_at) : null;
    const save = button(t(snapshot.enabled ? "save" : "start"), () =>
      submit(snapshot.enabled ? "set_duration" : "start", {
        duration_minutes: duration,
      }),
    );
    save.classList.add("btn-start");
    editor = durationEditor(
      translate,
      snapshot.duration_minutes,
      anchor,
      (n) => {
        duration = n;
        save.disabled = !n;
      },
    );
    controls.replaceChildren(element("strong", "", t("minutes")), editor.root);
    if (snapshot.enabled) {
      controls.append(
        element("small", "", t("replace")),
        button(t("cancel"), actions),
      );
    }
    controls.append(save);
  }

  function actions() {
    editor?.destroy();
    editor = null;
    controls.replaceChildren();
    if (!snapshot) return;
    if (!snapshot.enabled) return showEditor();
    const group = element("div", "stream-extend");
    for (const minutes of [5, 15, 30]) {
      const add = button("+" + minutes, () => submit("extend", { minutes }));
      add.setAttribute("aria-label", t("extend", { minutes }));
      group.append(add);
    }
    controls.append(
      element("strong", "", t("add")),
      group,
      button(t("edit"), () => {
        showEditor();
        controls.querySelector("input").focus();
      }),
      button(t("disable"), () => submit("disable", {})),
    );
  }

  function open() {
    title.textContent = t("title");
    dialog.setAttribute("aria-label", t("title"));
    close.setAttribute("aria-label", t("close"));
    retry.textContent = t("retry");
    status.textContent = "";
    actions();
    dialog.showModal();
    tick();
    void refresh();
  }
  dialog.addEventListener("close", () => {
    editor?.destroy();
    editor = null;
    trigger.focus();
  });

  function accept(next) {
    const changed =
      snapshot?.session_id !== next.session_id ||
      snapshot?.revision !== next.revision;
    snapshot = next;
    stale = !online;
    if (changed && dialog.open) {
      if (editor && !pending) status.textContent = t("conflict");
      actions();
    }
  }

  // Coalesce bursts. A response started before a write cannot undo its result.
  async function refresh() {
    if (disposed || !online) return;
    if (reading || pending) {
      again = true;
      return;
    }
    reading = true;
    again = false;
    const token = generation;
    try {
      const response = await fetch(endpoint, {
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error();
      const next = await response.json();
      if (!disposed && token === generation) accept(next);
    } catch {
      if (token === generation) stale = true;
    } finally {
      reading = false;
      if (!disposed) tick();
      if (again) void refresh();
    }
  }

  async function submit(action, fields) {
    if (pending || stale || !snapshot) return;
    pending = true;
    generation++;
    status.textContent = t("saving");
    tick();
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          action,
          ...fields,
          session_id: snapshot.session_id,
          revision: snapshot.revision,
        }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const next = await response.json();
      if (disposed) return;
      accept(next);
      status.textContent = t(action === "disable" ? "disabled" : "saved");
    } catch (error) {
      stale = true;
      status.textContent = t(error.message === "409" ? "conflict" : "failed");
      again = true;
    } finally {
      pending = false;
      if (!disposed) tick();
      if (again) void refresh();
    }
  }

  const timer = setInterval(() => {
    if (snapshot?.enabled || dialog.open) tick();
  }, 1000);
  const poll = setInterval(refresh, 30000);
  window.addEventListener("focus", refresh);
  tick();
  return {
    refresh,
    tick,
    connect(connected) {
      online = connected;
      stale = true;
      tick();
      if (online) void refresh();
    },
    destroy() {
      disposed = true;
      clearInterval(timer);
      clearInterval(poll);
      window.removeEventListener("focus", refresh);
      editor?.destroy();
      dialog.remove();
      trigger.remove();
    },
  };
}
