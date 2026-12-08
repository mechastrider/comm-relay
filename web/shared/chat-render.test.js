import assert from "node:assert/strict";
import test from "node:test";

import { createChatRender } from "./chat-render.js";

test("fallback avatars can encode emoji initials in viewer names", () => {
  for (const avatarFallback of ["compact", "detailed"]) {
    const render = createChatRender({ avatarFallback });
    const url = render.avatarFallbackURL({ display_name: "Кот 🐈" });
    assert.match(decodeURIComponent(url), />К🐈<\/text>/u);
  }
});
