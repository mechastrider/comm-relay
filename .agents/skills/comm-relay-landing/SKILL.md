---
name: comm-relay-landing
description: Maintain the Russian CommRelay landing page in site/. Use for landing copy, feature stories, product screenshots, OBS scene composition, responsive review, social previews and static hosting.
---

# CommRelay landing page

Start with [the page](../../../site/index.html). It serves streamers deciding whether to download CommRelay. Keep it portable to a static file host, with relative assets, plain HTML/CSS/JS and system fonts. The Go application and its embedded web surfaces have a separate build.

## Shape the story

- Lead with the viewer's experience. The current hook is «Чат пишет. Эфир отвечает.» Show the reward over an OBS scene immediately. Then show where the streamer saw the message and what they clicked. Raycast and Rive informed the visual rhythm: generous spacing, subtle gradients, smooth transitions and one feature at a time. Use the application's palette and wordmark. The current tour uses stills throughout.
- Carry one concrete event across the screenshots. Вега spots a red loot crate by the ramp, the streamer picks «Зоркий глаз», and the on-air banner awards her 15 XP. Explain that XP counts toward the leaderboard. The character example uses the fictional mechanic Фарад, command `!farad`, and the reply «Ага. Надеюсь, в том красном ящике были запчасти.» Keep the command, on-screen dialogue, caption, transcript and alt text consistent when changing the scene. Use original characters and scenery.
- Show the four supported platforms prominently as plain names with separators: Twitch, YouTube Live, VK Видео Live and GoodGame. The current «Эфир» screenshot deliberately shows a session with just Twitch, YouTube and VK. A change to this fixture does not change product support.
- Trace setup instructions through the Russian UI. «Студия → Подключение к OBS» covers chat, banners, leaderboard and recap. The character preview is under «Студия → Баннеры → Сценарий алерта → Ответ персонажа». Check current labels before refreshing copy.
- Qualify experimental character replies where readers encounter them. Text generation and speech require configured providers. Describe local chat history precisely. Check OS claims against the [README](../../../README.md), which distinguishes tested systems from available builds.

## Capture the product

1. Build the admin with `npm run build`. Run the server with an isolated temporary profile, a free loopback port and `-web ./web` so screenshots use the current build. Open it in Chromium with the Russian UI. Seed fictional messages and connector diagnostics together. Match the names, platform states, message counters and event order across the capture.
2. Choose the surface the streamer actually uses. Capture the full «Эфир» window with Вега's message and its reward control visible. For phones, capture the readable message row and link to the full window. Capture the open reward picker in `/dock/messages`. In Studio, collapse both left panels before capturing the preview.
3. For the on-air scene, render the actual chat and alert Browser Sources at `/overlay` and `/overlay/alert` with `?theme=cockpit_popups` (MW5 Mercs Cockpit popups). Feed demo events, wait for the intended frame, and capture the overlay with transparency. Composite it over the scene so the background shows through the HUD. Use a portrait and a readable transcript for the voiced reply.
4. Inspect the exported image at its display size. Check Cyrillic status text against its border, the reward control, and the final banner's scale. If a defect appears in the live UI, reproduce it there and use the admin or overlay skill for the product fix when in scope. Recapture from the corrected build.
5. Refresh affected WebP variants together. Full-window images currently use 768, 1152 and 1536 pixel widths. Update the HTML dimensions and responsive sources when the crop changes. If a shared banner or hero composition changes, inspect the separate 1200×630 social card too.

## Verify the page and hand off

Preview the source with `python3 -m http.server 8080 --directory site`. For regression checks, package it into a fresh output directory and serve the **packaged** page. Run `node scripts/check-site.mjs <served-page-url>` with Chromium installed. Packaging supplies the absolute HTTPS canonical and social URLs that the check expects. See the [publishing instructions](../../../docs/landing.md) and [browser checks](../../../scripts/check-site.mjs).

Review the first, middle and last story beats in both scroll directions. On wide screens exactly one frame should be visible beside the nearest beat, including when the final paragraph reaches the center. Narrow layouts and reduced motion show the sequence in document order. Inspect the tablet transition and the mobile crop at actual size. The regression matrix covers 1440×900, 1024×768, 820×1180, 390×844 and 320×720 in both motion modes. Check keyboard access to full-size images and the download link when changing those controls.

The [landing workflow](../../../.github/workflows/landing.yml) verifies relevant PRs. Release tags matching `v*.*.*` and manual dispatch package the site for file hosting. Merging to main does not deploy. The configured SFTP destination receives the verified files when enabled; otherwise the workflow produces the downloadable artifact. Use the actual public directory URL when preparing a release.
