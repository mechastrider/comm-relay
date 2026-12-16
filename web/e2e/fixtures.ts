import { test as base, expect, type Frame } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { createServer } from "node:net";
import { DatabaseSync } from "node:sqlite";

async function unusedPort(): Promise<number> {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test port");
  const port = address.port;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

async function stop(child: ChildProcess) {
  if (child.exitCode !== null) return;
  const done = once(child, "exit");
  child.kill("SIGTERM");
  const timer = setTimeout(() => child.kill("SIGKILL"), 5_000);
  await done;
  clearTimeout(timer);
}

export const test = base.extend<{
  viewerCount: number;
  runtime: { url: string; restart: () => Promise<void> };
}>({
  viewerCount: [3, { option: true }],
  runtime: async ({ viewerCount }, use, info) => {
    const dir = await mkdtemp(join(tmpdir(), "comm-relay-e2e-"));
    const secrets = info.tags.includes("@external-key") ? await mkdtemp(join(tmpdir(), "comm-relay-test-secrets-")) : "";
    const bin = join(tmpdir(), "comm-relay-e2e-bin");
    const ext = process.platform === "win32" ? ".exe" : "";
    const config = join(dir, "config.json");
    const port = await unusedPort();
    let simulate = false;
    await writeFile(
      config,
      JSON.stringify({
        ...(info.tags.includes("@simulator") ? { server_port: port } : {}),
        twitch: { enabled: false },
        youtube: { enabled: false },
        vk: { enabled: false },
        admin: { time_locale: "en-GB" },
      }),
    );
    const url = "http://127.0.0.1:" + port;
    let logs = "";
    const start = async () => {
      const args = ["-config", config];
      if (secrets) args.push("-secrets-dir", secrets);
      if (simulate) args.push("-simulate");
      else args.push("-addr", "127.0.0.1:" + port);
      if (info.tags.includes("@provider-key")) args.push("-secret-env", "llm-api-key=COMM_RELAY_E2E_PROVIDER_KEY");
      if (process.env.COMM_RELAY_E2E_DISK) args.push("-web", "./web");
      const child = spawn(
        process.env.COMM_RELAY_E2E_SERVER || join(bin, "server" + ext),
        args,
        { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, COMM_RELAY_E2E_PROVIDER_KEY: "fictional-e2e-key", TZ: "UTC" } },
      );
      child.stdout?.on("data", (chunk) => {
        logs += chunk.toString();
      });
      child.stderr?.on("data", (chunk) => {
        logs += chunk.toString();
      });
      let ready = false;
      for (let attempt = 0; attempt < 150; attempt++) {
        if (child.exitCode !== null) throw new Error("Server exited: " + logs);
        try {
          ready = (await fetch(url + "/health")).ok;
        } catch {
          /* Wait for startup. */
        }
        if (ready) return child;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      await stop(child);
      throw new Error("Server startup timed out: " + logs);
    };
    let child: ChildProcess | undefined;
    try {
      child = await start();
      const db = new DatabaseSync(join(dir, "comm-relay.db"));
      try {
        db.exec("PRAGMA busy_timeout=5000; BEGIN IMMEDIATE");
        const at = "2026-01-01T12:00:00Z";
        const insert = db.prepare(
          "INSERT INTO viewers(id, display_name, message_count, xp, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        );
        const identity = db.prepare(
          "INSERT INTO viewer_identities(platform,user_id,viewer_id,username,display_name,last_seen_at) VALUES (?, ?, ?, ?, ?, ?)",
        );
        for (const [index, name] of [
          "Night Owl",
          "PixelFox",
          "<b>HTML</b> & quotes",
          ...Array.from(
            { length: Math.max(0, viewerCount - 3) },
            (_, index) => `Viewer ${String(index).padStart(4, "0")}`,
          ),
        ].entries()) {
          const id = "e2e-viewer-" + index;
          insert.run(id, name, 10 + index, 20 + index, at, at);
          identity.run("twitch", id, id, name, name, at);
        }
        db.exec("COMMIT");
      } finally {
        db.close();
      }
      if (info.tags.includes("@simulator")) {
        await stop(child);
        simulate = true;
        child = await start();
      }
      await use({
        url,
        restart: async () => {
          if (child) await stop(child);
          child = await start();
        },
      });
    } finally {
      if (child) await stop(child);
      if (info.status !== info.expectedStatus)
        await info.attach("server.log", {
          body: logs,
          contentType: "text/plain",
        });
      // Windows can briefly retain SQLite files after the server exits.
      await rm(dir, { recursive: true, force: true, maxRetries: 3 });
      if (secrets) await rm(secrets, { recursive: true, force: true, maxRetries: 3 });
    }
  },
  page: async ({ page, runtime }, use, info) => {
    // Stabilize displayed dates without stopping timers, WS reconnect or media.
    // Backend time stays real; visual fixtures must not depend on its clock.
    if (info.title.includes("@visual") || info.tags.includes("@visual"))
      await page.clock.setFixedTime(new Date("2026-01-02T12:00:00Z"));
    const failures: string[] = [];
    const interrupted: { frame: Frame; url: string; error: string }[] = [];
    const previews = new Map<string, Frame>();
    page.on("requestfinished", (request) => {
      if (request.resourceType() === "document" && request.frame().parentFrame() &&
          request.url().startsWith(runtime.url + "/overlay")) {
        previews.set(request.url(), request.frame());
      }
    });
    page.on("pageerror", (error) => failures.push(error.message));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        !message.text().startsWith("Failed to load resource:") &&
        !message.text().includes("WebSocket connection to") &&
        // Firefox reports teardown of the local socket during a document reload.
        !message.text().includes("The connection to " + runtime.url.replace("http:", "ws:") + "/ws was interrupted while the page was loading.")
      )
        failures.push(message.text());
    });
    page.on("requestfailed", (request) => {
      const error = request.failure()?.errorText ?? "";
      const url = request.url();
      const type = request.resourceType();
      const cancelled = ["Load request cancelled", "NS_ERROR_FAILURE"].includes(error);
      const replacedPreview = ["<unknown error>", "Frame load interrupted"].includes(error) && type === "document" &&
        url.startsWith(runtime.url + "/overlay") && new URL(url).searchParams.has("preview");
      if ((cancelled || replacedPreview) && ["document", "stylesheet", "script"].includes(type) &&
          url.startsWith(runtime.url + "/") && request.frame().parentFrame()) {
        interrupted.push({ frame: request.frame(), url, error });
        return;
      }
      if (
        ["script", "stylesheet", "document"].includes(request.resourceType()) &&
        !["net::ERR_ABORTED", "NS_BINDING_ABORTED", "cancelled"].includes(
          request.failure()?.errorText ?? "",
        )
      )
        failures.push(request.url() + ": " + request.failure()?.errorText);
    });
    await page.addInitScript(() => {
      try {
        if (!localStorage.getItem("commRelay.uiLocale"))
          localStorage.setItem("commRelay.uiLocale", "en-GB");
      } catch {
        /* Storage-denial tests intentionally disable preferences. */
      }
    });
    // Wait for the initial live workspace to finish loading its award
    // catalog before tests replace the document or stop the server.
    const catalog = page.waitForResponse(runtime.url + "/api/awards");
    await page.goto(runtime.url);
    await (await catalog).finished();
    await expect(page.locator("#workspace-live")).toBeVisible();
    await use(page);
    await page.unrouteAll({ behavior: "wait" });
    // Replacing a preview can cancel subresources of its discarded frame.
    // Do not excuse a failed request in a frame that is still in use.
    for (const { frame, url, error } of interrupted) {
      // Firefox can report an opaque error when replacing a preview after
      // settings arrive. Require the exact URL to finish in another frame.
      const replacement = previews.get(url);
      if (!frame.isDetached() || (error === "<unknown error>" &&
          (!replacement || replacement === frame))) failures.push(url + ": " + error);
    }
    await page.close();
    if (failures.length)
      await info.attach("browser-errors.json", {
        body: JSON.stringify(failures, null, 2),
        contentType: "application/json",
      });
    expect(failures, "Browser startup and runtime errors").toEqual([]);
  },
});
export { expect };

export async function selectWorkspaceTab(page: import("@playwright/test").Page, workspace: string, id: string) {
  const tab = page.locator("#" + workspace + "-" + id + "-tab");
  await tab.waitFor({state:"attached"});
  if (await tab.isVisible()) await tab.click();
  else await page.locator("#workspace-" + workspace + " .pult-more").selectOption(id);
}
