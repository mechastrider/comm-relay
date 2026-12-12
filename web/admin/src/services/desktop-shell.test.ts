import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test, vi } from "vitest";

function shell() {
  const draft = vi.fn();
  const nativeSave = vi.fn().mockResolvedValue("");
  let receive: (event: object) => void = () => undefined;
  const quit = vi.fn();
  const frame = {
    contentWindow: { postMessage: vi.fn() },
    src: "",
    hidden: true,
  };
  const win = {
    runtime: { Quit: quit },
    requestDraftClose: () => {},
    go: {
      main: { DesktopAPI: { SavePNGFile: nativeSave, SetDraftPending: draft } },
    },
    addEventListener: (_: string, callback: typeof receive) => {
      receive = callback;
    },
    openAdmin: (_: string) => {},
  };
  runInNewContext(
    readFileSync("cmd/comm-relay-desktop/frontend/bridge.js", "utf8"),
    {
      window: win,
      document: {
        getElementById: (id: string) =>
          id === "admin" ? frame : { hidden: false },
      },
      URL,
      MessageChannel,
    },
  );
  win.openAdmin("http://127.0.0.1:17877/");
  return { nativeSave, receive, frame, draft, quit, win };
}
test("only the exact admin frame can report pending edits", async () => {
  const { draft, receive, frame } = shell();
  const event = {
    source: frame.contentWindow,
    origin: "http://127.0.0.1:17877",
    ports: [],
    data: { type: "comm-relay:draft", pending: true },
  };
  receive({ ...event, source: {} });
  receive({ ...event, origin: "http://localhost:17877" });
  receive({ ...event, data: { ...event.data, pending: "yes" } });
  receive(event);
  await Promise.resolve();
  expect(draft).toHaveBeenCalledExactlyOnceWith(true);
});
test("only explicit discard on the current window close channel can quit", async () => {
  const { win, frame, quit, draft } = shell();
  const ask = () => {
    win.requestDraftClose();
    const [request, origin, ports] =
      frame.contentWindow.postMessage.mock.lastCall!;
    expect(request.type).toBe("comm-relay:request-close");
    expect(origin).toBe("http://127.0.0.1:17877");
    return ports[0] as MessagePort;
  };
  const old = ask();
  const current = ask();
  old.postMessage("discard");
  current.postMessage("stay");
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(quit).not.toHaveBeenCalled();
  expect(draft).not.toHaveBeenCalled();
  ask().postMessage("discard");
  await vi.waitFor(() => expect(quit).toHaveBeenCalledOnce());
  expect(draft).toHaveBeenCalledExactlyOnceWith(false);
});
test("native shell rejects foreign origins and nested preview frames", () => {
  const { nativeSave, receive, frame } = shell();
  const port = { postMessage: vi.fn(), close: vi.fn() };
  receive({
    source: frame.contentWindow,
    origin: "https://example.org",
    data: { type: "comm-relay:desktop-save" },
    ports: [port],
  });
  receive({
    source: {},
    origin: "http://127.0.0.1:17877",
    data: { type: "comm-relay:desktop-save" },
    ports: [port],
  });
  expect(port.postMessage).not.toHaveBeenCalled();
  expect(nativeSave).not.toHaveBeenCalled();
});
test("native shell forwards one PNG call and preserves cancellation", async () => {
  const { nativeSave, receive, frame } = shell();
  const port = {
    postMessage: vi.fn(),
    close: vi.fn(),
    onmessage: async (_: object) => {},
  };
  receive({
    source: frame.contentWindow,
    origin: "http://127.0.0.1:17877",
    data: { type: "comm-relay:desktop-save" },
    ports: [port],
  });
  expect(port.postMessage).toHaveBeenCalledWith({ available: true });
  await port.onmessage({ data: { args: ["Save", "recap.png", "iVBOR"] } });
  await port.onmessage({ data: { args: ["Save", "recap.png", "duplicate"] } });
  expect(nativeSave).toHaveBeenCalledExactlyOnceWith(
    "Save",
    "recap.png",
    "iVBOR",
  );
  expect(port.postMessage).toHaveBeenLastCalledWith({ path: "" });
  expect(port.close).toHaveBeenCalledOnce();
});
test("native shell cannot be navigated to an arbitrary host", () => {
  const { frame } = shell();
  expect(frame.src).toBe("http://127.0.0.1:17877/");
});
