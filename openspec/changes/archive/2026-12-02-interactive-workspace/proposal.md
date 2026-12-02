# Proposal

## Why

Use the current dock URL and embed the shared compact queue view. Load it on demand and dispose it on close. Server-side section saves merge against the current configuration under the configuration lock.

## What Changes

Queue and history is the landing tab. Speech owns moderation, cooldowns and voice eligibility. The provider form owns connection tests. The dock preserves inline review and exposes queued decisions behind a counter.

## Capabilities

- Modified: `admin-and-dock`.
