import assert from "node:assert/strict";
import test from "node:test";

import { createAlertScheduler, isValidAlertEnvelope } from "./alert-scheduler.js";

function alert(id, source = "command", extra = {}) {
  const envelope = {
    id,
    source,
    name: "Nova",
    text: "A valid alert",
    points: 0,
    duration_ms: 1_000,
    ...extra,
  };
  if (source === "award") {
    if (!Object.hasOwn(extra, "points")) {
      envelope.points = 10;
    }
    envelope.award_id = Object.hasOwn(extra, "award_id") ? extra.award_id : "spotter";
    envelope.award_name = Object.hasOwn(extra, "award_name") ? extra.award_name : "Spotter";
  }
  return envelope;
}

test("rejects malformed envelopes before they can occupy the visible or pending queues", function () {
  const scheduler = createAlertScheduler({ now: () => 0 });
  [null, {}, { name: " ", text: "x", points: 0, duration_ms: 1 }, {
    name: "Nova", text: "x", points: "0", duration_ms: 1,
  }, {
    name: "Nova", text: "x", points: 0, duration_ms: 0,
  }, {
    name: "Nova", text: "x", points: 10, duration_ms: 1, source: "award", award_name: "Spotter",
  }, {
    name: "Nova", text: "x", points: 0, duration_ms: 1, source: "award", award_id: "spotter", award_name: "Spotter",
  }, {
    name: "Nova", text: "x", points: -5, duration_ms: 1, source: "award", award_id: "spotter", award_name: "Spotter",
  }].forEach(function (frame) {
    assert.equal(isValidAlertEnvelope(frame), false);
    assert.equal(scheduler.enqueue(frame), null);
  });
  assert.deepEqual(scheduler.snapshot(), { visible: null, awards: [], commands: [] });
});

test("accepts legacy-valid command frames with missing source and created_at", function () {
  const scheduler = createAlertScheduler({ now: () => 0 });
  const legacy = { name: "Nova", text: "Legacy command", points: 0, duration_ms: 1_000 };
  assert.equal(isValidAlertEnvelope(legacy), true);
  assert.equal(scheduler.enqueue(legacy), legacy);
  assert.equal(scheduler.snapshot().visible, legacy);
});

test("puts valid greetings in the expiring low-priority command lane", function () {
  let clock = 0;
  const scheduler = createAlertScheduler({ now: () => clock });
  const greeting = alert("new-viewer", "greeting", { greeting_kind: "new_viewer" });
  assert.equal(isValidAlertEnvelope(greeting), true);
  scheduler.enqueue(alert("visible", "award"));
  scheduler.enqueue(greeting);
  assert.deepEqual(scheduler.snapshot().commands, [greeting]);
  clock = 10_001;
  assert.equal(scheduler.completeVisible(), null);
});

test("keeps valid contract announcements in the protected award lane", function () {
  const scheduler = createAlertScheduler({ now: () => 0 });
  const contract = alert("contract-a", "contract", {
    points: 25,
    contract_id: "hold-the-line",
    contract_title: "Hold the line",
    contract_objective: "Survive the final round.",
    award_id: "spotter",
    award_name: "Spotter",
  });

  assert.equal(isValidAlertEnvelope(contract), true);
  assert.equal(scheduler.enqueue(alert("visible")), scheduler.snapshot().visible);
  assert.equal(scheduler.enqueue(contract), null);
  assert.deepEqual(scheduler.snapshot().awards, [contract]);
  assert.equal(scheduler.completeVisible(), contract);
});

test("keeps a combined progression frame in the protected non-expiring lane", function () {
  let clock = 0;
  const scheduler = createAlertScheduler({ now: () => clock });
  const progression = alert("progression-a", "progression", {
    viewer_id: "viewer-1",
    level: { id: "veteran", title: "Veteran" },
    achievements: [{ id: "achievement_spotter", name: "Spotter" }],
  });

  assert.equal(isValidAlertEnvelope(progression), true);
  scheduler.enqueue(alert("visible"));
  scheduler.enqueue(progression);
  clock = 20_000;
  assert.deepEqual(scheduler.snapshot().awards, [progression]);
  assert.equal(scheduler.completeVisible(), progression);
});

test("rejects incomplete contract frames while retaining unknown-source compatibility", function () {
  const incomplete = alert("contract-a", "contract", { points: 25 });
  assert.equal(isValidAlertEnvelope(incomplete), false);
  assert.equal(isValidAlertEnvelope(alert("future", "future-source")), true);
});

test("keeps one visible splash and selects pending awards before commands", function () {
  let clock = 0;
  const scheduler = createAlertScheduler({ now: () => clock });

  assert.equal(scheduler.enqueue(alert("command-a")).id, "command-a");
  scheduler.enqueue(alert("command-b"));
  scheduler.enqueue(alert("command-c"));
  scheduler.enqueue(alert("award-a", "award"));
  scheduler.enqueue(alert("award-b", "award"));

  assert.equal(scheduler.snapshot().visible.id, "command-a");
  assert.deepEqual(scheduler.snapshot().commands.map((item) => item.id), ["command-b", "command-c"]);
  assert.equal(scheduler.completeVisible().id, "award-a");
  assert.equal(scheduler.completeVisible().id, "award-b");
  assert.equal(scheduler.completeVisible().id, "command-b");
  assert.equal(scheduler.completeVisible().id, "command-c");
  assert.equal(scheduler.completeVisible(), null);
  clock += 1;
});

test("expires stale commands using valid created_at and receive time for legacy frames", function () {
  let clock = 50_000;
  const scheduler = createAlertScheduler({ now: () => clock });
  scheduler.enqueue(alert("visible", "award"));
  scheduler.enqueue(alert("old", "command", { created_at: new Date(39_999).toISOString() }));
  scheduler.enqueue(alert("legacy", "command", { created_at: "not-a-time" }));

  clock += 10_000;
  assert.equal(scheduler.completeVisible().id, "legacy");
  assert.equal(scheduler.completeVisible(), null);

  const beyondBoundary = createAlertScheduler({ now: () => clock });
  beyondBoundary.enqueue(alert("visible", "award"));
  beyondBoundary.enqueue(alert("expires-after-10s"));
  clock += 10_001;
  assert.equal(beyondBoundary.completeVisible(), null);

  const outOfOrder = createAlertScheduler({ now: () => clock });
  outOfOrder.enqueue(alert("visible", "award"));
  outOfOrder.enqueue(alert("fresh"));
  outOfOrder.enqueue(alert("late-stale", "command", { created_at: new Date(0).toISOString() }));
  assert.deepEqual(outOfOrder.snapshot().commands.map((item) => item.id), ["fresh"]);
});

test("keeps a fractional-second command until its full ten-second lifetime ends", function () {
  let clock = 20_000;
  const scheduler = createAlertScheduler({ now: () => clock });
  scheduler.enqueue(alert("visible", "award"));
  scheduler.enqueue(alert("fractional", "command", { created_at: "1970-01-01T00:00:10.999Z" }));

  clock = 20_998;
  assert.equal(scheduler.completeVisible().id, "fractional");
});

test("rejects stale incoming commands before they displace fresh pending commands", function () {
  let clock = 20_000;
  const scheduler = createAlertScheduler({ now: () => clock });
  const freshCommandIDs = Array.from({ length: 20 }, (_, index) => "fresh-" + String(index));

  scheduler.enqueue(alert("visible", "award"));
  freshCommandIDs.forEach(function (id) {
    scheduler.enqueue(alert(id));
  });

  const stale = alert("stale", "command", { created_at: new Date(clock - 10_001).toISOString() });
  assert.equal(scheduler.enqueue(stale), null);
  assert.equal(scheduler.snapshot().visible.id, "visible");
  assert.deepEqual(scheduler.snapshot().commands.map((item) => item.id), freshCommandIDs);

  const directScheduler = createAlertScheduler({ now: () => clock });
  assert.equal(directScheduler.enqueue(stale), null);
  assert.deepEqual(directScheduler.snapshot(), { visible: null, awards: [], commands: [] });
});

test("applies all capacity branches without allowing commands to displace awards", function () {
  const scheduler = createAlertScheduler({ now: () => 0 });
  scheduler.enqueue(alert("visible"));
  for (let index = 0; index < 20; index += 1) {
    scheduler.enqueue(alert("command-" + String(index)));
  }

  scheduler.enqueue(alert("award-1", "award"));
  assert.deepEqual(scheduler.snapshot().commands.map((item) => item.id), [
    ...Array.from({ length: 19 }, (_, index) => "command-" + String(index + 1)),
  ]);
  scheduler.enqueue(alert("award-2", "award"));
  assert.equal(scheduler.snapshot().commands.length, 18);
  assert.deepEqual(scheduler.snapshot().awards.map((item) => item.id), ["award-1", "award-2"]);

  const protectedScheduler = createAlertScheduler({ now: () => 0 });
  protectedScheduler.enqueue(alert("visible"));
  for (let index = 0; index < 20; index += 1) {
    protectedScheduler.enqueue(alert("award-" + String(index), "award"));
  }
  protectedScheduler.enqueue(alert("discarded-command"));
  assert.equal(protectedScheduler.snapshot().commands.length, 0);
  assert.equal(protectedScheduler.snapshot().awards.length, 20);

  scheduler.enqueue(alert("replacement-command"));
  assert.equal(scheduler.snapshot().commands.at(-1).id, "replacement-command");
  assert.equal(scheduler.snapshot().commands.some((item) => item.id === "command-2"), false);
});

test("schedules unknown sources as commands and starts empty after reload", function () {
  const firstPage = createAlertScheduler({ now: () => 0 });
  firstPage.enqueue(alert("visible"));
  firstPage.enqueue(alert("legacy-source", "something-new"));
  assert.deepEqual(firstPage.snapshot().commands.map((item) => item.id), ["legacy-source"]);

  const reloadedPage = createAlertScheduler({ now: () => 0 });
  assert.deepEqual(reloadedPage.snapshot(), { visible: null, awards: [], commands: [] });
});

test("clears the visible alert and both pending lanes when monitoring resets", function () {
  const scheduler = createAlertScheduler({ now: () => 0 });
  scheduler.enqueue(alert("visible"));
  scheduler.enqueue(alert("award", "award"));
  scheduler.enqueue(alert("command"));

  scheduler.reset();

  assert.deepEqual(scheduler.snapshot(), { visible: null, awards: [], commands: [] });
});

test("preserves command, award, command order during a short burst", function () {
  let clock = 0;
  const burstDurationMs = 1_200;
  const scheduler = createAlertScheduler({ now: () => clock });
  const first = alert("burst-command-1", "command", {
    duration_ms: burstDurationMs,
    created_at: new Date(0).toISOString(),
  });
  const award = alert("burst-award", "award", {
    duration_ms: burstDurationMs,
    created_at: new Date(200).toISOString(),
  });
  const last = alert("burst-command-2", "command", {
    duration_ms: burstDurationMs,
    created_at: new Date(400).toISOString(),
  });

  // These are the server-owned burst frames at 0ms, 200ms, and 400ms.
  assert.equal(scheduler.enqueue(first), first);
  clock = 200;
  assert.equal(scheduler.enqueue(award), null);
  clock = 400;
  assert.equal(scheduler.enqueue(last), null);

  // Advance through the actual compact display duration of every visible splash.
  clock = burstDurationMs;
  assert.equal(scheduler.completeVisible(), award);
  clock = 2 * burstDurationMs;
  assert.equal(scheduler.completeVisible(), last);
  clock = 3 * burstDurationMs;
  assert.equal(scheduler.completeVisible(), null);
});

test("AI deadlines, duplicate delivery and cancellation preserve ordinary alerts", () => {
  let now = 0;
  const scheduler = createAlertScheduler({now: () => now});
  const ai = alert("ai", "ai_message", {job_id:"job", expires_at:new Date(20000).toISOString()});
  assert.equal(scheduler.enqueue(ai), ai);
  assert.equal(scheduler.enqueue(ai), null);
  const ordinary = alert("ordinary");
  scheduler.enqueue(ordinary);
  assert.deepEqual(scheduler.cancelAI({all:true}), {canceledVisible:true,next:ordinary});
  assert.equal(scheduler.snapshot().visible, ordinary);
  assert.equal(scheduler.enqueue(ai), null);
  now = 21000;
  assert.equal(scheduler.enqueue({...ai,job_id:"expired"}), null);
  assert.equal(scheduler.completeVisible(), null);
});

test("AI cannot evict ordinary or protected pending entries", () => {
  const scheduler = createAlertScheduler({now:()=>0,maxPending:2});
  scheduler.enqueue(alert("visible"));
  const ordinary=alert("ordinary"), award=alert("award","award");
  scheduler.enqueue(ordinary);scheduler.enqueue(award);
  scheduler.enqueue(alert("ai","ai_message",{job_id:"job",expires_at:new Date(20000).toISOString()}));
  assert.deepEqual(scheduler.snapshot().commands,[ordinary]);
  assert.deepEqual(scheduler.snapshot().awards,[award]);
});

test("level voice follows only its live or queued promotion and expires without replay", () => {
  let now = 100;
  const queue = createAlertScheduler({now: () => now});
  const card = id => alert(id, "progression", {viewer_id:"viewer",level:{title:"Veteran"},event_id:id});
  const voice = id => ({event_id:id,job_id:"job-"+id,expires_at:new Date(200).toISOString()});
  queue.enqueue(card("a"));
  queue.enqueue(card("b"));
  assert.equal(queue.attachLevelVoice(voice("other")),null);
  assert.equal(queue.attachLevelVoice(voice("a")).id,"a");
  assert.equal(queue.attachLevelVoice(voice("a")),null);
  assert.equal(queue.attachLevelVoice(voice("b")),null);
  assert.equal(queue.completeVisible().voice.event_id,"b");
  assert.equal(queue.attachLevelVoice(voice("a")),null);
  assert.equal(queue.cancelAI({all:true}).stopVoice,true);
  queue.completeVisible();
  queue.enqueue(card("c"));
  now = 201;
  assert.equal(queue.attachLevelVoice(voice("c")),null);
  assert.equal(queue.snapshot().visible.voice,undefined);
});

test("dialogue preserves current speech and blocks new sounds until release",()=>{
  const queue=createAlertScheduler({now:()=>10});
  const reply=(id,priority)=>alert(id,"ai_message",{job_id:id,priority,expires_at:new Date(10000).toISOString()});
  assert.equal(queue.enqueue(reply("first",3)).id,"first");
  queue.dialogue(true);
  queue.enqueue(alert("award","award",{sound_file:"sound.mp3"}));
  queue.enqueue(reply("viewer",3));
  assert.equal(queue.completeVisible(),null);
  assert.equal(queue.enqueue(reply("host",2)).id,"host");
  assert.equal(queue.completeVisible(),null);
  assert.equal(queue.dialogue(false).id,"award");
  assert.equal(queue.completeVisible().id,"viewer");
});
