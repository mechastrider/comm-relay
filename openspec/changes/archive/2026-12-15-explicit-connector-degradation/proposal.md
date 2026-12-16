## Why

VK Live is read through public web endpoints that VK does not document as an integration API. Any connector source can change, and the connector can then sit in `reconnecting` with an empty detail, or stay `connected` while silently dropping every chat frame. The operator sees no actionable reason.

## What Changes

- Reconnect waits keep an operator-facing reason, the retry delay and the attempt number in the connector status detail.
- VK distinguishes a missing WebSocket token, a rejected WebSocket connection and a generic session failure.
- VK classifies incoming WebSocket frames. Consecutive unrecognized payloads raise a visible status warning instead of a silent skip.
- YouTube API setup help includes a copyable local callback and approved Google Cloud links.
- The platform status pill exposes the current detail and last error as a tooltip.
- README documents the product limits: read-only ingest, local-only operation, public-chat requirements and platform source risks.

## Capabilities

### Modified Capabilities

- `admin-and-dock`: localized expandable help explains platform limits in Settings and local operation in About.
- `platform-connectors`: connector degradation is explicit in status, and VK event-format drift is observable.

## Impact

No database, configuration or portable-content changes. Operators see more specific status text in Diagnostics and a tooltip on platform pills. Settings and About explain platform and local access limits. The VK public endpoint contract is unchanged.
