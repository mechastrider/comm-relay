## Why

Operators need to exercise commands, viewer identity, messages and rewards offline in the same binary they use on stream.

## What Changes

Add -simulate to reuse the existing local OBS URLs while isolating activity in a persistent child profile. Refresh settings and content from the ordinary profile on launch. Desktop opens the test chat and the server logs its URL.

## Capabilities

- New: `local-chat-simulator`, manual end-to-end testing with local viewer identities.

## Impact

Both launchers, bootstrap, local HTTP routes and packaged web assets change. No new release product or portable content format is required.
