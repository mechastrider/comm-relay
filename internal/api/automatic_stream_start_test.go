package api

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/recap"
)

func TestViewerIngest_StartOnFirstActivityOfNewStatsDay(t *testing.T) {
	db, cfg := testViewerStore(t), testConfigStore(t)
	require.True(t, cfg.Snapshot().AutoStartStream)
	v := NewViewerIngest(db, cfg, nil, nil, nil, nil, nil)
	controller := recap.NewController(nil)
	v.SetRecapController(controller)
	boundary := time.Date(2026, 12, 8, 6, 0, 0, 0, time.Local)
	require.NoError(t, db.StartNamedSession(boundary.Add(-time.Hour), "Evening"))
	current := func() string {
		id, err := db.CurrentSessionID()
		require.NoError(t, err)
		return id
	}
	evening := current()
	controller.Show(nil)
	msg := bus.ChatMessage{Platform: "twitch", UserID: "viewer", Message: "hello", Timestamp: boundary.Add(-time.Second)}
	v.handleMessage(t.Context(), msg)
	require.Equal(t, evening, current())
	require.True(t, controller.Current().Visible)

	msg.Timestamp = boundary.UTC()
	msg.Badges = []string{"bot/1"}
	v.handleMessage(t.Context(), msg)
	require.Equal(t, evening, current())
	msg.Badges = nil
	v.handleMessage(t.Context(), msg)
	morning := current()
	require.NotEqual(t, evening, morning)
	require.False(t, controller.Current().Visible)
	session, err := db.GetSession(morning, false)
	require.NoError(t, err)
	require.Len(t, session.Ranking, 1)
	require.Equal(t, 1, session.Ranking[0].MessageCount)
	v.handleMessage(t.Context(), msg)
	require.Equal(t, morning, current())

	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AutoStartStream = false; return nil }))
	msg.Timestamp = boundary.AddDate(0, 0, 3)
	v.handleMessage(t.Context(), msg)
	require.Equal(t, morning, current())
}
