// Browser regression for the static landing page. Pass its served URL (root or subdirectory).
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL(process.argv[2]);

async function verifyDemos(page, reduced) {
  const track = page.locator(".track");
  const nora = page.locator(".switcher button").last();
  assert.equal(await track.getAttribute("aria-label"), "Послушать Фарада");
  await track.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector(".track").style.getPropertyValue("--progress") !== "0%");
  await nora.click();
  assert.equal(await nora.getAttribute("aria-pressed"), "true");
  assert.equal(await track.getAttribute("aria-label"), "Послушать Нору");
  assert.match(await page.locator(".transmission.active").innerText(), /Нора/);
  await track.click();
  await page.waitForFunction(() => document.querySelector(".track").style.getPropertyValue("--progress") !== "0%");
  await track.click();
  assert.equal(await page.locator(".playing").count(), 0);

  const effect = page.locator("#launch");
  await effect.click();
  if (reduced) {
    assert.equal(await page.locator("video").isVisible(), false);
    await effect.click();
    assert.equal(await page.locator("video").isVisible(), true);
    assert.ok(await page.locator("video").evaluate(video => video.paused));
  } else {
    await page.waitForFunction(() => document.querySelector("video").currentTime > 0);
    assert.ok(await page.locator("video").evaluate(video => video.muted));
  }
  for (const clip of ["bolts", "engine"]) {
    const control = page.locator(`[data-listen="${clip}"]`);
    const response = page.waitForResponse(r => r.url().endsWith("/" + clip + ".mp3") && r.ok());
    await control.click();
    await response;
    assert.equal(await page.locator(".playing").count(), 1);
  }
  await page.waitForFunction(() => !document.querySelector(".playing"));
  assert.equal(await page.locator(".error:not(:empty)").count(), 0);
}

const browser = await chromium.launch();
try {
  for (const [width, height] of [[1440,900], [1024,768], [960,720], [820,1180], [390,844], [320,720]]) {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion });
      const errors = [];
      const recordings = [];
      page.setDefaultTimeout(7500);
      page.on("request", req => {
        if (/\.(mp3|webm)$/.test(req.url())) recordings.push(req.url());
      });
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
      page.on("requestfailed", req => errors.push(req.url()));
      page.on("response", res => { if (res.status() >= 400) errors.push(res.url()); });
      await page.goto(url.href);
      if (width === 1440 && reducedMotion === "no-preference") {
        const canonical = new URL(await page.locator('link[rel="canonical"]').getAttribute("href"));
        assert.equal(canonical.protocol, "https:");
        assert.equal(await page.locator('[property="og:url"]').getAttribute("content"), canonical.href);
        const imageURL = new URL("assets/social-card.jpg", canonical);
        for (const selector of ['[property="og:image"]', '[name="twitter:image"]']) {
          assert.equal(await page.locator(selector).getAttribute("content"), imageURL.href);
        }
        const dimensions = await page.evaluate(async () => {
          const image = new Image();
          image.src = "./assets/social-card.jpg";
          await image.decode();
          return [image.naturalWidth, image.naturalHeight];
        });
        assert.deepEqual(dimensions, [1200, 630]);
      }
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      assert.equal(await page.evaluate(() => document.activeElement.id), "main");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(await page.locator("figcaption:not(figure > figcaption)").count(), 0);
      assert.deepEqual(recordings, [], "Only load audio and video on request");
      assert.ok((await page.locator(".pitch .button").boundingBox()).y < height);
      assert.ok((await page.locator(".radio").boundingBox()).y < height);
      if (width <= 960) {
        const menu = page.locator(".menu");
        await menu.click();
        await page.keyboard.press("Tab");
        assert.ok(await page.locator('nav a[href="#characters"]').evaluate(el => el === document.activeElement));
        await page.keyboard.press("Escape");
        assert.equal(await menu.getAttribute("aria-expanded"), "false");
      }
      const pinned = width > 960 && height >= 576 && reducedMotion === "no-preference";
      assert.equal(await page.locator(".story.is-pinned").count(), Number(pinned));
      const beats = page.locator(".beat");
      assert.ok(await beats.evaluateAll(nodes => nodes.every(node => node.clientWidth > 240)), "Story text must have room beside its frame");
      const offsets = await beats.evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        return scrollY + rect.top + rect.height / 2 - innerHeight / 2;
      }));
      assert.equal(offsets.length, 4);
      for (const y of [...offsets, ...offsets.toReversed()]) {
        await page.evaluate(async y => {
          scrollTo({top:y, behavior:"instant"});
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }, y);
        // Two frames can be painted while cross-fading. Verify the settled state.
        await page.locator(".story-frame").evaluateAll(nodes =>
          Promise.all(nodes.flatMap(node => node.getAnimations().map(anim => anim.finished))));
        const states = await page.locator(".story-frame").evaluateAll(nodes => nodes.map(node => {
          const css = getComputedStyle(node);
          if (node.inert !== (Number(css.opacity) === 0)) throw new Error("Inactive frame must be inert");
          return css.visibility === "visible" && Number(css.opacity) === 1;
        }));
        if (pinned) {
          const scroll = await page.evaluate(() => scrollY);
          const nearest = offsets.reduce((a,b) => Math.abs(b-scroll) < Math.abs(a-scroll) ? b : a);
          assert.deepEqual(states, offsets.map(value => value === nearest));
          const rect = await page.locator(".story-frame.current").boundingBox();
          assert.ok(rect.y >= 0 && rect.y + rect.height <= height, "Active frame must remain fully visible beside its text");
        } else assert.deepEqual(states, offsets.map(() => true));
      }
      const chatImage = page.locator("#chat img");
      await chatImage.evaluate(image => image.decode());
      assert.equal(await chatImage.evaluate(image => image.currentSrc.endsWith("/message.webp")), width <= 640);
      assert.equal(await page.locator("#chat a").getAttribute("href"), "./assets/live.webp");
      for (const image of await page.locator("img").all()) {
        await image.scrollIntoViewIfNeeded();
        await image.evaluate(el => el.decode());
      }
      if (width === 390 || (width === 1440 && pinned)) {
        await verifyDemos(page, reducedMotion === "reduce");
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log(width, height, reducedMotion, "OK");
    }
  }
  const fallback = await browser.newPage({ javaScriptEnabled: false });
  await fallback.goto(url.href);
  assert.equal(await fallback.locator(".story-frame:visible").count(), 4);
  assert.equal(await fallback.locator("button:visible").count(), 0);
  assert.ok(await fallback.locator(".hero .button").isVisible());
  await fallback.close();
} finally {
  await browser.close();
}
