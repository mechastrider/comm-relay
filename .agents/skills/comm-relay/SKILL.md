---
name: comm-relay
description: Product and domain rules for CommRelay (comm-relay). Use when implementing connectors, ChatMessage, WebSocket overlay, OBS browser source, or config behavior.
---

# CommRelay — domain

Canonical brief: [`docs/concept.md`](../../../docs/concept.md). Interactive vision and initiative status: [`docs/interactive/`](../../../docs/interactive/). Next committed horizon: [`docs/roadmap.md`](../../../docs/roadmap.md).

## Product goals

- Aggregate chat from multiple streaming platforms into one local process.
- Push messages to OBS via Browser Source (`http://localhost:8080/overlay` by default).
- No dependency on mech-comm or external cloud relays.

## Unified message model

All connectors MUST produce the same shape (names may vary slightly in Go, JSON uses snake_case):

```go
type ChatMessage struct {
    ID          string
    Platform    string // "twitch", "youtube", …
    UserID      string
    Username    string
    DisplayName string
    Message     string
    AvatarURL   string
    Badges      []string
    Timestamp   time.Time
}
```

Overlay and WebSocket clients consume this model only — no Twitch IRC tags or YouTube-specific fields in the wire format unless mapped into generic fields (`badges`, `avatar_url`).

## Event bus (MVP)

Connectors publish to a shared bus. Minimum event type for MVP:

- `ChatMessageReceived` with `ChatMessage` payload.

Optional later: `UserJoined`, `UserLeft`, `StreamStarted`, `StreamStopped`.

## WebSocket wire format (overlay)

Endpoint: `GET /ws` (upgrade).

Example message:

```json
{
  "type": "message",
  "platform": "twitch",
  "user": "Commander",
  "message": "Hello"
}
```

Extend with `display_name`, `avatar_url`, `badges` when available — keep backward-compatible optional fields.

## Platforms

| Phase | Platforms |
|-------|-----------|
| MVP | Twitch (IRC or EventSub — document choice in code/comments) |
| Stage 2 | YouTube Live Chat API + OAuth |
| Later | VK Live, Kick, Trovo |

## Config and data

- Operator settings: `config.json` (path configurable; default beside executable or user data dir). Persist OAuth tokens and channel settings securely on disk; never log secrets.
- Viewer identities, merges, and stats: planned local SQLite **beside** the config file. Do not migrate `config.json` into SQLite.
- Example config keys: `server_port`, `twitch.enabled`, `twitch.channel`, `youtube.enabled`.
- Chat commands are operator-defined in admin (phase 6b); there is no built-in command pack.

## OBS overlay requirements

- Transparent background for Browser Source.
- Cap visible messages; smooth appear; configurable TTL.
- Auto-scroll; tolerate WebSocket reconnect (client-side backoff).
- On-stream **themes** are a shared visual language for chat and leaderboard (see [obs-overlay-themes](../obs-overlay-themes/SKILL.md)). Dock stays operator-only and unthemed.

## Admin and dock UI (CommRelay)

Start each operator workflow in the application. List the app navigation path,
current state, decision context, action, confirmation and recovery with OBS
closed. The OBS messages dock is optional and may mirror a subset of urgent
actions. Never introduce a dock-only action. For each shortcut, test the same
preconditions, effects and conflict handling from both surfaces, including
switching surfaces mid-operation. See the [inventory](../../../docs/research/operator-controls.md).

The admin is React/TypeScript under `web/admin/src/`; OBS surfaces and dock
remain static HTML/CSS/JS. Before changing admin pages, settings, forms or dialogs,
read the project-owned [admin UI skill](../comm-relay-admin-ui/SKILL.md).
It defines shared components, styling contracts and rendered comparison checks,
including experimental features. React uses `useLocale()` from
`web/admin/src/app/locale.tsx`; the static surfaces use `web/shared/i18n.js`.

Hub skills state generic rules; this repo documents concrete paths:

- **i18n:** `web/shared/i18n.js` (`t()`, `data-i18n`, `data-i18n-aria-label`, `data-i18n-title`); catalogs in `web/shared/locales/en.js` and `ru.js`; run `npm run test:i18n` for parity.
- **Tooltips:** wrap the control in `has-tooltip`, child `<span class="ui-tooltip" role="tooltip" data-i18n="…">`; styles in `web/shared/tooltip.css` (import from admin `styles.css`). Required for icon-only controls **and** jargon / non-obvious labeled actions (e.g. **New stream**, **Rich chat**). Put the visible label in its own `<span data-i18n>` so locale apply does not wipe the tooltip. Required by [ux-form-practices](../ux-form-practices/SKILL.md).

## Reliability

- Graceful shutdown: cancel context, drain WebSocket broadcast, stop connectors.
- Per-connector reconnect with backoff; log connect/disconnect at Info, failures at Error.
- In-process message delivery should not drop messages on a single slow consumer without an explicit bounded buffer policy (document buffer size).

## Non-goals (MVP)

- BTTV/FFZ/7TV (stage 4 in concept).
- Plugin system (research only until post-MVP).

## Open research (from concept)

When touching architecture, consider documenting decisions for:

1. Twitch IRC vs EventSub.
2. Plugin boundary for new platforms.

Settled: YouTube OAuth via admin Connect + system browser; VK via public live WebSocket; emoji via provider cache; JSON for operator settings and SQLite for viewers/stats (`docs/roadmap.md`).

## Desktop web shell (Wails)

Generic rules: [web-static-frontend](../web-static-frontend/SKILL.md) (packaged shell + ESLint reference). CommRelay wiring:

| Concern | Location |
|--------|----------|
| ESLint guards (no `alert`/`confirm`/`prompt` in admin/dock; blob save only via shared module) | `eslint.config.js` |
| Shared save (Wails `DesktopAPI` + browser `<a download>` fallback) | `web/shared/desktop-save.js` |
| Recap PNG export entry | `web/admin/js/recap-share-image.js` → `saveBlobWithDialog` |
| Native save dialog + PNG write | `internal/desktopbridge`, `DesktopAPI.SavePNGFile` in `cmd/comm-relay-desktop/main_wails.go` |
| Loopback IPC after admin navigation | `BindingsAllowedOrigins: "http://127.0.0.1:*,http://localhost:*"` in `main_wails.go` |
| Contract tests | `web/shared/desktop-save.test.js`, `web/admin/js/recap-share-image.test.js` |

New operator file exports: extend `DesktopAPI` / `desktopbridge`, call from `desktop-save.js` (or a sibling helper), update contract tests — do not add `URL.createObjectURL` in feature modules.

## Related skills

- Layout: [backend-structure](../backend-structure/SKILL.md)
- Go implementation: [comm-relay-backend-golang](../comm-relay-backend-golang/SKILL.md)
- HTTP/WS: [api-conventions](../api-conventions/SKILL.md)
- React admin UI: [comm-relay-admin-ui](../comm-relay-admin-ui/SKILL.md)
- Static UI: [web-static-frontend](../web-static-frontend/SKILL.md)
