"use strict";

import { t, setLocale } from "/shared/i18n.js";

import {
  applyThemeClasses,
  fontStack,
  panelBackground,
  normalizePanelImageFit,
  normalizePanelImageScope,
  normalizePreviewBackground,
  normalizeAlertImageSizePct,
  overlayAssetURL,
  alertViewFromConfig,
} from "/overlay/overlay-settings.js?v=10";
import { createChatRender } from "/shared/chat-render.js?v=12";
import { createLevelBadge } from "/shared/viewer-visual-status.js";
import { createAlertEmblem } from "/shared/alert-emblem.js?v=2";
import { silenceScheduled } from "../shared/scheduled-audio.js";
import { ensureAudioContext, playAlertAudio, playCustomAlertSound, stopCustomAlertSound } from "./alert-sound.js?v=3";
import { startSplashLifecycle } from "./alert-lifecycle.js?v=2";
import { createAlertSplash } from "./alert-render.js?v=11";
import { createAlertScheduler } from "./alert-scheduler.js?v=5";
import { progressionAlertFromFrame } from "./alert-frame.js?v=2";
import {
  activeAlertLayoutFromRoot,
  alertFontSizeForWidth,
  alertScaleForFontSize,
} from "./alert-fit.js?v=1";

const INITIAL_RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 30000;
const DEFAULT_DURATION_MS = 5000;
const OVERLAY_FONT_SIZE_MIN = 12;
const OVERLAY_FONT_SIZE_MAX = 48;
const PREVIEW_BACKGROUND_CLASSES = [
  "overlay-preview--white",
  "overlay-preview--checker",
  "overlay-preview--scene",
  "overlay-preview--dark",
  "overlay-preview--busy",
];

const params = new URLSearchParams(window.location.search);
const samplePreviewEnabled = params.get("preview") === "sample";
const previewEnabled = params.has("preview");

const root = document.getElementById("alert-root");
let overlayView = alertViewFromConfig({ overlay: null }, params);
let overlayAssetsRevision = Date.now();
let socket = null;
let reconnectTimer = null;
let reconnectDelayMs = INITIAL_RECONNECT_MS;
let shouldRun = true;
let audioCtx = null;
let presentationGeneration = 0;
let hideTimer = null;
let visibleUntil = 0;
let layoutFrame = null;
let resizeObserver = null;
const responsiveSizingAvailable = typeof ResizeObserver === "function";
const scheduler = createAlertScheduler();
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const SAMPLE_ALERT = {
  source: "progression",
  layout: "banner",
  viewer_id: "sample-viewer",
  name: "Spotter",
  avatar_url: "",
  level: { id: "veteran", title: "Veteran" },
  achievements: [{ id: "spotter", name: "Spotter" }],
  points: 0,
  text: "Spotter",
  sound: "chime",
  duration_ms: 5000,
};
const { userAccent } = createChatRender();

function wsURL() {
  return (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws";
}

function resolvedBaseFontSize() {
  const fontSize = overlayView.font_size_px;
  return fontSize >= OVERLAY_FONT_SIZE_MIN && fontSize <= OVERLAY_FONT_SIZE_MAX ? fontSize : 18;
}

function setAlertFontSize(fontSizePx) {
  document.documentElement.style.setProperty("--overlay-font-size", String(fontSizePx) + "px");
  document.documentElement.style.setProperty("--alert-scale", String(alertScaleForFontSize(fontSizePx)));
}

function layoutAlerts() {
  const width = root ? root.clientWidth || window.innerWidth : window.innerWidth;
  const height = root ? root.clientHeight || window.innerHeight : window.innerHeight;
  const layout = activeAlertLayoutFromRoot(root);
  const fontSize = alertFontSizeForWidth({
    sizingMode: overlayView.sizing_mode || "auto",
    baseFontSizePx: resolvedBaseFontSize(),
    width: width,
    height: height,
    layout: layout,
  });
  setAlertFontSize(fontSize);
  const ai = root?.querySelector(".alert-splash--ai");
  if (ai) {
    ai.style.setProperty("--ai-fit", "1");
    for (let scale = 0.95; scale >= 0.2; scale -= 0.05) {
      const bounds = ai.getBoundingClientRect();
      const blocks = [...ai.querySelectorAll(".alert-content, .alert-ai-question")];
      if (blocks.every(block => block.scrollHeight <= block.clientHeight + 1 && block.getBoundingClientRect().bottom <= bounds.bottom - 6)) break;
      ai.style.setProperty("--ai-fit", String(scale));
    }
  }
  if (root) {
    root.dataset.sizingMode = overlayView.sizing_mode || "auto";
    root.dataset.layout = layout;
  }
}

function scheduleLayoutAlerts() {
  if (layoutFrame !== null) {
    return;
  }
  layoutFrame = window.requestAnimationFrame(function () {
    layoutFrame = null;
    layoutAlerts();
  });
}

function applyAppearance() {
  const style = overlayView.style || {};
  document.documentElement.style.setProperty(
    "--overlay-line-height",
    String(style.line_height || 1.35)
  );
  document.documentElement.style.setProperty("--overlay-font-family", fontStack(style.font_family));
  document.documentElement.style.setProperty(
    "--overlay-text-edge-strength",
    String(style.text_edge_strength || 0)
  );
  document.documentElement.style.setProperty(
    "--overlay-panel-bg",
    panelBackground(overlayView.theme, style)
  );
  document.documentElement.style.setProperty(
    "--overlay-panel-opacity",
    String(typeof style.panel_opacity === "number" ? style.panel_opacity : 0.58)
  );
  document.documentElement.style.setProperty(
    "--overlay-panel-image",
    style.panel_image
      ? 'url("' + overlayAssetURL(style.panel_image, overlayAssetsRevision) + '")'
      : "none"
  );
  document.documentElement.style.setProperty(
    "--overlay-border-width",
    String(style.border_width || 0) + "px"
  );
  document.documentElement.style.setProperty("--overlay-border-color", style.border_color || "#ffffff");
  document.documentElement.style.setProperty(
    "--overlay-border-radius",
    String(style.border_radius || 0) + "px"
  );
  document.body.style.fontFamily = fontStack(style.font_family);
  applyThemeClasses(document.body, overlayView.theme);
  document.body.classList.remove(
    "overlay-text-edge--none",
    "overlay-text-edge--shadow",
    "overlay-text-edge--outline"
  );
  const edge =
    style.text_edge === "none" || style.text_edge === "outline" ? style.text_edge : "shadow";
  document.body.classList.add("overlay-text-edge--" + edge);
  document.body.classList.toggle(
    "overlay-has-panel",
    (typeof style.panel_opacity === "number" && style.panel_opacity > 0) ||
      Boolean(style.panel_image) ||
      (typeof style.border_width === "number" && style.border_width > 0)
  );
  const panelImageFit = normalizePanelImageFit(style.panel_image_fit);
  const panelImageScope = normalizePanelImageScope(style.panel_image_scope, overlayView.theme);
  document.body.classList.remove(
    "overlay-panel-image-fit--cover",
    "overlay-panel-image-fit--contain",
    "overlay-panel-image-fit--fill",
    "overlay-panel-image-fit--tile"
  );
  document.body.classList.add("overlay-panel-image-fit--" + panelImageFit);
  document.body.classList.remove(
    "overlay-panel-image-scope--message",
    "overlay-panel-image-scope--column"
  );
  document.body.classList.add("overlay-panel-image-scope--" + panelImageScope);
  PREVIEW_BACKGROUND_CLASSES.forEach(function (cls) {
    document.documentElement.classList.remove(cls);
    document.body.classList.remove(cls);
  });
  if (previewEnabled) {
    const previewClass =
      "overlay-preview--" + normalizePreviewBackground(params.get("preview_background"));
    document.documentElement.classList.add(previewClass);
    document.body.classList.add(previewClass);
  }
  layoutAlerts();
}

function applyServerOverlayConfig(serverOverlay) {
  if (!serverOverlay || typeof serverOverlay !== "object") {
    return;
  }
  overlayAssetsRevision = Date.now();
  overlayView = alertViewFromConfig({ overlay: serverOverlay }, params);
}

function clearSplash() {
  presentationGeneration++;
  if (hideTimer !== null) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }
  stopCustomAlertSound();
  if (root) {
    root.textContent = "";
  }
}

function accentIdentity(name) {
  const display = typeof name === "string" ? name : "";
  return { user: display, username: display, display_name: display };
}

function playerEvent(event,job_id){
 if(socket?.readyState===1)socket.send(JSON.stringify({type:"ai_player",event,job_id}));
}
function playSound(alert) {
  const report = (event) => {
    if (current !== presentationGeneration) return;
    if (alert.job_id && !alert.scene) playerEvent(event, alert.job_id);
    if (alert.streaming && (event === "ended" || event === "failed")) {
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(finishSplash, alert.hold_ms || 0);
    }
  };
  const current = presentationGeneration;
  const play = function (ctx) {
    return playAlertAudio(ctx, alert, function (filename) {
      return overlayAssetURL(filename, overlayAssetsRevision);
    },report);
  };
  ensureAudioContext(audioCtx)
    .then(function (ctx) {
      audioCtx = ctx;
      if (!alert.voice && current === presentationGeneration) return play(ctx);
    })
    .catch(function () {
      report("failed");
    });
}

function playLevelVoice(alert) {
  if (!alert.voice) return;
  return playAlertAudio(audioCtx, { sound_file: alert.voice.sound_file, sound_volume: alert.sound_volume }, name => overlayAssetURL(name, overlayAssetsRevision));
}

function finishSplash() {
  clearSplash();
  const next = scheduler.completeVisible();
  if (next) showSplash(next);
}

function showSplash(alert, previewAudio) {
  if (!root) {
    return;
  }

  clearSplash();
  const splash = createAlertSplash(document, alert, {
    t,
    reducedMotion,
    presetImageScale: normalizeAlertImageSizePct(overlayView.image_size_pct) / 100,
    overlayAssetURL: function (filename) {
      return overlayAssetURL(filename, overlayAssetsRevision);
    },
    userAccent: function (name) {
      return userAccent(accentIdentity(name));
    },
    createEmblem: createAlertEmblem,
    createLevelBadge,
  });

  root.append(splash);
  if (!reducedMotion) {
    window.requestAnimationFrame(function () {
      splash.classList.add("alert-splash--visible");
      scheduleLayoutAlerts();
    });
  } else {
    splash.classList.add("alert-splash--visible");
    scheduleLayoutAlerts();
  }

  const durationMs =
    typeof alert.duration_ms === "number" && alert.duration_ms > 0
      ? alert.duration_ms
      : DEFAULT_DURATION_MS;

  visibleUntil = Date.now() + durationMs;
  hideTimer = startSplashLifecycle({
    playSound: function () {
      if (alert.voice) return playLevelVoice(alert);
      return previewAudio ? playCustomAlertSound(previewAudio, alert.sound_volume) : playSound(alert);
    },
    durationMs: Math.max(durationMs, alert.voice?.duration_ms || 0) + (alert.streaming ? 5000 : 0),
    keepVisible: samplePreviewEnabled && params.get("scenario") !== "character_reply",
    setTimeout: window.setTimeout.bind(window),
    onComplete: finishSplash,
  });
}

function enqueueAlert(alert) {
  const next = scheduler.enqueue(alert);
  if (next) {
    showSplash(next);
  }
}

function handleSocketMessage(event) {
  let frame;
  try {
    frame = JSON.parse(event.data);
  } catch {
    return;
  }
  if (!frame || typeof frame !== "object") {
    return;
  }
  if(frame.type==="ai_dialogue"){const next=scheduler.dialogue(frame.active);if(next)showSplash(next);return;}
  if (frame.type === "scene_hold" || frame.type === "scene_end") {
    silenceScheduled(audioCtx);
    scheduler.reset();
    clearSplash();
    return;
  }
  if (frame.type === "ai_message_cancel") {
    const result = scheduler.cancelAI(frame);
    if (result.stopVoice) stopCustomAlertSound();
    if (result.canceledVisible) clearSplash();
    if (result.next) showSplash(result.next);
    return;
  }
  if (frame.type === "overlay_settings") {
    if (frame.overlay) {
      applyServerOverlayConfig(frame.overlay);
      applyAppearance();
    }
    return;
  }
  if (frame.type === "level_voice") {
    const visible = scheduler.attachLevelVoice(frame);
    if (visible) {
      // Keep the matching banner up until an on-time line can finish.
      if (frame.duration_ms > 0) {
        window.clearTimeout(hideTimer);
        const remaining = Math.max(0, visibleUntil - Date.now());
        hideTimer = window.setTimeout(finishSplash, Math.max(remaining, frame.duration_ms));
      }
      playLevelVoice(visible)?.catch(() => {});
    }
    return;
  }
  if (frame.type === "viewer_progression") {
    const progression = progressionAlertFromFrame(frame);
    if (progression) {
      enqueueAlert(progression);
    }
    return;
  }
  if (frame.type === "alert") {
    enqueueAlert(frame);
  }
}

function connect() {
  if (!shouldRun || samplePreviewEnabled) {
    return;
  }
  socket = new WebSocket(wsURL());
  socket.addEventListener("open", function () {
    playerEvent("register");
    reconnectDelayMs = INITIAL_RECONNECT_MS;
  });
  socket.addEventListener("message", handleSocketMessage);
  socket.addEventListener("close", scheduleReconnect);
  socket.addEventListener("error", function () {
    socket.close();
  });
}

function scheduleReconnect() {
  if (!shouldRun || samplePreviewEnabled) {
    return;
  }
  if (reconnectTimer !== null) {
    return;
  }
  reconnectTimer = window.setTimeout(function () {
    reconnectTimer = null;
    reconnectDelayMs = Math.min(reconnectDelayMs * 2, MAX_RECONNECT_MS);
    connect();
  }, reconnectDelayMs);
}

async function loadServerConfig() {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) {
      return;
    }
    const payload = await response.json();
    setLocale(payload?.admin?.time_locale);
    applyServerOverlayConfig(payload && payload.overlay);
  } catch {
    /* keep defaults */
  }
  applyAppearance();
}

applyAppearance();
if (responsiveSizingAvailable && root) {
  resizeObserver = new ResizeObserver(function () {
    scheduleLayoutAlerts();
  });
  resizeObserver.observe(root);
} else {
  window.addEventListener("resize", scheduleLayoutAlerts);
}
if (samplePreviewEnabled && params.get("scenario") === "achievement") {
  const configured = loadServerConfig();
  window.addEventListener("message", async event => {
    if (event.origin !== location.origin || event.source !== window.parent || window.parent === window ||
      event.data?.type !== "studio_achievement_preview") return;
    await configured;
    const alert = progressionAlertFromFrame(event.data.frame);
    if (alert) showSplash(alert);
  });
} else if (samplePreviewEnabled && params.get("scenario") === "character_reply") {
  const configured = loadServerConfig();
  window.addEventListener("message", async function (event) {
    if (event.origin !== location.origin || event.source !== window.parent || window.parent === window) return;
    if (event.data?.type !== "studio_character_preview") return;
    await configured;
    showSplash({
      layout: "banner", ...event.data.alert, source: "ai_message", kind: "character_reply", points: 0,
    }, event.data.audio);
  });
} else if (samplePreviewEnabled) {
  loadServerConfig().then(function () {
    showSplash(SAMPLE_ALERT);
  });
} else {
  loadServerConfig();
  connect();
}

window.addEventListener("beforeunload", function () {
  shouldRun = false;
  if (resizeObserver) {
    resizeObserver.disconnect();
  }
  if (layoutFrame !== null) {
    window.cancelAnimationFrame(layoutFrame);
  }
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
  }
  if (socket) {
    socket.close();
  }
});

document.addEventListener("pointerdown", function () {
  ensureAudioContext(audioCtx)
    .then(function (ctx) {
      audioCtx = ctx;
    })
    .catch(function () {
      /* ignore */
    });
});
