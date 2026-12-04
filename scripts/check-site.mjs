// Browser regression for the static landing page. Pass its served URL (root or subdirectory).
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL(process.argv[2]);
const browser = await chromium.launch();
try {
  for (const [width, height] of [[1440,900], [1024,768], [820,1180], [390,844], [320,720]]) {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion });
      const errors = [];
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
      const pinned = width >= 816 && reducedMotion === "no-preference";
      assert.equal(await page.locator(".story.is-pinned").count(), Number(pinned));
      const beats = page.locator(".beat");
      const offsets = await beats.evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        return scrollY + rect.top + rect.height / 2 - innerHeight / 2;
      }));
      for (const y of [...offsets, 838, 1423, ...offsets.toReversed()]) {
        await page.evaluate(async y => {
          scrollTo({top:y, behavior:"instant"});
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }, y);
        const states = await page.locator(".story-frame").evaluateAll(nodes => nodes.map(node => {
          const css = getComputedStyle(node);
          return css.visibility === "visible" && Number(css.opacity) > 0;
        }));
        if (pinned) {
          const scroll = await page.evaluate(() => scrollY);
          const nearest = offsets.reduce((a,b) => Math.abs(b-scroll) < Math.abs(a-scroll) ? b : a);
          assert.deepEqual(states, offsets.map(value => value === nearest));
          if (offsets.includes(y)) {
            const rect = await page.locator(".story-frame.current").boundingBox();
            assert.ok(rect.y >= 0 && rect.y + rect.height <= height, "Active frame must remain fully visible beside its text");
          }
        } else assert.deepEqual(states, [true,true,true]);
      }
      const chatImage = page.locator(".frame-chat img");
      await chatImage.evaluate(image => image.decode());
      assert.equal(await chatImage.evaluate(image => image.currentSrc.endsWith("/message.webp")), width <= 640);
      assert.equal(await page.locator(".frame-chat a").getAttribute("href"), "./assets/live.webp");
      for (const image of await page.locator("img").all()) {
        await image.scrollIntoViewIfNeeded();
        await image.evaluate(el => el.decode());
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log(width, height, reducedMotion, "OK");
    }
  }
} finally {
  await browser.close();
}
