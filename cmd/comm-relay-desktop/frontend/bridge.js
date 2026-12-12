// Keep Wails' runtime in the top-level document. Only our loopback admin frame
// can request the narrow save/audio operations; preview/third-party frames cannot.
let adminOrigin = "";
let saving = false;
let draftUpdate = Promise.resolve();
let messageAudioModule;
const admin = document.getElementById("admin");
window.openAdmin = function (url) {
  const parsed = new URL(url);
  if (
    parsed.protocol !== "http:" ||
    !["127.0.0.1", "localhost"].includes(parsed.hostname)
  )
    return;
  adminOrigin = parsed.origin;
  admin.src = parsed.href;
  admin.hidden = false;
  document.getElementById("starting").hidden = true;
};
// Only the latest native close request has a live reply port. A normal
// postMessage from the admin (or a preview) cannot authorize quitting.
let closePort;
window.requestDraftClose = function () {
  if (!adminOrigin) return;
  closePort?.close();
  const { port1, port2 } = new MessageChannel();
  closePort = port1;
  port1.onmessage = ({ data }) => {
    if (closePort !== port1) return;
    port1.close();
    closePort = undefined;
    if (data !== "discard") return;
    draftUpdate = draftUpdate
      .then(() => window.go.main.DesktopAPI.SetDraftPending(false))
      .then(() => window.runtime.Quit())
      .catch(error => console.warn("Desktop close failed", error));
  };
  admin.contentWindow.postMessage({ type: "comm-relay:request-close" }, adminOrigin, [port2]);
};
window.addEventListener("message", function (event) {
  if (
    event.source !== admin.contentWindow ||
    !adminOrigin || event.origin !== adminOrigin
  )
    return;
  if (event.data?.type === "comm-relay:draft") {
    const { pending } = event.data;
    if (typeof pending !== "boolean") return;
    // Preserve event order across asynchronous native calls.
    draftUpdate = draftUpdate.then(() => window.go.main.DesktopAPI.SetDraftPending(pending))
      .catch(error => console.warn("Desktop draft status unavailable", error));
    return;
  }
  if (!event.ports[0]) return;
  if (event.data?.type === "comm-relay:desktop-message-audio") {
    // Keep openAdmin synchronous: Wails can notify OnDomReady before deferred
    // module dependencies have evaluated. Load optional audio after navigation.
    messageAudioModule ??= import("./message-audio.js");
    void messageAudioModule.then(({ connectMessageAudio }) => {
      if (event.source === admin.contentWindow && event.origin === adminOrigin) {
        connectMessageAudio(event.ports[0], window.go?.main?.DesktopAPI);
      } else event.ports[0].close();
    }).catch((error) => {
      console.warn("Desktop message audio module failed", error);
      event.ports[0].postMessage({ available: false });
      event.ports[0].close();
    });
    return;
  }
  if (event.data?.type === "comm-relay:pack-directory") {
    const port = event.ports[0];
    port.postMessage({ ready: true });
    Promise.resolve().then(() => window.go.main.DesktopAPI.ChoosePackDirectory(
      typeof event.data.directory === "string" ? event.data.directory : "",
    ))
      .then(path => port.postMessage({ path }), error => port.postMessage({ error: String(error) }))
      .finally(() => port.close());
    return;
  }
  if (event.data?.type !== "comm-relay:desktop-save") return;
  const port = event.ports[0];
  const api = window.go?.main?.DesktopAPI;
  if (typeof api?.SavePNGFile !== "function") {
    port.postMessage({ available: false });
    port.close();
    return;
  }
  let used = false;
  port.onmessage = async function (request) {
    if (used) return;
    used = true;
    const args = request.data?.args;
    if (
      saving ||
      !Array.isArray(args) ||
      args.length !== 3 ||
      args.some((value) => typeof value !== "string") ||
      args[2].length > 28 * 1024 * 1024
    ) {
      port.postMessage({ error: "Invalid or concurrent save request" });
      port.close();
      return;
    }
    saving = true;
    try {
      port.postMessage({ path: await api.SavePNGFile(...args) });
    } catch (error) {
      port.postMessage({ error: String(error) });
    } finally {
      saving = false;
      port.close();
    }
  };
  port.postMessage({ available: true });
});
