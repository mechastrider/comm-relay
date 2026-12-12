import { applyDomTranslations, readCachedLocale, setLocale, t } from "/shared/i18n.js";

setLocale(readCachedLocale());
applyDomTranslations(document);

const form = document.querySelector("form");
const { actor, nickname, message } = form.elements;
const send = form.querySelector('button[type="submit"]');
const resetViewer = document.getElementById("reset-viewer");
const resetAll = document.getElementById("reset-all");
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

  setBusy(true);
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
    setBusy(false);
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
  setBusy(true);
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
    setBusy(false);
  }
});

function setBusy(busy) {
  nickname.readOnly = message.readOnly = busy;
  for (const control of [actor, send, achievement, unlockButton, resetViewer, resetAll]) {
    control.disabled = busy;
  }
}

async function resetSimulation(all) {
  if (send.disabled) return;
  const name = actor.selectedOptions[0].text;
  const prompt = all ? t("sim.confirmAll") : t("sim.confirmViewer", { actor: name });
  if (!window.confirm(prompt)) return;
  setBusy(true);
  status.textContent = "";
  try {
    const response = await fetch("/api/simulator/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(all
        ? { scope: "all", confirmed: true }
        : { scope: "viewer", actor: actor.value, confirmed: true }),
    });
    if (response.status === 409) {
      status.textContent = t("sim.resetMerged");
      return;
    }
    if (!response.ok || !(await response.json()).reset) throw new Error(String(response.status));
    if (all) {
      nicknames.clear();
      selectActor();
    }
    status.textContent = all ? t("sim.resetAllDone") : t("sim.resetViewerDone", { actor: name });
  } catch {
    status.textContent = t("sim.resetError");
  } finally {
    setBusy(false);
    (all ? resetAll : resetViewer).focus();
  }
}

resetViewer.addEventListener("click", () => resetSimulation(false));
resetAll.addEventListener("click", () => resetSimulation(true));
