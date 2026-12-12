//go:build wails

package main

import (
	"context"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestClose_WhenDraftPending_RequiresExplicitConfirmation(t *testing.T) {
	app := &desktopApp{}
	api := &DesktopAPI{app: app}
	calls := 0
	exec := func(_ context.Context, script string) {
		calls++
		require.Equal(t, "window.requestDraftClose()", script)
	}
	require.False(t, app.preventDraftLoss(t.Context(), exec))
	api.SetDraftPending(true)
	require.True(t, app.preventDraftLoss(t.Context(), exec))
	require.True(t, app.preventDraftLoss(t.Context(), exec))
	api.SetDraftPending(false)
	require.False(t, app.preventDraftLoss(t.Context(), exec))
	require.Equal(t, 2, calls)
}
