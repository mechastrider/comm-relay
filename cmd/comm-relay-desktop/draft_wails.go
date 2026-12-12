//go:build wails

package main

import "context"

// SetDraftPending receives only the pending bit from the admin frame.
func (api *DesktopAPI) SetDraftPending(pending bool) {
	api.app.draft.Store(pending)
}

// Veto the original window close before prompting. The shell requests a new
// close only after an explicit discard, so normal window persistence still runs.
func (a *desktopApp) preventDraftLoss(ctx context.Context, exec func(context.Context, string)) bool {
	if !a.draft.Load() {
		return false
	}
	exec(ctx, "window.requestDraftClose()")
	return true
}
