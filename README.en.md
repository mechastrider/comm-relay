# CommRelay

**Language / Язык:** [English](README.en.md) · [Русский](README.md)

[![CI](https://github.com/mechastrider/comm-relay/actions/workflows/ci.yml/badge.svg)](https://github.com/mechastrider/comm-relay/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/mechastrider/comm-relay?label=release)](https://github.com/mechastrider/comm-relay/releases) ![Go](https://img.shields.io/github/go-mod/go-version/mechastrider/comm-relay) [![License](https://img.shields.io/github/license/mechastrider/comm-relay)](LICENSE) ![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-blue) ![OBS](https://img.shields.io/badge/OBS-Browser%20Source-9146FF?logo=obsstudio&logoColor=white) [![Wails](https://img.shields.io/badge/desktop-Wails%20v2-DF2C2C)](https://wails.io/) [![DonationAlerts](https://img.shields.io/badge/DonationAlerts-Поддержать-FD6535)](https://www.donationalerts.com/r/mechastrider)

![CommRelay v0.9 — the streamer asks Nora for full throttle. Vega reports a lost engine in chat, and Farad, the engineer, replies aloud.](docs/images/commrelay-v0.9-en.webp)

**A local multichat app for livestreams with audience interactions and voiced AI characters.**

Bring **Twitch, YouTube Live, VK Video Live and GoodGame** chats together in one window. Reward viewers, create characters and perform scripted scenes live. Chat runs on your computer without a cloud relay server.

Viewers can talk to characters in chat while you speak to them through [MechComm](https://mechcomm.mechastrider.ru/) as you play. Manage your stream in CommRelay or use the OBS dock for quick actions.

[Install](#download-and-install) · [First launch](#first-launch) · [OBS](#obs-browser-source) · [Characters](#characters) · [Scenes](#scenes) · [Updating](#updating)

## Chat writes. Your stream answers.

Give viewers a part to play in your stream. Reward helpful messages, set challenges and create achievements and titles. Viewers earn XP, compete on the leaderboard and trigger visual effects right from chat.

**Create your own AI characters** with distinct personalities, looks and voices. They greet viewers, answer questions, remember conversations and react to jokes in chat. Viewers hear the replies and see them on banners in OBS.

**[See it in action (Russian)](https://commrelay.mechastrider.ru/)** · [Download CommRelay](https://github.com/mechastrider/comm-relay/releases/latest) · [User guide (Russian)](docs/user-guide.md)

### Characters

Vega spots a red crate by the ramp. You reward her message and “Eagle Eye” appears in OBS. Vega earns 15 XP and turns to the ship’s mechanic.

> **Vega** · Farad, do you have to fix everything again?

![Farad replies in OBS, “Yep. I hope that red crate had spare parts in it.”](site/assets/reply.webp)

To create your own Farad, open **Interactive → Characters**. Give him a role, portrait and voice. Enable **Reply when addressed by name** and enter his chat name. Add “engine” as a keyword and he can join the conversation even when nobody calls him by name. [Character setup and moderation (Russian)](docs/experimental-ai-messages.md)

> [!IMPORTANT]
> Spoken AI replies are experimental. They require a text model and speech synthesis. Providers receive text and selected chat context and may charge for requests. Back up your data and check the [changelog](CHANGELOG.md) before updating.

## See it in action

The best way to evaluate CommRelay is to see it running on the author's streams:

- [Twitch — mechastrider](https://www.twitch.tv/mechastrider)
- [VK Live — mechastrider](https://live.vkvideo.ru/mechastrider)
- [YouTube — @mechastrider](https://www.youtube.com/@mechastrider/streams)

## Features

- **Characters remember conversations.** Choose how much of the current stream to include in a reply. Add names, nicknames and inside jokes to shared dictionaries. Pick a host to greet viewers and celebrate level-ups.
- **[Scripted scenes](#scenes).** Write a dialogue, record lines in advance and rehearse from any step. After the performance, viewers can discuss what happened with the characters.
- **Voice input for streamers.** In **Settings → Speech**, enable **Allow requests from this computer** and save. Connect MechComm using the API address and key under **External dialogue · experimental**. Share the key only with a trusted app.
- **Before going live.** Preview the character reply banner in Studio and try commands and rewards in the [test chat](#manual-chat-testing).
- **One chat feed.** Twitch, YouTube Live, GoodGame, and VK Live / VK Video, Twitch/FFZ/BTTV/7TV emotes, image previews, and automatic reconnection. Read messages and grant rewards from Live or the OBS dock.
- **Viewer contribution and progress.** Operator rewards and configurable activity grants earn XP. Customize levels, titles, emblems, and achievements; compare session, day, and all-time stats and manually merge a viewer's platform accounts.
- **Achievement collections.** Group achievements into nested collections in **Audience → Progression**. Viewers keep their progress across streams.
- **Audience interaction.** Offer XP for a challenge, unlock an achievement for talking to every character or let chat launch fireworks. Viewers can thank each other with `!like nickname` and boost rewards with `!buff`.
- **Five OBS sources.** Position chat, leaderboard, banners, effects and recap independently. Choose a theme, adjust sounds and preview the result in Studio.
- **Stream history.** Named sessions, live events, reward history, archived streams, immutable session recaps, and shareable PNG images. An all-time presentation is also available.
- **Local data.** Settings, viewer history, and media stay on your computer; diagnostics help investigate connections and missing events. No separate database server is required.

The [user guide (Russian)](docs/user-guide.md) walks through OBS setup, XP, progression, audience commands, running a stream, recaps, and backups. Installation and connection details follow below.

## Download and install

Ready-made builds are published on the [GitHub Releases](https://github.com/mechastrider/comm-relay/releases) page. For normal use you do not need Go, Node, Docker, or a database.

We test CommRelay on **Linux Mint and Windows 11**. A macOS build is available, but compatibility is not guaranteed. If you use a Mac, we welcome help testing releases. Please share what worked or went wrong in [GitHub Issues](https://github.com/mechastrider/comm-relay/issues) and include your macOS and CommRelay versions.

Choose the archive for your system:

| System | Release file | How to run |
|--------|--------------|------------|
| Windows 11, 64-bit | `CommRelay-vX.Y.Z-windows-amd64.zip` | Extract the archive and run `CommRelay.exe`. |
| macOS, 64-bit | `CommRelay-vX.Y.Z-macos-universal.zip` | Extract the archive and open `CommRelay.app`. |
| Linux, 64-bit | `CommRelay-vX.Y.Z-linux-amd64.tar.gz` | Extract the archive, make the file executable, and run `./CommRelay`. On first launch the app adds an icon to the menu on its own (Linux Mint, Ubuntu, etc.). |

Windows and macOS may warn that the app is not signed. This is expected for an early release: on macOS use **Open** from the Finder context menu; on Windows confirm launch via **More info** → **Run anyway**.

### Linux dependencies

The Linux desktop build requires system GTK/WebKit libraries. For Ubuntu/Debian:

```bash
sudo apt update
sudo apt install libgtk-3-0 libwebkit2gtk-4.1-0
```

If your distribution does not have the `libwebkit2gtk-4.1-0` package, install the WebKitGTK 4.1 equivalent from your distribution's repository.

### Linux menu icon (Mint, Ubuntu, …)

On Linux the app icon is not embedded in the binary — the desktop environment reads a `.desktop` file. CommRelay installs an entry in `~/.local/share/applications/` and a PNG icon on first launch. If the icon does not appear right away, restart the panel or log out and back in.

Manually from the extracted archive:

```bash
chmod +x CommRelay install-desktop.sh
./install-desktop.sh
```

Do not move the `CommRelay` folder after installing the shortcut without running `./install-desktop.sh` again (or without launching the app again) — the path in `.desktop` must point to the current binary.

## First launch

1. Launch the app. The CommRelay window opens and the local server starts inside it.
2. Open **Settings → Platforms** and enable the platforms you need.
3. Click **Save** on that section after changing settings.
4. Open **Studio**: on first visit **Add to OBS** opens with Browser Source steps and copyable URLs; then customize the on-stream surfaces (chat, leaderboard, alerts, effects, recap).
5. The first viewer message or command of a new statistics day automatically starts a stream by default. Choose **Live → New stream** to start manually or set a countdown.

By default CommRelay listens on `127.0.0.1:17877`. The admin panel is available at `http://127.0.0.1:17877/`, and the overlay at `http://127.0.0.1:17877/overlay`.

### Manual chat testing

Close the app. From the extracted release folder run `.\CommRelay.exe -simulate` in Windows PowerShell, `./CommRelay -simulate` on Linux or `open CommRelay.app --args -simulate` on macOS to open the [test chat](http://127.0.0.1:17877/simulator/). For headless use, run `comm-relay-server -simulate` with the same data directory and open the logged URL. Simulation uses the profile's usual port (17877 by default). Keep your existing local OBS sources and docks.

Choose Alice, Boris or Sam, type a message or command, and press Enter. The optional nickname accepts up to 64 Unicode characters, including spaces and emoji. Renaming a viewer preserves their ID and rewards. Messages use the ordinary pipeline with platform `simulator`. Real chat connectors stay off.

Choose “Reset viewer” next to the actor selector to clear their progress and messages while keeping their nickname. Merged viewers cannot be reset individually. “Reset entire simulation” below the achievement form clears all test viewers, session history and contracts and starts a fresh session. Both actions require confirmation and leave the ordinary profile intact.

Each launch refreshes settings, catalogs and referenced media from the ordinary profile. Simulator edits to settings and catalogs are temporary. Test viewers, XP, achievements, history and contract outcomes persist separately in `chat-simulator/`. Before the first refresh of an existing test database, a backup named `before-simulation-refresh-*.db` is saved alongside it. Close the simulator and restart without the flag to go live.

## OBS Browser Source

1. In CommRelay open **Studio**: on the left, the on-stream surface list (chat, leaderboard, alerts, effects, recap). **Add to OBS** opens Browser Source steps and all copyable URLs.
2. Select a surface and copy **Follow active preset** from the preview — or open **Add to OBS** and copy the URL for the source you need. In OBS add a **Browser** source (chat, leaderboard, alerts, effects, recap) or a Custom Browser Dock (message log).
3. The primary chat, leaderboard, alert, and recap URLs **omit** `?preset=` — the source follows the active preset. For a scene-specific look, copy the **Pinned preset** URL in **Add to OBS** or from **Preview options** (⋯) on the preview. For example, recap uses `http://127.0.0.1:17877/overlay/recap` to follow the active preset and `http://127.0.0.1:17877/overlay/recap?preset=default` to stay pinned. The leaderboard also includes `period` and, when needed, `layout` / `font_size_px`.
4. For **Alerts** (`/overlay/alert`) add a separate Browser Source on the scene. Banner sound plays in that source — enable **Control audio via OBS** on the source to hear it in the recording and stream.
5. Set the size for your scene layout. Size the recap source to the full canvas (for example, `1920×1080`) and place it above ordinary scene sources; keep the alert source separate. Do not add a background manually: on-stream sources are already transparent.
6. In **Studio → Effects**, copy the URL and add a full-canvas Browser Source above the scene. If OBS captures audio twice, turn off **Play stream sounds in the app** in CommRelay settings.
7. Keep CommRelay running during the stream.

If you changed the port in settings, update the URL in OBS.

## Stream recap and session history

In **Live**, click **Recap**, review the current stream summary, and confirm **Capture and show recap**. The first confirmation permanently stores the snapshot for that session: later messages, XP, and achievements continue to count in the current session, but the captured recap does not update and every later Show reuses it.

Showing, hiding, or showing the recap again never ends the stream, creates a session, or resets counters. You can disable automatic starts in **Settings → Data** and start a session manually with **New stream**. The recap dialog's **History** view provides compact summaries for the current and earlier sessions, including sessions without a captured recap; this version cannot replay a historical session on air.

The `/overlay/recap` source uses the selected active or pinned preset and displays its system labels in the application language. It remains transparent while the recap is hidden. If Browser Source briefly disconnects, it restores the same visible immutable snapshot after reconnecting. A full CommRelay process restart intentionally resets visibility: the snapshot remains in history, but you must click **Show recap** again to put it on air.

The same dialog can show an **all-time presentation** without capturing a session snapshot and export an opaque **16:9 PNG**. Desktop opens the native save dialog. Past streams are also available in **Audience → Archive**; a historical PNG requires a captured recap. Ranking titles and level emblems are preserved at first capture.

## Message log in the OBS interface

CommRelay can show a separate chat feed directly in the OBS interface. This panel is for the streamer: it does not appear on the scene and is not visible to viewers.

1. In CommRelay open **Studio** → **Add to OBS**, choose **Message dock**, and click **Copy URL**.
2. In OBS open **View → Docks → Custom Browser Docks…** (**Вид → Док-панели → Пользовательские браузерные доки…**).
3. Enter a name, for example `CommRelay Messages`, and paste the copied URL.
4. Click **Apply**, then place the new panel in a convenient part of the OBS interface.

The dock has tabs for chat, tasks, scenes and approvals. Use the toolbar to control the leaderboard, stop speech and check the stream timer. Switch the active preset in Live.

In **Always visible**, the leaderboard toolbar has one **Show leaderboard** switch. In **Automatic** and **On request**, it provides **Show for N seconds**, a **Pin** toggle, and **Hide**; while pinned, timed Show is unavailable but Hide remains immediate. The message body restores up to the last 100 entries and scrolls independently: new messages do not reset your position when you have scrolled up. **Delete** removes an entry from local history, the admin panel, the dock, and the active overlay. **Reward** grants an award from the **Awards** catalog — same as in Live.

If the CommRelay port was changed, replace `17877` in the URL. The app must stay running during the stream. To show messages to viewers, continue using a separate **Browser** source with the `/overlay` URL.

## Overlay settings

Open **Studio** in the CommRelay control panel.

| Setting | What it does |
|---------|--------------|
| **Max messages** | How many recent messages the overlay keeps on screen. |
| **Message TTL** | How long a message stays on screen: chips **8 s**, **20 s**, or **Until replaced** (0 — do not remove by time). A custom value is in **Advanced**. |
| **Font size** | Text size in the overlay, from **12 to 48 px**. |
| **Spacing** | **Comfortable** — normal padding. **Compact** — denser when many lines are on screen. |
| **Theme** | **Default** — cards with a semi-transparent background. **Text only** — text only, no background. **MW5 Mercs** — separate MW5 HUD pop-up messages. **G-Rebels** — pop-up messages in a gold aviation HUD style. **Polar Night** — blue frosted cards, entry snow and icy rank emblems. The selected theme styles chat, leaderboards, alerts and the stream recap. |
| **Presets** | A named look for a scene or game: theme, limit, TTL, density, text edge, platform marker, panel, plus leaderboard automatic/fixed sizing, title, layout (`panel` / `chips`), and rank cap. An older `config.json` without presets becomes the **Default** preset. |
| **Follow / Pinned URL** | On the selected surface — **Follow active preset** (no `?preset=`). A pinned URL with `?preset=` is in **Add to OBS** or **Preview options** (⋯). Existing sources that already include `preset` keep working. |
| **Preview** | The surface list on the left switches the preview (**Chat / Leaderboard / Alerts / Recap**); the leaderboard uses a fictitious top-5, and Recap uses an isolated sample that never changes production. Preview backdrop (white, checkerboard, game footage, black) is in **Preview options** (⋯). |

### Leaderboard size and content

Choose the global policy in **Settings → Data → Leaderboard visibility**: **Always visible**, **Automatic**, or **On request**. A fresh config defaults to a 15-second display, 300-second cooldown, 900-second changed-board reminder, and triggers after rewards or top-three changes. On request still accepts dock actions and chat commands whose action is **Show leaderboard**; that command uses the global duration and creates no alert. **Hide** pauses automatic displays for the configured cooldown in Automatic, and ends the current display without blocking the next command in On request. An older config without the visibility block keeps the previous always-visible behavior. Manual dock pin/hide state resets when CommRelay restarts. Page visibility does not toggle the OBS source-eye control.

For localhost diagnostics, use `GET /api/leaderboard/visibility` and JSON `{}` with `POST /api/leaderboard/show`, `/hide`, `/pin`, or `/resume`. These control the production page, not Studio presets or OBS source visibility.

In **Automatic** mode, Browser Source width controls the shared scale of text, portraits, spacing, and chrome, while height controls how many complete ranking rows fit. For example, a `320×180` source produces a compact composition with a few ranks; `640×360` produces a larger composition and, when height permits, more rows. Partial rows and scrollbars are never shown. **Maximum ranks** remains an upper limit (default 5).

The title can be **From theme**, **Custom**, or **Hidden**. Custom copy keeps the selected theme's title treatment; hiding the title releases its space to rows. Each row makes labelled **XP** the primary metric. Message count is off by default and can be enabled as secondary content; it disappears first when the source becomes compact.

Use **Fixed** mode for compatibility or exact manual composition with a 12–48 px size. Existing URLs with a valid `font_size_px=` continue to select fixed sizing.

Browser Source viewport size and OBS scene transform are different. Dragging transform handles scales an already rendered image. To make the leaderboard recalculate text and row capacity, change **Width/Height** in Browser Source properties (or the Studio preview dimensions), then adjust the scene transform if needed.

After changing appearance in Studio:

1. Click **Publish**. Until the draft is published, the live overlay does not change.
2. For an inactive preset, publish the draft before choosing **Use on stream**.
3. An unpinned source picks up the active preset over WebSocket; a pinned source (`?preset=`) keeps using its named preset and published settings. Explicit appearance parameters in the URL take precedence.

If published changes do not appear, check the selected preset and URL overrides, then refresh the Browser Source cache.

**Tip:** to compare themes, wait for several chat messages — the difference is not visible on an empty screen.

For **MW5 Mercs**, and **G-Rebels** themes, panel size is set by the Browser Source size in OBS. Place the source over the desired scene area and the theme stretches to that rectangle.

**Chat should look like your stream, not a generic widget.** Need a message theme for your brand, game, or HUD style? I can make OBS styling for you. Write in [Telegram](https://t.me/mechastrider_apps/2).

## Interface language

In the control panel open **Settings → Application** and choose `Русский` or `English`. The admin panel and OBS dock use the selected language and a unified 24-hour `HH:MM:SS` format without AM/PM.

## Platform setup

All platform settings are in **Settings → Platforms**.

### Twitch

Enable Twitch and enter the channel name without `#`. OAuth is not required: CommRelay reads the public chat via Twitch IRC.

### YouTube Live

By default **Simple (video URL)** is used — no Google Cloud or OAuth:

1. Enter the **Channel handle** (`@name` or channel URL) — CommRelay finds the current live stream on its own.
2. Or paste the URL/ID of a specific live video (takes priority over auto-discovery).
3. Enable the YouTube connector and save settings.

For **API (OAuth)** (automatic chat reading for an authorized account) choose **Connection mode → API (OAuth)**:

1. Click **How to set up OAuth** next to **OAuth client ID**. The guide links to the required Google Cloud pages.
2. In the same project, enable [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com), configure consent and [create a client](https://console.cloud.google.com/auth/clients) of type **Web application**.
3. Paste the address from the guide into **Authorized redirect URIs**. The default is `http://127.0.0.1:17877/oauth/youtube/callback`.
4. Save the **OAuth client ID** in YouTube settings. In the desktop app, enter the **Client Secret** and click **Save** next to the secret field. CommRelay obtains tokens automatically after sign-in.
5. Click **Connect** — the system browser opens for Google sign-in. After successful authorization return to CommRelay.
6. Enable the YouTube connector and save settings again.

In simple mode the public live chat is read by URL. In API mode messages appear when the authorized account has an active stream with live chat.

Simple mode uses the undocumented InnerTube API (like the YouTube web player). The format may change without notice; if you have problems try API mode.

### VK Live

OAuth is not required. Enter the channel slug or `live.vkvideo.ru` URL, then enable the VK connector and save settings.

VK has no public chat API for third-party apps, so CommRelay reads the same public endpoints as the web player. If VK changes them, the connector switches to `reconnecting` and **Settings → Diagnostics** shows the reason and the time until the next attempt.

### GoodGame

In connection settings, open **GoodGame**, enter a channel name (for example, `Miker`) or its URL, enable the connector and save. New public messages appear in the shared chat feed. Guest access requires no GoodGame account: guests read chat in read-only mode over the published GoodGame v2 protocol.

## Limitations

- **Read-only.** CommRelay reads public chat; it does not send messages, ban users or moderate. OAuth is only needed to read YouTube chat through the API.
- **One computer.** The server, overlay and OBS Browser Source are meant for one machine or one reachable local network. There is no cloud relay.
- **Public chat.** Messages require an active stream with chat enabled. Private, paid or subscriber-only chats may not be exposed by the source.
- **Chat sources.** Twitch is read over anonymous IRC, YouTube simple mode uses InnerTube, VK Live uses public web-player endpoints, and GoodGame uses its published chat protocol v2. Official VK API `video.*` methods require the `video` access right, which is granted only in exceptional cases. Even documented formats may change; the connector then shows the reason in its status.
- **`reconnecting` status.** It is not a hang: the connector is waiting before retrying. The reason and attempt number are shown in **Settings → Diagnostics** and in the platform status tooltip.
- **Viewer counts.** These are CommRelay observations from messages and activity, not official platform statistics.
- **Secrets.** Keys live in the OS credential store (desktop) or the app profile. Do not publish `config.pre-migration.json`.
- **Port and access.** The server listens on `127.0.0.1:17877`. Do not expose it to the internet without your own protection.

## Where settings are stored

Operator settings and characters live in `comm-relay.db`. Media stays in `overlay-assets`. Desktop credentials use the OS credential store. Upgrade imports settings from v0.6.2 and archives the original as `config.pre-migration.json`. Reconnect YouTube and re-enter secrets.

| System | Profile database |
|--------|------------------------|
| Windows | `%AppData%\comm-relay\comm-relay.db` |
| macOS | `~/Library/Application Support/comm-relay/comm-relay.db` |
| Linux | `~/.config/comm-relay/comm-relay.db` |

Do not publish `config.pre-migration.json` if it contains an OAuth client secret or tokens.

## Scenes

1. Create voiced characters in **Interactive → Characters**, then create and save an episode in **Scenes**. Click **Add scene**. In **Participants**, select everyone present, including silent witnesses.
2. Add lines, timed pauses and checkpoints. For a streamer cue, write a private prompt and a separate statement that enters the story when you confirm the cue. This step does not transcribe your voice.
3. Save and choose **Generate missing takes**. Generation and retakes can incur TTS costs. Use ▶ to preview a line. **Listen after generating a single line** never applies to a batch. Choose **Rehearse** to try the script locally. Select a step to jump to it. A paused rehearsal resumes where you left off.
4. Open **Scenes → Live** in CommRelay and select **Play**. For OBS, add the alert source at `/overlay/alert`. You can also use **Scenes** in the messages dock at `/dock/messages`. Playback uses local recordings. Seeking while paused keeps playback paused. Resuming live playback restarts the selected cue. Skipped and interrupted lines stay out of discussion. **Open without playback** assumes the full script has played.
5. Leave the scene in **Discussion** to ask the characters questions. Participants share recent questions and answers. Enable **Scripted lines only** in **Participants** for characters who should stay silent during discussion.
6. Choose **Next scene** to continue the episode. Closing a scene returns to ordinary chat. Returning to the episode restores recent lines and discussion. Use **Reset episode history** to clear that memory. Starting a new stream or restarting CommRelay clears all episode histories.

**Recording queue.** Generate missing takes for each scene. You can edit while recording continues in the background. Open the queue from the status bar. Pause and cancel take effect after the current request. After a restart, choose **Resume queue**. Use **Retry failed lines** to resubmit failed requests and continue. Retries may incur charges.

The `episodes` pack section includes recordings and private author notes. Review them before sharing. [Episode format](docs/character-scenes.md).

## Content packs in Git

Open **Settings → Data → Content packs** to preview and transfer commands, greetings, characters and media, host reactions, award types, levels and achievements. Select the host section explicitly to switch the active host. Provider configuration, credentials and viewer history stay in the profile.

Close CommRelay before using its installed executable against the profile. Start a v2 export in a new or empty directory. Commit the entire directory, including `pack.yaml`, the section directories with one JSON document per ID, and `media/`.

```sh
comm-relay-desktop pack export ./packs/my-stream --data-dir ./profile
comm-relay-desktop pack validate ./packs/my-stream
comm-relay-desktop pack import ./packs/my-stream --data-dir ./profile --dry-run
comm-relay-desktop pack import ./packs/my-stream --data-dir ./profile --apply-host
```

Edits on both sides produce a per-record conflict. Unrelated records continue. Review both versions before choosing the source with `--resolve awards/clutch`. Removing a file keeps the profile entry. Use `--section achievements --id achievement_on_point` to include one achievement and its subject, or `--external-dependencies` to export the reference alone. Use `pack inspect`, `--json` or `pack --help` for automation. Exit 3 reports skipped conflicts or invalid records. Import v1 directly and export v2 into a separate directory. On macOS invoke the executable under `Contents/MacOS/`. The server executable also supports `pack`.

To take the pack version for all selected records, enable **Import with replacement** before previewing or pass `--replace-existing` to the import command. Profile-only records are kept. `pack validate` checks the pack in a temporary profile and reports fields that need correction.

To overwrite pack edits with profile versions, enable **Export with replacement** before previewing or run `comm-relay-desktop pack export ./packs/my-stream --data-dir ./profile --replace-existing`. Add `--dry-run` to preview. Selected records deleted from the pack are restored. Pack-only records and existing dependencies outside the selection are preserved.

## Updating

**Before launching the new version**, close CommRelay and copy the entire user-data directory, including `config.json`, `comm-relay.db`, any companion database files, and `overlay-assets`. The database holds viewers, XP, catalogs, and history; the assets folder holds images, audio, and portraits.

When upgrading from **v0.8.1 to v0.9**, CommRelay updates the database automatically on first launch. To roll back, restore the previous application and your pre-upgrade profile backup. Update both the app and CLI before importing packs with achievement collections.

Download a new archive from [Releases](https://github.com/mechastrider/comm-relay/releases), close the old app, and replace the application files. The user profile is stored separately, so settings are preserved.

Before updating check [`CHANGELOG.md`](CHANGELOG.md): it lists new features, fixes, and possible manual steps.

If you upgrade from a version without session history, historical summaries include only events that timestamps can unambiguously assign to a stream. Existing viewer totals are preserved.

More on typical overlay and OBS issues on Linux: [`docs/FAQ.en.md`](docs/FAQ.en.md).

## Common issues

- **I change font or theme — nothing changes**: in **Studio** click **Publish**, then refresh the Browser Source in OBS if needed. Font size is only from 12 to 48 px.
- **The leaderboard row count does not change when I resize it on the scene**: change Width/Height in Browser Source properties. Scene transforms scale the rendered image; they do not change the viewport used to fit rows.
- **Spacing and Theme look the same**: compare with active chat; Compact is more noticeable with 5+ messages; Text only is easier to see on a green or dark scene background; Cockpit themes are meant for output over the game frame.
- **OBS shows nothing**: check that CommRelay is running, the URL in the Browser Source matches the port, and the connector in the admin panel has status `connected`. On **Linux** if the Browser Source shows a black square, disable browser hardware acceleration in OBS (**File → Settings → Advanced → Sources**) — see [`docs/FAQ.en.md`](docs/FAQ.en.md).
- **The recap source is empty**: this is expected while recap is hidden. Check `/overlay/recap`, full-canvas dimensions, and source order, then open **Live → Recap**. After restarting CommRelay, click **Show recap** again; the stored snapshot is still available.
- **Port 17877 is in use**: close another app on that port or launch CommRelay with a different address via `-addr 127.0.0.1:<port>`.
- **YouTube OAuth fails**: redirect URI in Google Cloud must exactly match the saved server port. Click **Connect** in API mode — sign-in opens in the system browser, not the CommRelay embedded window.
- **No YouTube messages**: an active stream with live chat enabled is required; in simple mode check the video URL.
- **Simple mode does not connect**: YouTube may show consent/captcha — try API mode or update the stream URL.
- **macOS won't open the app**: early builds are not signed; use **Open** from the Finder context menu.
- **Linux won't launch the window**: install GTK/WebKit dependencies from the Linux section.

## Documentation and development

- [Landing page source](site/) · [Publishing instructions](docs/landing.md)
- [Technical documentation for developers](docs/development.en.md) — local development, checks, Wails builds, and the release workflow.
- [Product concept](docs/concept.md), [interactive-system map](docs/interactive/README.md), and [roadmap](docs/roadmap.md).
- [FAQ](docs/FAQ.en.md) — common OBS, overlay, and platform issues.

## Support and questions

- **Questions, suggestions, and feedback** — [Telegram support chat](https://t.me/mechastrider_apps/2).
- **Source code and issues** — [GitHub](https://github.com/mechastrider/comm-relay).
- In the admin panel: **About** (version and support links).

### A message theme for your stream

Want your chat and alerts to match your channel or a favorite game? Get in touch on [Telegram](https://t.me/mechastrider_apps/2) or [GitHub](https://github.com/mechastrider/comm-relay/issues) to discuss colors, fonts and message styles for OBS, or a custom version of CommRelay with features for your stream. If you have a scene screenshot or design reference, include it.

## Support the author

CommRelay is a free open-source project. If the app helps your streams, you can support the author via [DonationAlerts](https://www.donationalerts.com/r/mechastrider):

[![DonationAlerts](https://img.shields.io/badge/DonationAlerts-Поддержать-FD6535)](https://www.donationalerts.com/r/mechastrider)

## License

The project is distributed under the [MIT License](LICENSE). Copyright (c) 2026 Igor Lazarev.
