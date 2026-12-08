import { applyDomTranslations, readCachedLocale, setLocale, t } from "/shared/i18n.js";

setLocale(readCachedLocale());
applyDomTranslations(document);

const form = document.querySelector("form");
const { actor, nickname, message } = form.elements;
const send = form.querySelector("button");
const status = document.querySelector('[role="status"]');

const nicknames = new Map();
function selectActor() {
  nickname.value = nicknames.get(actor.value) || "";
  nickname.placeholder = actor.selectedOptions[0].text;
  nickname.setCustomValidity("");
}
actor.addEventListener("change", selectActor);
nickname.addEventListener("input", () => {
  nicknames.set(actor.value, nickname.value);
  nickname.setCustomValidity("");
});
selectActor();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  const name = nickname.value.trim();
  if (Array.from(name).length > 64) {
    nickname.setCustomValidity(t("sim.nicknameLength"));
    nickname.reportValidity();
    return;
  }
  const text = message.value.trim();
  if (!text) {
    status.textContent = t("sim.empty");
    message.focus();
    return;
  }

  nickname.readOnly = true;
  send.disabled = true;
  message.readOnly = true;
  actor.disabled = true;
  status.textContent = "";
  try {
    const response = await fetch(form.action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor: actor.value, nickname: name, message: text }),
    });
    if (!response.ok) throw new Error(String(response.status));
    status.textContent = t("sim.sent", { actor: name || actor.selectedOptions[0].text, text });
    message.value = "";
  } catch {
    status.textContent = t("sim.error");
  } finally {
    nickname.readOnly = false;
    send.disabled = false;
    message.readOnly = false;
    actor.disabled = false;
    message.focus();
  }
});
