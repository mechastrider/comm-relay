## Decisions
Compare local settings against their edit baseline before applying to fresh config. Use conditional writes for the GET/POST race. Keep the existing router and reconcile browser hash entries with it. Coordinate validation focus after modal teardown. Anchor filtered edits by ID and handle compact panes using actual space. Keep all dock actions and decisions visible.

## Risks
Test concurrent clients, history direction, native WebView and nested frames. Never send secrets in version headers. Keep existing clients compatible.
