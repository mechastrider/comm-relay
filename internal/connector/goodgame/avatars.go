package goodgame

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"
)

const avatarPath = "/files/avatars/"

var avatarFilename = regexp.MustCompile(`^[[:alnum:]_-]+\.[[:alnum:]]+$`)

type roomViewer struct {
	ID     json.Number `json:"id"`
	Avatar string      `json:"avatar"`
}

type avatarEntry struct {
	url     string
	expires time.Time
}

type avatarDirectory struct {
	mu      sync.Mutex
	entries map[string]avatarEntry
	pending map[string]bool
	work    sync.WaitGroup
}

func newAvatarDirectory() *avatarDirectory {
	return &avatarDirectory{entries: make(map[string]avatarEntry), pending: make(map[string]bool)}
}

// put is called under the directory lock.
func (d *avatarDirectory) put(id, url string, ttl time.Duration) {
	if _, exists := d.entries[id]; !exists && len(d.entries) >= 4096 {
		for key := range d.entries {
			delete(d.entries, key)
			break
		}
	}
	d.entries[id] = avatarEntry{url, time.Now().Add(ttl)}
}

func (d *avatarDirectory) remember(viewer roomViewer) {
	if id, err := viewer.ID.Int64(); err != nil || id <= 0 || !avatarFilename.MatchString(viewer.Avatar) {
		return
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	d.put(viewer.ID.String(), "https://goodgame.ru"+avatarPath+"av_"+viewer.Avatar, time.Hour)
}

func (d *avatarDirectory) lookup(ctx context.Context, c client, id string) string {
	d.mu.Lock()
	defer d.mu.Unlock()
	if entry, ok := d.entries[id]; ok && time.Now().Before(entry.expires) {
		return entry.url
	}
	if n, err := strconv.ParseUint(id, 10, 63); err != nil || n == 0 || d.pending[id] || len(d.pending) >= 4 {
		return ""
	}
	delete(d.entries, id)
	d.pending[id] = true
	d.work.Go(func() {
		url, err := c.profileAvatar(ctx, id)
		ttl := time.Hour
		if err != nil {
			ttl = time.Minute
			clog.Debug(ctx, "GoodGame avatar lookup failed", slog.String("user_id", id), slog.Any("error", err))
		}
		d.mu.Lock()
		defer d.mu.Unlock()
		delete(d.pending, id)
		// Prefer room metadata received while the profile request was in flight.
		if _, known := d.entries[id]; !known {
			d.put(id, url, ttl)
		}
	})
	return ""
}

func (c client) profileAvatar(ctx context.Context, id string) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.profileURL+id, nil)
	if err != nil {
		return "", err
	}
	res, err := c.http.Do(req)
	if err != nil {
		return "", err
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return "", errors.Errorf("GoodGame profile returned HTTP %d", res.StatusCode)
	}
	var profile struct {
		User roomViewer `json:"user"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&profile); err != nil {
		return "", err
	}
	filename, ok := strings.CutPrefix(profile.User.Avatar, avatarPath)
	if profile.User.ID.String() != id || !ok || !avatarFilename.MatchString(filename) {
		return "", nil
	}
	return "https://goodgame.ru" + profile.User.Avatar, nil
}
