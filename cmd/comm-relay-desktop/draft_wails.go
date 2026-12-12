//go:build wails

package main

import (
	"context"

	"github.com/muonsoft/clog"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type draftState struct {
	english bool
}

// SetDraftPending receives only state and language from the admin frame.
func (api *DesktopAPI) SetDraftPending(pending, english bool) {
	if pending {
		api.app.draft.Store(&draftState{english: english})
	} else {
		api.app.draft.Store(nil)
	}
}

func (a *desktopApp) preventDraftLoss(ctx context.Context, ask func(context.Context, runtime.MessageDialogOptions) (string, error)) bool {
	state := a.draft.Load()
	if state == nil {
		return false
	}
	message := "В приложении есть несохранённые изменения или незавершённое действие. Закрыть CommRelay и потерять изменения?"
	if state.english {
		message = "There are unsaved changes or an action in progress. Close CommRelay and lose changes?"
	}
	answer, err := ask(ctx, runtime.MessageDialogOptions{
		Type: runtime.QuestionDialog, Title: "CommRelay", Message: message,
		Buttons: []string{"Yes", "No"}, DefaultButton: "No", CancelButton: "No",
	})
	if err != nil {
		clog.Errorf(ctx, "confirm desktop close: %w", err)
		return true
	}
	return answer != "Yes"
}
