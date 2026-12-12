//go:build wails

package main

import (
	"context"
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

func TestClose_WhenDraftPending_RequiresExplicitConfirmation(t *testing.T) {
	app := &desktopApp{}
	api := &DesktopAPI{app: app}
	api.SetDraftPending(true, true)
	answer := "No"
	calls := 0
	ask := func(_ context.Context, opts runtime.MessageDialogOptions) (string, error) {
		calls++
		require.Equal(t, "No", opts.DefaultButton)
		require.Contains(t, opts.Message, "unsaved")
		return answer, nil
	}
	require.True(t, app.preventDraftLoss(t.Context(), ask))
	answer = "Yes"
	require.False(t, app.preventDraftLoss(t.Context(), ask))
	api.SetDraftPending(false, true)
	require.False(t, app.preventDraftLoss(t.Context(), ask))
	require.Equal(t, 2, calls)
}
