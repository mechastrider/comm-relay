package status

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestRetryDetail(t *testing.T) {
	t.Parallel()

	require.Equal(t,
		"VK Live chat token unavailable. Retrying in 8s (attempt 4).",
		RetryDetail("VK Live chat token unavailable", 4, 8*time.Second),
	)
	require.Equal(t,
		"Connection lost. Retrying in 1s.",
		RetryDetail("  ", 0, 0),
	)
	require.Equal(t,
		"GoodGame chat connection lost. Retrying in 1s.",
		RetryDetail("GoodGame chat connection lost.", 0, 500*time.Millisecond),
	)
}
