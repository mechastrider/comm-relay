package status

import (
	"fmt"
	"strings"
	"time"
)

// RetryDetail builds an operator-facing explanation for a connector that is
// waiting to retry. The reason must not contain secrets. A zero attempt omits
// the attempt number.
func RetryDetail(reason string, attempt int, wait time.Duration) string {
	reason = strings.TrimSpace(strings.TrimRight(reason, "."))
	if reason == "" {
		reason = "Connection lost"
	}
	if wait < time.Second {
		wait = time.Second
	}
	wait = wait.Round(time.Second)

	if attempt > 0 {
		return fmt.Sprintf("%s. Retrying in %s (attempt %d).", reason, wait, attempt)
	}
	return fmt.Sprintf("%s. Retrying in %s.", reason, wait)
}
