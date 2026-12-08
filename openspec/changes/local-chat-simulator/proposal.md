## Why

Operators need to exercise commands, viewer identity, messages and rewards offline in the same binary they use on stream.

## What Changes

Add an opt-in launch mode with a dedicated local listener and persistent child profile. A browser page submits messages from fixed viewers into the ordinary chat pipeline. The desktop launcher opens the page, and the server logs its URL.

## Capabilities

- New: `local-chat-simulator`, manual end-to-end testing with local viewer identities.

## Impact

Both launchers, bootstrap, local HTTP routes and packaged web assets change. No new release product or portable content format is required.
