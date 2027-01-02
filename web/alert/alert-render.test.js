import assert from "node:assert/strict";
import test from "node:test";

import {
  alertRenderModel,
  combinedAlertPortraitScale,
  createAlertSplash,
  safeImageURL,
} from "./alert-render.js";
import { createAlertEmblem } from "../shared/alert-emblem.js";

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.className = "";
    this.textContent = "";
    this.attributes = {};
    this.style = { setProperty: () => {} };
    this.classList = { add: () => {} };
  }

  append(...children) {
    this.children.push(...children);
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
    if (name === "class") {
      this.className = value;
    }
  }

  addEventListener() {}
}

const fakeDocument = {
  createElement: (tagName) => new FakeElement(tagName),
  createElementNS: (_namespace, tagName) => new FakeElement(tagName),
};

function byClass(element, className) {
  if (element.className.split(" ").includes(className)) {
    return element;
  }
  for (const child of element.children) {
    const found = byClass(child, className);
    if (found) {
      return found;
    }
  }
  return null;
}

test("builds an award hierarchy with text nodes and an optional quote", function () {
  const untrustedQuote = '<img src=x onerror="alert(1)"> Прекрасный выстрел';
  const splash = createAlertSplash(fakeDocument, {
    source: "award",
    award_id: "spotter",
    award_name: "Spotter",
    name: "Nova",
    points: 25,
    message_text: untrustedQuote,
    avatar_url: "javascript:alert(1)",
  }, { createEmblem: createAlertEmblem });

  assert.equal(splash.className, "alert-splash alert-splash--award alert-splash--layout-fullscreen");
  assert.equal(byClass(splash, "alert-award-name").textContent, "Spotter");
  assert.equal(byClass(splash, "alert-award-viewer").textContent, "Nova");
  assert.equal(byClass(splash, "alert-points").textContent, "+25");
  assert.equal(byClass(splash, "alert-quote").textContent, untrustedQuote);
  const emblem = byClass(splash, "alert-emblem--award");
  assert.equal(emblem.attributes["data-emblem-symbol"], "reticle");
  assert.equal(emblem.attributes["aria-hidden"], "true");
  assert.equal(Object.hasOwn(byClass(splash, "alert-quote"), "innerHTML"), false);
});

test("omits empty award fields and preserves the command presentation", function () {
  const award = createAlertSplash(fakeDocument, {
    source: "award",
    name: "",
    award_name: "",
    points: 0,
    message_text: "   ",
  }, { createEmblem: createAlertEmblem });
  assert.equal(byClass(award, "alert-award-name").textContent, "Award");
  assert.equal(byClass(award, "alert-award-viewer").textContent, "Viewer");
  assert.equal(byClass(award, "alert-points"), null);
  assert.equal(byClass(award, "alert-quote"), null);

  const command = createAlertSplash(fakeDocument, {
    source: "command",
    name: "Nova",
    text: "Good game, Nova!",
  }, { createEmblem: createAlertEmblem });
  assert.equal(command.className, "alert-splash alert-splash--command alert-splash--layout-fullscreen");
  assert.equal(byClass(command, "alert-text").textContent, "Good game, Nova!");
});

test("renders one combined progression splash without parsing untrusted titles as HTML", function () {
  const title = '<img src=x onerror="alert(1)"> Veteran';
  const splash = createAlertSplash(fakeDocument, {
    source: "progression",
    viewer_id: "viewer-1",
    name: "Nova",
    avatar_url: "https://example.test/nova.png",
    level: { id: "veteran", title },
    achievements: [{ id: "spotter", name: "Spotter" }, { id: "meme", name: "Meme Lord" }],
  }, { createEmblem: createAlertEmblem });

  assert.match(splash.className, /alert-splash--progression/);
  assert.equal(byClass(splash, "alert-progression-name").textContent, "Nova");
  assert.equal(byClass(splash, "alert-progression-level").textContent, title);
  assert.deepEqual(byClass(splash, "alert-progression-achievements").children.map(entry => byClass(entry,"alert-achievement-name").textContent), ["Spotter", "Meme Lord"]);
  assert.equal(Object.hasOwn(byClass(splash, "alert-progression-level"), "innerHTML"), false);
});

test("uses the new rank badge even when the viewer has a portrait", function () {
  const level = { title: "Elite", emblem: "star" };
  const badge = new FakeElement("span");
  const splash = createAlertSplash(fakeDocument, {
    source: "progression",
    avatar_url: "https://example.test/nova.png",
    level,
  }, {
    createLevelBadge(current) {
      assert.deepEqual(current, level);
      return badge;
    },
  });
  assert.equal(splash.children[0], badge);
  assert.equal(byClass(splash, "alert-avatar"), null);
});

test("keeps the achievement fallback graphic free of generated text", function () {
  const splash = createAlertSplash(fakeDocument, {
    source: "progression",
    name: "Nova",
    achievements: [{ name: "Spotter" }],
  }, { createEmblem: createAlertEmblem });

  const emblem = byClass(splash, "alert-emblem--award");
  assert.equal(emblem.attributes["data-emblem-symbol"], "burst");
  assert.equal(byClass(emblem, "alert-emblem__monogram"), null);
});

test("renders a contract from text nodes with its title, objective, and reward snapshot", function () {
  const title = '<img src=x onerror="alert(1)"> Hold the line';
  const objective = "Survive the final round.";
  const splash = createAlertSplash(fakeDocument, {
    source: "contract",
    contract_id: "hold-the-line",
    contract_title: title,
    contract_objective: objective,
    award_id: "spotter",
    award_name: "Spotter",
    name: "Spotter",
    text: title,
    points: 25,
  }, { reducedMotion: true, createEmblem: createAlertEmblem });

  assert.match(splash.className, /alert-splash--contract/);
  assert.equal(byClass(splash, "alert-contract-title").textContent, title);
  assert.equal(byClass(splash, "alert-contract-objective").textContent, objective);
  assert.equal(byClass(splash, "alert-contract-reward").textContent, "Spotter");
  assert.equal(byClass(splash, "alert-points").textContent, "+25");
  const emblem = byClass(splash, "alert-emblem");
  assert.match(emblem.className, /alert-emblem--award/);
  assert.equal(emblem.attributes["data-emblem-symbol"], "reticle");
  assert.equal(byClass(emblem, "alert-emblem__monogram"), null);
  assert.equal(Object.hasOwn(byClass(splash, "alert-contract-title"), "innerHTML"), false);
});

test("only permits http(s) avatars and keeps render-model values safe", function () {
  assert.equal(safeImageURL("https://example.test/avatar.png"), "https://example.test/avatar.png");
  assert.equal(safeImageURL("data:image/png;base64,abc"), "");
  assert.deepEqual(alertRenderModel({ source: "unknown", text: "legacy" }), {
    kind: "command",
    identifier: "",
    emblemLabel: "",
    name: "Viewer",
    text: "legacy",
    imageAsset: "",
    layout: "fullscreen",
    imageFit: "contain",
    imageSizePct: 100,
  });
});

test("combinedAlertPortraitScale multiplies preset and per-item size", function () {
  assert.equal(combinedAlertPortraitScale(1.5, 200), 3);
  assert.equal(combinedAlertPortraitScale(2, 50), 1);
});

test("renders stable distinct graphics for new and returning greetings", function () {
  const fresh = createAlertSplash(fakeDocument, {
    source: "greeting", greeting_kind: "new_viewer", name: "Alice", text: "Welcome, Alice!",
  }, { createEmblem: createAlertEmblem });
  const returning = createAlertSplash(fakeDocument, {
    source: "greeting", greeting_kind: "returning_viewer", name: "Alice", text: "Welcome back, Alice!",
  }, { createEmblem: createAlertEmblem });
  assert.match(fresh.className, /alert-splash--greeting/);
  assert.equal(byClass(fresh, "alert-emblem").attributes["data-emblem-symbol"], "broadcast");
  assert.equal(byClass(returning, "alert-emblem").attributes["data-emblem-symbol"], "laurel-star");
  assert.equal(byClass(returning, "alert-text").textContent, "Welcome back, Alice!");
});

test("achievement artwork replaces the portrait and stays outside the text", () => {
  const splash = createAlertSplash(fakeDocument, {
    source: "progression", name: "Nova", avatar_url: "https://example.com/avatar.png",
    achievements: [{name: "Scout", icon_asset: "scout.svg"}, {name: "Pilot", icon_asset: "pilot.png"}],
  }, {overlayAssetURL: file => "/overlay/assets/" + file});
  const artwork = byClass(splash, "alert-achievement-artwork");
  assert.deepEqual(artwork.children.map(image => image.src), ["/overlay/assets/scout.svg", "/overlay/assets/pilot.png"]);
  assert.equal(byClass(byClass(splash, "alert-content"), "alert-avatar"), null);
});

test("script lines and hidden voice questions only identify the speaker once", () => {
  const reply = {source:"ai_message", kind:"character_reply", name:"Pilot", character_name:"Pilot", response_text:"Ready"};
  for (const fields of [{scene:true}, {name:"Commander", viewer_text:""}]) {
    const splash = createAlertSplash(fakeDocument, {...reply,...fields}, {createEmblem:createAlertEmblem});
    assert.equal(byClass(splash,"alert-ai-question"), null);
    assert.equal(byClass(splash,"alert-ai-label").textContent,"Pilot");
    assert.equal(byClass(splash,"alert-text").textContent,"Ready");
  }
  const visible = createAlertSplash(fakeDocument, {...reply,name:"Viewer",viewer_text:"Status?"}, {createEmblem:createAlertEmblem});
  assert.equal(byClass(visible,"alert-ai-quote").textContent,"Status?");
});
