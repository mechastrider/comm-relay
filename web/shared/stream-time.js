export function clock(seconds) {
  const value = Math.abs(seconds);
  const parts = [
    Math.floor(value / 3600),
    Math.floor(value / 60) % 60,
    value % 60,
  ];
  return (
    (seconds < 0 ? "−" : "") +
    parts.map((n) => String(n).padStart(2, "0")).join(":")
  );
}

export function remaining(deadline, now) {
  const seconds = Math.ceil((Date.parse(deadline) - now) / 1000) || 0;
  const level =
    seconds <= 0
      ? "expired"
      : seconds <= 300
        ? "red"
        : seconds <= 900
          ? "orange"
          : seconds <= 1800
            ? "yellow"
            : "quiet";
  return { seconds, level, text: clock(seconds) };
}

export function normalizedMinutes(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= 153722865
    ? Math.max(5, Math.round(n / 5) * 5)
    : 0;
}

export function localTime(timestamp, now = Date.now()) {
  const date = new Date(timestamp);
  const dateStyle =
    date.toDateString() === new Date(now).toDateString() ? undefined : "short";
  return date.toLocaleString(document.documentElement.lang, {
    dateStyle,
    timeStyle: "short",
    hour12: false,
  });
}

// Shared by the new stream form and both live panels.
export function durationEditor(t, initial, anchor, onChange) {
  const root = document.createElement("div");
  root.className = "stream-duration";
  const controls = document.createElement("div");
  const input = document.createElement("input");
  input.type = "number";
  // Keep keyboard steps consistent with the increment buttons.
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      input.value = String(
        Math.max(
          5,
          normalizedMinutes(input.value) + (event.key === "ArrowUp" ? 5 : -5),
        ),
      );
      update();
    }
  });
  input.inputMode = "numeric";
  input.step = "5";
  input.min = "5";
  input.value = String(initial);
  input.setAttribute("aria-label", t("timer.minutes"));
  const preview = document.createElement("span");
  preview.className = "field-hint";
  function update() {
    const n = normalizedMinutes(input.value);
    const now = Date.now();
    preview.textContent = n
      ? t("timer.preview", {
          minutes: n,
          time: localTime((anchor ?? now) + n * 60000, now),
        })
      : t("timer.invalid");
    input.setAttribute("aria-invalid", String(!n));
    onChange(n);
  }
  input.addEventListener("input", update);
  input.addEventListener("change", () => {
    const n = normalizedMinutes(input.value);
    if (n) input.value = String(n);
    update();
  });
  let repeat;
  function stop() {
    clearTimeout(repeat);
  }
  function step(delta) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn-physical btn-small";
    button.textContent = delta > 0 ? "+5" : "−5";
    button.setAttribute(
      "aria-label",
      t(delta > 0 ? "timer.more" : "timer.less"),
    );
    function change() {
      input.value = String(
        Math.max(5, (normalizedMinutes(input.value) || 0) + delta),
      );
      update();
    }
    let held = false;
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      held = false;
      stop();
      repeat = setTimeout(function next() {
        held = true;
        change();
        repeat = setTimeout(next, 110);
      }, 450);
    });
    button.addEventListener("lostpointercapture", stop);
    button.addEventListener("click", (event) => {
      if (!held || event.detail === 0) change();
    });
    return button;
  }
  controls.append(step(-5), input, step(5));
  root.append(controls, preview);
  update();
  const interval = setInterval(update, 10000);
  return {
    root,
    destroy() {
      stop();
      clearInterval(interval);
      root.remove();
    },
  };
}
