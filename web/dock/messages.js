import { mountTimer } from "/shared/stream-timer.js";
import {setChatHidden} from "/shared/chat-visibility.js";
import { forceSpeech, remainingLabel, isSpeechCooldown } from "/shared/speech-cooldown.js";
import { aiSeverity } from "/shared/ai-status.js";
import { createAIReview } from "/shared/ai-review.js?v=3";
import { appendText, createChatRender } from "/shared/chat-render.js?v=12";
import {
  createGrantFeedbackElement,
  createStrokeIcon,
  visibilityIconPaths,
  createMessageDeleteControl,
  mountMessageGrantActions,
  prefetchAwards,
} from "/shared/reward-picker.js?v=7";
import { applyDomTranslations, setLocale, t } from "/shared/i18n.js?v=21";
import {
  CONTRACT_CONTENT,
  LEADERBOARD_CONTENT,
  contractControlState,
  normalizeViewerContractState,
} from "/shared/viewer-contract-state.js?v=1";
import {
  normalizeVisibilitySnapshot,
  visibilityControlState,
  visibilitySecondsRemaining,
} from "/dock/messages/leaderboard-controls.js?v=2";
import { createCommandOutcomeLive } from "/shared/command-outcome-live.js?v=3";

"use strict";

  const tabs = Array.from(document.querySelectorAll(".dock-tab"));
  const queueFrame = document.getElementById("queue-frame");
  const queueTab = document.getElementById("open-queue");
  const queueHint = document.getElementById("queue-hint");
  const queueCount = document.getElementById("queue-count");
  let pendingIDs = new Set();
  let streamerPending = false;
  let hintTimer;

  function clearQueueSignal() {
    window.clearTimeout(hintTimer);
    queueHint.hidden = true;
    queueTab.classList.remove("queue-arrival");
  }

  function describeQueue() {
    const title = t("live.tabReview");
    const detail = streamerPending ? " · " + t("dock.streamerReview") : "";
    queueTab.title = title + detail;
    queueTab.setAttribute("aria-label", title + (pendingIDs.size ? " · " + queueCount.textContent : "") + detail);
  }

  function renderQueue(items) {
    const arrivals = items.filter(item => !pendingIDs.has(item.id));
    pendingIDs = new Set(items.map(item => item.id));
    streamerPending = items.some(item => item.streamer);
    queueCount.textContent = String(items.length);
    queueTab.classList.toggle("queue-pending", items.length > 0);
    describeQueue();
    if (!streamerPending) queueHint.hidden = true;
    if (!items.length || !queueFrame.hidden) {
      clearQueueSignal();
      return;
    }
    if (!arrivals.length) return;
    // Restart even when a second job arrives during the first pulse.
    queueTab.classList.remove("queue-arrival");
    void queueTab.offsetWidth;
    queueTab.classList.add("queue-arrival");
    if (arrivals.some(item => item.streamer)) {
      window.clearTimeout(hintTimer);
      queueHint.textContent = t("dock.streamerReview");
      queueHint.hidden = false;
      hintTimer = window.setTimeout(() => { queueHint.hidden = true; }, 4000);
    }
  }

  function showTab(next) {
    if (next === queueTab) clearQueueSignal();
    for (const tab of tabs) {
      const active = tab === next;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      const view = document.getElementById(tab.getAttribute("aria-controls"));
      // Keep chat laid out while hidden, so arrivals preserve its reading anchor.
      view.inert = !active;
      if (view.dataset.route) {
        view.hidden = !active;
        if (active && !view.hasAttribute("src")) {
          view.title = tab.getAttribute("aria-label");
          view.src = "/#/" + view.dataset.route;
        }
      }
    }
    next.focus();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => showTab(tab));
    tab.addEventListener("keydown", event => {
      const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      showTab(tabs[(next + tabs.length) % tabs.length]);
    });
  });
  window.addEventListener("message", event => {
    if (event.origin !== location.origin || event.source !== queueFrame.contentWindow ||
        event.data?.type !== "comm-relay:review-complete") return;
    const {platform, messageID, state} = event.data;
    if (platform && messageID && typeof state === "string") {
      finishReview(messageKey({platform, id:messageID}), state);
    }
    if (!queueFrame.hidden) showTab(tabs[0]);
    void refreshQueueCount();
  });
  const stop = document.getElementById("dock-stop");
  const feedback = document.getElementById("dock-feedback");
  let feedbackTimer;
  function showStopFeedback(message, error) {
    clearTimeout(feedbackTimer);
    feedback.textContent = t(message);
    feedback.dataset.error = String(error);
    feedback.hidden = false;
    if (!error) feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 3500);
  }
  stop.addEventListener("click", async () => {
    stop.disabled = true;
    try {
      const result = await fetch("/api/ai-messages/stop", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (!result.ok) throw new Error();
      showStopFeedback("ai.stopped", false);
      void refreshQueueCount();
    } catch { showStopFeedback("ai.error.operation", true); }
    finally { stop.disabled = false; }
  });
  const sceneTab = document.getElementById("open-scenes");
  const sceneHint = document.getElementById("scene-hint");
  let sceneRejections;
  let sceneTimer;
  let activeScene;

  function describeScene() {
    const scene = activeScene;
    const label = [t("nav.scenes")];
    if (scene) {
      label.push(scene.title, t("scenes." + scene.phase));
      if (scene.phase !== "discussion") label.push(scene.step + "/" + scene.count);
    }
    sceneTab.title = label.join(" · ");
    sceneTab.setAttribute("aria-label", sceneTab.title);
  }

  function clearSceneSignal() {
    window.clearTimeout(sceneTimer);
    sceneHint.hidden = true;
    sceneTab.classList.remove("scene-rejected");
  }

  function renderScene({scene, scene_rejections: count}) {
    const rejected = sceneRejections !== undefined && count > sceneRejections;
    sceneRejections = count;
    activeScene = scene;
    sceneTab.dataset.phase = scene?.phase || "";
    describeScene();
    if (!scene || scene.phase === "discussion") {
      clearSceneSignal();
    } else if (rejected) {
      clearSceneSignal();
      sceneHint.textContent = t("dock.sceneRejected");
      sceneHint.hidden = false;
      void sceneTab.offsetWidth;
      sceneTab.classList.add("scene-rejected");
      sceneTimer = window.setTimeout(clearSceneSignal, 4500);
    }
  }

  const external = document.getElementById("external-pause");
  let paused = false;
  let externalBusy = false;
  let noticeKey, noticeTimer, operatorFeedback;
  let reactionHints = {};
  const voicePanel = document.getElementById("voice-feedback");
  const dialogueWait = document.getElementById("dialogue-wait");

  // Settings and operator feedback arrive independently during startup.
  function describeOperator() {
    if (!operatorFeedback) return;
    const { warning, waiting, notice } = operatorFeedback;
    dialogueWait.textContent = (warning ? "⚠ " : "") + t("dlg.title") + " · " + t("scenes.pendingReplies") + " " + waiting;
    if (!notice) return;
    voicePanel.querySelector("summary").textContent =
      "🎙 " + (notice.character || notice.target) + " · " + t("ai.state." + notice.state);
    const detail = [notice.stage ? t("mod." + notice.stage) : "", notice.reason || notice.code].filter(Boolean).join(" · ");
    const status = voicePanel.querySelector("span");
    if (status.textContent !== detail) status.textContent = detail;
  }

  function showOperator(info) {
    if (!info) return;
    operatorFeedback = info;
    dialogueWait.hidden = !info.active || !info.waiting;
    const item = info.notice;
    voicePanel.hidden = !item;
    const key = item ? item.id + ":" + item.revision : undefined;
    if (key !== noticeKey) {
      noticeKey = key;
      clearTimeout(noticeTimer);
      voicePanel.open = !!item;
      if (item && item.state !== "review_pending") {
        noticeTimer = setTimeout(() => { voicePanel.open = false; }, 5000);
      }
    }
    describeOperator();
    const hints=info.hints||{};
    if(JSON.stringify(hints)!==JSON.stringify(reactionHints)){
      reactionHints=hints;
      renderMessages(false);
    }
  }
  async function updateExternal(toggle) {
    if (!external || externalBusy) return;
    externalBusy = true;
    external.disabled = true;
    try {
      const response = await fetch("/api/ai-messages/external-control", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify(toggle ? {paused:!paused} : {}),
      });
      if (!response.ok) throw new Error();
      const state = await response.json();
      renderScene(state);showOperator(state.operator);
      paused = state.state === "external_paused";
      external.hidden = !state.enabled;
      external.textContent = t(paused ? "external.resume" : "external.pause");
      if (toggle) showStopFeedback(paused ? "external.paused" : "external.active",false);
    } catch {
      if (toggle) showStopFeedback("ai.error.operation",true);
    } finally { externalBusy = false; external.disabled = false; }
  }
  external?.addEventListener("click",()=>void updateExternal(true));
  let countTimer;
  let countGeneration = 0;
  async function refreshQueueCount() {
    void updateExternal(false);
    window.clearTimeout(countTimer);
    const generation = ++countGeneration;
    try {
      const response = await fetch("/api/ai-messages?state=review_pending&limit=100", {cache:"no-store"});
      if (!response.ok) throw new Error("queue unavailable");
      const page = await response.json();
      if (generation === countGeneration) renderQueue(page.items ?? []);
    } catch {
      if (generation === countGeneration) {
        queueCount.textContent = "—";
        describeQueue();
      }
    } finally {
      if (generation === countGeneration) countTimer = window.setTimeout(refreshQueueCount, external && !external.hidden ? 1500 : 3000);
    }
  }
  void refreshQueueCount();

  const MESSAGE_LIMIT = 100;
  const SCROLL_THRESHOLD_PX = 48;
  const INITIAL_RECONNECT_MS = 500;
  const MAX_RECONNECT_MS = 10000;

  const panel = document.getElementById("message-panel");
  const list = document.getElementById("messages");
  const emptyState = document.getElementById("empty-state");
  const visibilityStatus = document.getElementById("leaderboard-visibility-status");
  const visibilityCountdown = document.getElementById("leaderboard-visibility-countdown");
  const toolbarError = document.getElementById("leaderboard-toolbar-error");
  const alwaysActions = document.getElementById("leaderboard-always-actions");
  const alwaysVisibleSwitch = document.getElementById("leaderboard-always-visible");
  const timedActions = document.getElementById("leaderboard-timed-actions");
  const showButton = document.getElementById("leaderboard-show");
  const showLabel = document.getElementById("leaderboard-show-label");
  const pinButton = document.getElementById("leaderboard-pin");
  const pinLabel = document.getElementById("leaderboard-pin-label");
  const hideButton = document.getElementById("leaderboard-hide");
  const contractActions = document.getElementById("contract-presentation-actions");
  const contractButton = document.getElementById("contract-show-objective");
  const contractLeaderboardButton = document.getElementById("contract-show-leaderboard");
  const contractRepeatButton = document.getElementById("contract-repeat-announcement");

  let messages = [];
  const reviewPanels = new Map();
  const visibilityFilter = document.getElementById("chat-visibility-filter");
  const includesHidden = () => visibilityFilter.value === "all";
  visibilityFilter.addEventListener("change", () => {
    visibilityFilter.parentElement.dataset.active = String(includesHidden());
    renderMessages(false);
    if (includesHidden()) void loadRecentMessages();
  });
  const aiStates = new Map();
  // A successful HTTP decision can arrive before (or without) its status frame.
  const decisions = new Map();
  function finishReview(key, state) {
    if (aiStates.has(key) && aiStates.get(key).state !== "review_pending") return;
    decisions.set(key, state);
    if (decisions.size > MESSAGE_LIMIT) decisions.delete(decisions.keys().next().value);
    renderMessages(false);
  }
  let socket = null;
  let reconnectTimer = null;
  let reconnectDelayMs = INITIAL_RECONNECT_MS;
  let shouldRun = true;
  let visibilitySnapshot = null;
  let visibilityDisplaySeconds = 15;
  const visibilityActionsInFlight = new Set();
  let contractSnapshot = null;
  let contractActionInFlight = "";
  let previewSettings = {
    enabled: false,
    allowed_hosts: [],
    max_width_px: 320,
    max_height_px: 180,
  };
  function createTimeFormatter(locale) {
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
  }

  function applyDockLocale(locale) {
    const next = locale === "en-GB" ? "en-GB" : "ru-RU";
    setLocale(next);
    timerPanel.tick();
    applyDomTranslations(document);
    describeScene();
    describeQueue();
    describeOperator();
    visibilityFilter.querySelector("optgroup").label = t("chat.visibilityFilter");
    if (emptyState) {
      emptyState.textContent = t("dock.waiting");
    }
    renderVisibilityStatus();
    renderVisibilityControls();
    renderContractControls();
  }

  function refreshTimeLocale(locale) {
    timeLocale = locale === "en-GB" ? "en-GB" : "ru-RU";
    applyDockLocale(timeLocale);
    timeFormatter = createTimeFormatter(timeLocale);
  }

  let timeLocale = "ru-RU";
  const timerPanel = mountTimer(document.querySelector(".stream-timer"), t);
  applyDockLocale(timeLocale);
  let timeFormatter = createTimeFormatter(timeLocale);

  const commandOutcomeLive = createCommandOutcomeLive({
    listRoot: list,
    translate: t,
    findMessage: function (platform, id) {
      const found = messages.find(function (message) {
        return isSameMessage(message, platform, id);
      });
      return found || null;
    },
    setMessageOutcome: function (platform, id, outcome) {
      messages = messages.map(function (message) {
        if (!isSameMessage(message, platform, id)) {
          return message;
        }
        if (!outcome) {
          const next = Object.assign({}, message);
          delete next.command_outcome;
          return next;
        }
        return Object.assign({}, message, { command_outcome: outcome });
      });
    },
  });

  function showToolbarError(message) {
    if (!toolbarError) {
      return;
    }
    toolbarError.textContent = message || "";
    toolbarError.hidden = !message;
  }

  function setNodeText(node, value) {
    if (node && node.textContent !== value) {
      node.textContent = value;
    }
  }

  function renderVisibilityStatus() {
    if (!visibilityStatus) {
      return;
    }
    if (!visibilitySnapshot) {
      setNodeText(visibilityStatus, t("dock.visibilityUnavailable"));
      if (visibilityCountdown) {
        setNodeText(visibilityCountdown, "");
      }
      return;
    }
    if (visibilitySnapshot.state === "pinned") {
      setNodeText(visibilityStatus, t(visibilitySnapshot.policy === "always"
        ? "dock.visibilityAlways"
        : "dock.visibilityPinned"));
      if (visibilityCountdown) {
        setNodeText(visibilityCountdown, "");
        visibilityCountdown.removeAttribute("aria-label");
      }
      return;
    }
    if (visibilitySnapshot.state === "timed") {
      const seconds = visibilitySecondsRemaining(visibilitySnapshot, Date.now());
      setNodeText(visibilityStatus, t("dock.visibilityTimed"));
      if (visibilityCountdown) {
        setNodeText(visibilityCountdown, " · " + t("dock.secondsRemaining", { seconds: seconds }));
        visibilityCountdown.setAttribute("aria-label", t("dock.secondsRemaining", { seconds: seconds }));
      }
      return;
    }
    setNodeText(visibilityStatus, t("dock.visibilityHidden"));
    if (visibilityCountdown) {
      setNodeText(visibilityCountdown, "");
      visibilityCountdown.removeAttribute("aria-label");
    }
  }

  function renderVisibilityControls() {
    const controls = visibilityControlState(visibilitySnapshot, visibilityDisplaySeconds);
    const available = visibilitySnapshot !== null;
    const alwaysMode = controls.mode === "always";
    const contractActive = Boolean(contractSnapshot && contractSnapshot.contract);

    if (contractActions) {
      contractActions.hidden = !contractActive;
    }

    if (alwaysActions) {
      alwaysActions.hidden = !alwaysMode;
    }
    if (timedActions) {
      timedActions.hidden = alwaysMode;
    }
    if (alwaysVisibleSwitch) {
      alwaysVisibleSwitch.checked = controls.alwaysChecked;
      alwaysVisibleSwitch.disabled = !available ||
        visibilityActionsInFlight.has("hide") || visibilityActionsInFlight.has("resume");
      alwaysVisibleSwitch.setAttribute("aria-busy", alwaysVisibleSwitch.disabled && available ? "true" : "false");
    }
    const showText = t("dock.showFor", { seconds: controls.displaySeconds });
    setNodeText(showLabel, showText);
    if (showButton) {
      showButton.setAttribute("aria-label", showText);
      showButton.disabled = !available || controls.showDisabled || visibilityActionsInFlight.has("show");
      showButton.setAttribute("aria-busy", visibilityActionsInFlight.has("show") ? "true" : "false");
    }
    if (pinButton) {
      const pinBusy = visibilityActionsInFlight.has("pin") || visibilityActionsInFlight.has("resume");
      const pinText = t(controls.pinAction === "resume" ? "dock.resume" : "dock.pin");
      pinButton.setAttribute("aria-label", pinText);
      setNodeText(pinLabel, pinText);
      pinButton.disabled = !available || pinBusy;
      pinButton.setAttribute("aria-pressed", controls.pinPressed ? "true" : "false");
      pinButton.setAttribute("aria-busy", pinBusy ? "true" : "false");
    }
    if (hideButton) {
      hideButton.disabled = !available || controls.hideDisabled || visibilityActionsInFlight.has("hide");
      hideButton.setAttribute("aria-busy", visibilityActionsInFlight.has("hide") ? "true" : "false");
    }
  }

  function setContractButtonState(button, pressed, labelKey, busy) {
    if (!button) {
      return;
    }
    const label = t(labelKey);
    button.setAttribute("aria-label", label);
    if (pressed === null) {
      button.removeAttribute("aria-pressed");
    } else {
      button.setAttribute("aria-pressed", pressed ? "true" : "false");
    }
    button.setAttribute("aria-busy", busy ? "true" : "false");
    button.disabled = contractControlState(contractSnapshot, contractActionInFlight !== "").disabled;
  }

  function renderContractControls() {
    const state = contractControlState(contractSnapshot, contractActionInFlight !== "");
    setContractButtonState(contractButton, state.contractPressed, "dock.contractObjective", contractActionInFlight === "contract");
    setContractButtonState(contractLeaderboardButton, state.leaderboardPressed, "dock.contractLeaderboard", contractActionInFlight === "leaderboard");
    setContractButtonState(contractRepeatButton, null, "dock.contractRepeat", contractActionInFlight === "repeat");
  }

  function setContractSnapshot(value) {
    const next = normalizeViewerContractState(value);
    if (!next) {
      return;
    }
    contractSnapshot = next;
    renderVisibilityStatus();
    renderVisibilityControls();
    renderContractControls();
  }

  function setVisibilitySnapshot(value) {
    const next = normalizeVisibilitySnapshot(value);
    if (!next) {
      return;
    }
    visibilitySnapshot = next;
    renderVisibilityStatus();
    renderVisibilityControls();
  }

  function setVisibilityBusy(action, busy) {
    if (busy) {
      visibilityActionsInFlight.add(action);
    } else {
      visibilityActionsInFlight.delete(action);
    }
    renderVisibilityControls();
  }

  async function loadVisibility() {
    try {
      const response = await fetch("/api/leaderboard/visibility", { headers: { Accept: "application/json" } });
      if (!response.ok) {
        throw new Error("visibility unavailable");
      }
      setVisibilitySnapshot(await response.json());
      showToolbarError("");
    } catch {
      renderVisibilityStatus();
    }
  }

  async function loadContractState() {
    try {
      const response = await fetch("/api/viewer-contracts/current", { headers: { Accept: "application/json" } });
      if (!response.ok) {
        throw new Error("contract state unavailable");
      }
      const payload = await response.json();
      setContractSnapshot({ type: "viewer_contract_state", ...payload });
    } catch {
      /* The WebSocket snapshot remains authoritative and may recover this state. */
    }
  }

  async function runContractDisplay(content, action) {
    if (!contractSnapshot || !contractSnapshot.contract || contractActionInFlight !== "") {
      return;
    }
    contractActionInFlight = action;
    renderContractControls();
    showToolbarError("");
    try {
      const response = await fetch("/api/viewer-contracts/display", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ id: contractSnapshot.contract.id, content: content, visible: contractSnapshot.visible }),
      });
      if (!response.ok) {
        if (response.status === 409) {
          await loadContractState();
        }
        throw new Error("contract display failed");
      }
      setContractSnapshot(await response.json());
    } catch {
      showToolbarError(t("dock.contractActionFailed"));
    } finally {
      contractActionInFlight = "";
      renderContractControls();
    }
  }

  async function repeatContractAnnouncement() {
    if (!contractSnapshot || !contractSnapshot.contract || contractActionInFlight !== "") {
      return;
    }
    contractActionInFlight = "repeat";
    renderContractControls();
    showToolbarError("");
    try {
      const response = await fetch("/api/viewer-contracts/announce", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ id: contractSnapshot.contract.id }),
      });
      if (!response.ok) {
        if (response.status === 409) {
          await loadContractState();
        }
        throw new Error("contract announce failed");
      }
      const payload = await response.json();
      setContractSnapshot({ type: "viewer_contract_state", ...payload });
    } catch {
      showToolbarError(t("dock.contractActionFailed"));
    } finally {
      contractActionInFlight = "";
      renderContractControls();
    }
  }

  async function runVisibilityAction(action) {
    if (visibilityActionsInFlight.has(action)) {
      return;
    }
    setVisibilityBusy(action, true);
    showToolbarError("");
    try {
      const response = await fetch("/api/leaderboard/" + action, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) {
        throw new Error("action failed");
      }
      setVisibilitySnapshot(await response.json());
    } catch {
      showToolbarError(t("dock.actionFailed"));
    } finally {
      setVisibilityBusy(action, false);
    }
  }

  function renderDisplaySettings(config) {
    const duration = config && config.leaderboard_visibility && config.leaderboard_visibility.display_seconds;
    visibilityDisplaySeconds = Number.isInteger(duration) ? duration : 15;
    renderVisibilityControls();
  }

  function imagePreviewHostAllowed(hostname) {
    const host = hostname.trim().toLowerCase();
    return Array.isArray(previewSettings.allowed_hosts) && previewSettings.allowed_hosts.some(function (allowed) {
      const normalized = typeof allowed === "string" ? allowed.trim().toLowerCase() : "";
      return normalized !== "" && (host === normalized || host.endsWith("." + normalized));
    });
  }

  function safePreviewURL(value) {
    if (!previewSettings.enabled || typeof value !== "string") {
      return "";
    }
    try {
      const url = new URL(value, window.location.href);
      const validPath = /\.(png|jpe?g|gif|webp|avif)$/i.test(url.pathname);
      if (url.protocol !== "https:" || url.username !== "" || url.password !== "" ||
          (url.port !== "" && url.port !== "443") || !validPath ||
          !imagePreviewHostAllowed(url.hostname)) {
        return "";
      }
      return url.href;
    } catch {
      return "";
    }
  }

  const chatRender = createChatRender({
    classes: {
      emote: "message-list__emote",
      imagePreview: "message-list__image-preview",
      avatar: "message-list__avatar",
    },
    avatarFallback: "compact",
    imagePreviewEnabled: function () {
      return previewSettings.enabled;
    },
    resolvePreviewURL: safePreviewURL,
    applyImagePreviewStyles: function (img) {
      img.style.setProperty("--preview-max-width", String(previewSettings.max_width_px || 320) + "px");
      img.style.setProperty("--preview-max-height", String(previewSettings.max_height_px || 180) + "px");
    },
  });

  const {
    appendMessageContent,
    buildAvatarImage: buildAvatar,
    messageDisplayName: displayName,
    userAccent,
  } = chatRender;

  function messageKey(message) {
    const id = typeof message.id === "string" ? message.id.trim() : "";
    if (id !== "") {
      return [message.platform || "", id].join("\0");
    }
    return [
      message.platform || "",
      displayName(message),
      message.message || "",
      message.timestamp || "",
    ].join("\0");
  }

  function formatTime(value) {
    if (typeof value !== "string" || value === "") {
      return "";
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    return timeFormatter.format(date);
  }

  function buildMessageItem(message) {
    const item = document.createElement("li");
    item.className = "message-list__item";
    item.style.setProperty("--message-accent", userAccent(message));

    const content = document.createElement("div");
    content.className = "message-list__content";
    const meta = document.createElement("div");
    meta.className = "message-list__meta";

    const user = document.createElement("span");
    user.className = "message-list__user";
    appendText(user, displayName(message));
    user.title = displayName(message);

    const platform = document.createElement("span");
    platform.className = "message-list__platform";
    appendText(platform, typeof message.platform === "string" ? message.platform : "");

    const time = document.createElement("time");
    time.className = "message-list__time";
    time.dateTime = typeof message.timestamp === "string" ? message.timestamp : "";
    appendText(time, formatTime(message.timestamp));

    const text = document.createElement("p");
    text.className = "message-list__text";
    appendMessageContent(text, message);
    const hint=reactionHints[messageKey(message)];
    if(hint){
      const walker=document.createTreeWalker(text,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
      const nodes=[];
      let offset=0;
      while(walker.nextNode()){
        const node=walker.currentNode;
        if(node.nodeType===Node.TEXT_NODE){nodes.push([node,offset]);offset+=node.length;}
        else if(node.tagName==="IMG")offset+=node.alt.length;
      }
      for(const [node,start] of nodes){
        for(const [a,b] of [...hint.ranges].sort((x,y)=>y[0]-x[0])){
          const left=Math.max(0,a-start),right=Math.min(node.length,b-start);
          if(left>=right)continue;
          const part=node.splitText(left);
          part.splitText(right-left);
          const mark=document.createElement("u");
          mark.title=hint.label;mark.tabIndex=0;mark.setAttribute("aria-label",part.data+" · "+hint.label);
          part.replaceWith(mark);mark.append(part);
        }
      }
    }

    meta.appendChild(user);
    meta.appendChild(platform);
    meta.appendChild(time);
    const key = messageKey(message);
    const aiStatus = aiStates.get(key) || message.ai_status;
    const reported = aiStatus?.cancellation_reason || aiStatus?.state || message.ai_state || "queued";
    const aiState = reported === "review_pending" ? decisions.get(key) || reported : reported;
    const actions = document.createElement("div");
    actions.className = "message-list__actions";

    const grantFeedback = createGrantFeedbackElement();

    mountMessageGrantActions(actions, grantFeedback, message, {
      t: t,
      resolveURL: function (path) { return path; },
      displayName: displayName,
      flipClass: "reward-picker--flip",
      iconOnly: true,
    });

    if (typeof message.id === "string" && message.id !== "") {
      actions.appendChild(createMessageDeleteControl(message, {
        t: t,
        displayName: displayName,
        iconOnly: true,
        labelKey: "dock.delete",
        ariaKey: "dock.deleteAria",
        onDelete: deleteMessage,
      }));
    }

    if (actions.childElementCount > 0) {
      meta.appendChild(actions);
    }
    content.appendChild(meta);
    content.appendChild(text);
    if (message.is_ai_message || aiStates.has(key)) {
      item.dataset.aiSeverity = aiSeverity(aiState);
      const status = document.createElement("p");
      status.className = "message-list__ai-status";
      status.setAttribute("role", "status");
      status.textContent = "AI: " + t("ai.state." + aiState);
      if (isSpeechCooldown(aiState)) {
        status.textContent = t("ai.skip." + aiState);
        const timer = document.createElement("span");
        timer.dataset.cooldownUntil = String(aiStatus?.cooldown_until_ms || 0);
        timer.textContent = remainingLabel(Number(timer.dataset.cooldownUntil), Date.now(), t);
        status.appendChild(timer);
        if (aiStatus?.kind !== "host_reaction") {
          const force = document.createElement("button");
          force.type = "button";
          force.textContent = t("ai.force");
          force.onclick = async () => {
            force.disabled = true;
            try { status.textContent = await forceSpeech(message.platform, message.id, t); }
            catch (err) { grantFeedback.hidden=false; grantFeedback.textContent=String(err); force.disabled=false; }
          };
          status.appendChild(force);
        }
      }
      content.appendChild(status);
    }
    if ((message.is_ai_message || aiStates.has(key)) && ["review_pending", "failed"].includes(aiState)) {
      const panelKey = key + "\0" + aiState;
      if (!reviewPanels.has(panelKey)) reviewPanels.set(panelKey, createAIReview(message.platform, message.id, t, aiState, updated => {
        finishReview(key, updated.state);
        void refreshQueueCount();
      }));
      content.appendChild(reviewPanels.get(panelKey));
    }
    if (message.hidden) meta.append(t("chat.hiddenMark"));
    if(message.user_id){
      const button=document.createElement("button");
      button.type="button";
      let hidden=message.accountHidden ?? Boolean(message.hidden);
      button.className = "message-list__icon-button has-tooltip";
      const tooltip = document.createElement("span");
      tooltip.className = "ui-tooltip";
      const update = () => {
        tooltip.textContent = t(hidden ? "chat.restore" : "chat.hide");
        button.setAttribute("aria-label", tooltip.textContent);
        button.replaceChildren(createStrokeIcon(hidden ? visibilityIconPaths : [...visibilityIconPaths, "M3 3l18 18"]), tooltip);
      };
      update();
      button.onclick = async () => {
        button.disabled = true;
        try {
          await setChatHidden(message, !hidden);
          hidden = !hidden;
          message.accountHidden = hidden;
          update();
          grantFeedback.textContent = t(hidden ? "chat.hidden" : "chat.restored");
        } catch (err) {
          grantFeedback.textContent = String(err);
        } finally {
          grantFeedback.hidden = false;
          button.disabled = false;
        }
      };
      actions.appendChild(button);if(!actions.parentNode)meta.appendChild(actions);
    }
    content.appendChild(grantFeedback);
    item.dataset.messageKey = key;
    item.appendChild(buildAvatar(message));
    item.appendChild(content);
    commandOutcomeLive.decorateListItem(item, message);
    return item;
  }

  function isNearBottom() {
    return panel.scrollHeight - panel.scrollTop - panel.clientHeight <= SCROLL_THRESHOLD_PX;
  }

  function renderMessages(forceBottom) {
    const stickToBottom = forceBottom || isNearBottom();
    const previousTop = panel.scrollTop;
    const anchor = !stickToBottom && Array.from(list.children).find(row =>
      row.getBoundingClientRect().bottom > panel.getBoundingClientRect().top);
    const offset = anchor && anchor.getBoundingClientRect().top;
    list.textContent = "";
    messages.filter(m=>includesHidden() || !m.hidden).forEach(function (message) { list.appendChild(buildMessageItem(message)); });
    for (const [key, node] of reviewPanels) {
      if (!node.isConnected) reviewPanels.delete(key);
    }
    emptyState.hidden = list.childElementCount > 0;

    window.requestAnimationFrame(function () {
      if (stickToBottom) {
        panel.scrollTop = panel.scrollHeight;
      } else {
        const row = anchor && Array.from(list.children).find(node => node.dataset.messageKey === anchor.dataset.messageKey);
        panel.scrollTop = row ? panel.scrollTop + row.getBoundingClientRect().top - offset : previousTop;
      }
    });
  }

  function timestampValue(message) {
    const value = Date.parse(message.timestamp || "");
    return Number.isNaN(value) ? 0 : value;
  }

  function mergeMessages(incoming) {
    if (!Array.isArray(incoming)) {
      return;
    }
    const byKey = new Map();
    messages.concat(incoming).forEach(function (message) {
      if (message && typeof message === "object") {
        byKey.set(messageKey(message), commandOutcomeLive.normalizeMessage(message));
      }
    });
    messages = Array.from(byKey.values())
      .sort(function (left, right) { return timestampValue(left) - timestampValue(right); })
      .slice(-MESSAGE_LIMIT);
    renderMessages(false);
  }

  function isSameMessage(message, platform, id) {
    return Boolean(
      message &&
        typeof message.id === "string" &&
        message.id === id &&
        typeof message.platform === "string" &&
        message.platform === platform
    );
  }

  function removeMessage(platform, id) {
    const next = messages.filter(function (message) {
      return !isSameMessage(message, platform, id);
    });
    if (next.length === messages.length) {
      return;
    }
    messages = next;
    renderMessages(false);
  }

  async function deleteMessage(message, button) {
    button.disabled = true;
    button.title = "";
    try {
      const response = await fetch("/api/messages/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: message.platform, id: message.id }),
      });
      if (!response.ok && response.status !== 404) {
        throw new Error("delete failed");
      }
      removeMessage(message.platform, message.id);
    } catch {
      button.disabled = false;
      button.title = t("dock.deleteFailed");
    }
  }

  function wireToMessage(wire) {
    const user = typeof wire.user === "string" ? wire.user : "";
    const msg = {
      is_ai_message: wire.is_ai_message === true,
      id: typeof wire.id === "string" ? wire.id : "",
      platform: typeof wire.platform === "string" ? wire.platform : "",
      user_id: typeof wire.user_id === "string" ? wire.user_id : "",
      username: user,
      display_name: typeof wire.display_name === "string" && wire.display_name !== ""
        ? wire.display_name
        : user,
      message: typeof wire.message === "string" ? wire.message : "",
      fragments: Array.isArray(wire.fragments) ? wire.fragments : [],
      avatar_url: typeof wire.avatar_url === "string" ? wire.avatar_url : "",
      timestamp: typeof wire.timestamp === "string" && wire.timestamp !== ""
        ? wire.timestamp
        : new Date().toISOString(),
    };
    if (wire.command_outcome && typeof wire.command_outcome === "object") {
      msg.command_outcome = wire.command_outcome;
    }
    return commandOutcomeLive.normalizeMessage(msg);
  }

  async function loadRecentMessages() {
    try {
      const response = await fetch("/api/messages/recent?limit=" + String(MESSAGE_LIMIT) + (includesHidden() ? "&include_hidden=1" : ""));
      if (!response.ok) {
        return;
      }
      const payload = await response.json();
      mergeMessages(payload && Array.isArray(payload.messages) ? payload.messages : []);
    } catch {
      /* WebSocket messages can still keep the dock useful. */
    }
  }

  async function loadDisplaySettings() {
    try {
      const response = await fetch("/api/config");
      if (!response.ok) {
        return;
      }
      const payload = await response.json();
      renderDisplaySettings(payload);
      const settings = payload && payload.overlay && payload.overlay.image_previews;
      if (settings && typeof settings === "object") {
        previewSettings = settings;
      }
      const locale = payload && payload.admin && payload.admin.time_locale;
      refreshTimeLocale(locale);
      renderMessages(false);
    } catch {
      /* Direct image previews stay disabled; text and emotes still render. */
    }
  }

  function wsURL() {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return protocol + "//" + window.location.host + "/ws";
  }

  function scheduleReconnect() {
    if (!shouldRun || reconnectTimer !== null) {
      return;
    }
    reconnectTimer = window.setTimeout(function () {
      reconnectTimer = null;
      connectWebSocket();
    }, reconnectDelayMs);
    reconnectDelayMs = Math.min(reconnectDelayMs * 2, MAX_RECONNECT_MS);
  }

  function connectWebSocket() {
    if (!shouldRun || socket !== null) {
      return;
    }
    let nextSocket;
    try {
      nextSocket = new WebSocket(wsURL());
    } catch {
      scheduleReconnect();
      return;
    }
    socket = nextSocket;

    nextSocket.addEventListener("open", function () {
      timerPanel.connect(true);
      reconnectDelayMs = INITIAL_RECONNECT_MS;
      aiStates.clear();
      reviewPanels.clear();
      loadRecentMessages();
      loadVisibility();
      loadContractState();
    });
    nextSocket.addEventListener("message", function (event) {
      try {
        const wire = JSON.parse(event.data);
        if (wire?.type === "stream_timer_changed") void timerPanel.refresh();
        if(wire?.type==="hidden_chat_updated"){if(includesHidden())void loadRecentMessages();}
        else if (wire && wire.type === "message_deleted") {
          removeMessage(wire.platform, wire.id);
        } else if (wire && wire.type === "message") {
          mergeMessages([wireToMessage(wire)]);
        } else if (wire && wire.type === "ai_message_status" && typeof wire.state === "string") {
          const key = messageKey({platform: wire.message_platform, id: wire.message_id});
          if (wire.state === "review_pending" || aiStates.get(key)?.state === "review_pending") {
            void refreshQueueCount();
          }
          if (wire.state !== "review_pending") decisions.delete(key);
          aiStates.set(key, wire);
          if (aiStates.size > 100) aiStates.delete(aiStates.keys().next().value);
          renderMessages(false);
        } else if (wire && wire.type === "command_outcome") {
          commandOutcomeLive.handleWire(wire);
        } else if (wire && wire.type === "leaderboard_visibility") {
          setVisibilitySnapshot(wire);
        } else if (wire && wire.type === "viewer_contract_state") {
          setContractSnapshot(wire);
        } else if (wire && wire.type === "overlay_settings") {
          loadDisplaySettings();
        }
      } catch {
        /* Ignore malformed frames and keep listening. */
      }
    });
    nextSocket.addEventListener("close", function () {
      if (socket === nextSocket) {
        timerPanel.connect(false);
        socket = null;
      }
      scheduleReconnect();
    });
    nextSocket.addEventListener("error", function () { nextSocket.close(); });
  }

  window.addEventListener("beforeunload", function () {
    timerPanel.destroy();
    shouldRun = false;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    if (socket !== null) {
      socket.close();
    }
  });

  alwaysVisibleSwitch?.addEventListener("change", function () {
    const controls = visibilityControlState(visibilitySnapshot, visibilityDisplaySeconds);
    alwaysVisibleSwitch.checked = controls.alwaysChecked;
    runVisibilityAction(controls.alwaysAction);
  });
  showButton?.addEventListener("click", function () {
    runVisibilityAction("show");
  });
  pinButton?.addEventListener("click", function () {
    const controls = visibilityControlState(visibilitySnapshot, visibilityDisplaySeconds);
    runVisibilityAction(controls.pinAction);
  });
  hideButton?.addEventListener("click", function () {
    runVisibilityAction("hide");
  });
  contractButton?.addEventListener("click", function () {
    runContractDisplay(CONTRACT_CONTENT, "contract");
  });
  contractLeaderboardButton?.addEventListener("click", function () {
    runContractDisplay(LEADERBOARD_CONTENT, "leaderboard");
  });
  contractRepeatButton?.addEventListener("click", repeatContractAnnouncement);
  window.setInterval(renderVisibilityStatus, 1000);
  window.setInterval(function () {
    commandOutcomeLive.tickCooldownLabels();
    document.querySelectorAll("[data-cooldown-until]").forEach(timer => {
      timer.textContent = remainingLabel(Number(timer.dataset.cooldownUntil), Date.now(), t);
    });
  }, 1000);

  renderMessages(true);
  Promise.all([
    loadDisplaySettings(),
    prefetchAwards(function (path) { return path; }),
    loadRecentMessages(),
    loadVisibility(),
    loadContractState(),
  ]).finally(function () {
    renderMessages(false);
    connectWebSocket();
  });
