import { createAlertAudio, stopSpeechStream } from "../../../../alert/alert-sound.js";
import { ApiError } from "../../services/api";

export interface SpeechTest {
  audio?: string;
  duration_seconds?: number;
  model?: string;
  socket_closed?: boolean;
  metrics?: Record<string, number>;
  elapsed_ms: number;
  resume_required?: boolean;
}

export async function testSpeech(signal: AbortSignal, host: HTMLElement, started: (ms: number) => void) {
  const start = performance.now();
  const stream = globalThis.MediaSource?.isTypeSupported("audio/mpeg");
  const response = await fetch("/api/ai-messages/test", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: stream ? "application/x-ndjson" : "application/json" },
    body: JSON.stringify({profile: "tts"}),
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, body.error || "Connection unavailable", body.fields);
  }
  const progressive = response.headers.get("Content-Type")?.includes("application/x-ndjson");
  let result: SpeechTest | undefined;
  let input!: ReadableStreamDefaultController<Uint8Array>;
  const chunks = new ReadableStream<Uint8Array>({ start(controller) { input = controller; } });
  if (!progressive) result = await response.json();
  if (signal.aborted || (!progressive && !result?.audio)) throw new Error("read_response");
  const player = progressive
    ? createAlertAudio("", true, chunks)
    : new Audio("data:audio/mpeg;base64," + result?.audio);
  player.controls = true;
  host.replaceChildren(player);
  const stop = () => {
    stopSpeechStream(player);
    player.pause();
    player.removeAttribute("src");
    player.load();
    player.remove();
  };
  signal.addEventListener("abort", stop, {once: true});
  player.addEventListener("playing", () => started(Math.round(performance.now() - start)), {once: true});
  // Autoplay may be blocked. Keep native controls for operator-initiated replay.
  void player.play().catch(() => {});
  if (progressive && response.body) {
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    while (!signal.aborted) {
      const {done, value} = await reader.read();
      if (done) break;
      const lines = (pending + value).split("\n");
      pending = lines.pop() || "";
      for (const line of lines) {
        const row = JSON.parse(line);
        if (row.error) throw new Error(row.error);
        if (row.chunk) input.enqueue(Uint8Array.from(atob(row.chunk), c => c.charCodeAt(0)));
        else result = row;
      }
    }
    input.close();
    if (!result?.audio) throw new Error("read_response");
    const file = "data:audio/mpeg;base64," + result.audio;
    const replay = () => { if (!signal.aborted) player.src = file; };
    if (player.ended || player.error) replay();
    else player.addEventListener("ended", replay, {once: true, signal});
  }
  if (!result) throw new Error("read_response");
  return result;
}
