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

const unlockForm = document.getElementById("unlock-form");
const achievement = document.getElementById("achievement");
const unlockButton = unlockForm.querySelector("button");
async function loadAchievements() {
  try {
    const response = await fetch("/api/progression/achievements");
    if (!response.ok) throw new Error(String(response.status));
    const { achievements } = await response.json();
    const selected = achievement.value;
    achievement.replaceChildren(...achievements.map(item => new Option(item.name, item.id, false, item.id === selected)));
  } catch {
    status.textContent = t("sim.error");
  }
}
void loadAchievements();
window.addEventListener("focus", loadAchievements);
unlockForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (unlockButton.disabled || !achievement.value) return;
  unlockButton.disabled = true;
  try {
    const response = await fetch("/api/simulator/unlock", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({actor: actor.value, nickname: nickname.value.trim(), achievement_id: achievement.value}),
    });
    if (!response.ok) throw new Error(String(response.status));
    status.textContent = t("sim.unlocked");
  } catch {
    status.textContent = t("sim.error");
  } finally {
    unlockButton.disabled = false;
  }
});
