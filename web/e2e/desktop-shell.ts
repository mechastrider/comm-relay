import type { Page } from "@playwright/test";

export async function routeDesktopShell(page: Page) {
  await page.route("http://wails.localhost/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const files: Record<string, string> = {
      "/": "cmd/comm-relay-desktop/frontend/index.html",
      "/bridge.js": "cmd/comm-relay-desktop/frontend/bridge.js",
      "/titlebar.js": "cmd/comm-relay-desktop/frontend/titlebar.js",
      "/titlebar.css": "cmd/comm-relay-desktop/frontend/titlebar.css",
      "/appicon.png": "cmd/comm-relay-desktop/build/appicon.png",
      "/message-audio.js": "cmd/comm-relay-desktop/frontend/message-audio.js",
      "/shared/message-audio.js": "web/shared/message-audio.js",
    };
    if (!files[path]) return route.abort();
    await route.fulfill({ path: files[path] });
  });
}
