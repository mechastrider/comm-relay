## Platform contract

GET /api/scenes/status adds outstanding, reviews, playback, transition and transition_failed. POST /api/scenes/control takes mode wait, cancel or back with the live revision. A transition that would silently discard work conflicts. Only the server commits the pending action.
