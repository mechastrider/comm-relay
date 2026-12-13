import { desktopOrigin } from "./desktop-origin";

/** The shell owns audio because native WebKit activation does not cross frames. */
export function connectDesktopMessageAudio(): Promise<MessagePort | null> {
  const origin = desktopOrigin();
  if (!origin || typeof MessageChannel !== "function") return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const port = channel.port1;
    const timer = setTimeout(() => { port.close(); resolve(null); }, 3000);
    port.onmessage = (event) => {
      clearTimeout(timer);
      port.onmessage = null;
      if (event.data?.available === true) resolve(port);
      else { port.close(); resolve(null); }
    };
    try {
      window.parent.postMessage({ type: "comm-relay:desktop-message-audio" }, origin, [channel.port2]);
    } catch {
      clearTimeout(timer);
      port.close();
      channel.port2.close();
      resolve(null);
    }
  });
}
