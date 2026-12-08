import { applyDomTranslations, readCachedLocale, setLocale, t } from "/shared/i18n.js";

setLocale(readCachedLocale());
applyDomTranslations(document);

const form = document.querySelector("form");
const { actor, message } = form.elements;
const send = form.querySelector("button");
const status = document.querySelector('[role="status"]');

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  const text = message.value.trim();
  if (!text) {
    status.textContent = t("sim.empty");
    message.focus();
    return;
  }

  send.disabled = true;
  message.readOnly = true;
  actor.disabled = true;
  status.textContent = "";
  try {
    const response = await fetch(form.action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor: actor.value, message: text }),
    });
    if (!response.ok) throw new Error(String(response.status));
    status.textContent = t("sim.sent", { actor: actor.selectedOptions[0].text, text });
    message.value = "";
  } catch {
    status.textContent = t("sim.error");
  } finally {
    send.disabled = false;
    message.readOnly = false;
    actor.disabled = false;
    message.focus();
  }
});
