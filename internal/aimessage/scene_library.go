package aimessage

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"time"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
)

// SceneLibrary carries an optimistic revision and current recording availability.
type SceneLibrary struct {
	EditRevision  string             `json:"edit_revision,omitempty"`
	MergeRevision string             `json:"merge_revision,omitempty"`
	Episodes      []config.Episode   `json:"episodes"`
	Policy        config.ScenePolicy `json:"policy"`
	Revision      string             `json:"revision"`
	Ready         map[string]bool    `json:"ready,omitempty"`
}

func fingerprint(v any) string {
	data, _ := json.Marshal(v)
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func library(c config.AIMessages) SceneLibrary {
	l := SceneLibrary{Episodes: c.Episodes, Policy: c.ScenePolicy}
	l.Revision = fingerprint(l)
	authored := l
	authored.Revision = ""
	authored.Episodes = (config.AIMessages{Episodes: c.Episodes}).Clone().Episodes
	for _, e := range authored.Episodes {
		for _, sc := range e.Scenes {
			for i := range sc.Cues {
				sc.Cues[i].Audio, sc.Cues[i].Take = "", ""
			}
		}
	}
	l.EditRevision = fingerprint(authored)
	slices.SortStableFunc(l.Episodes, func(a, b config.Episode) int {
		if a.Order < b.Order {
			return -1
		}
		if a.Order > b.Order {
			return 1
		}
		return 0
	})
	return l
}

// SceneLibrary returns the ordered authoring snapshot.
func (s *Service) SceneLibrary() SceneLibrary {
	c := s.cfg.Snapshot().AIMessages
	l := library(c)
	l.Ready = map[string]bool{}
	for _, e := range l.Episodes {
		for _, sc := range e.Scenes {
			for _, q := range sc.Cues {
				if q.Kind == "line" {
					t, err := s.sceneTake(c, q)
					l.Ready[q.ID] = err == nil && t.signature == q.Take && q.Audio != "" && overlayassets.FileExists(s.dir, q.Audio)
				}
			}
		}
	}
	return l
}

// SaveScenes commits a validated draft if the library is still current.
func (s *Service) SaveScenes(l SceneLibrary) error {
	err := s.cfg.Mutate(func(c *config.Config) error {
		current := library(c.AIMessages)
		if l.MergeRevision != "" && current.EditRevision == l.MergeRevision {
			// Preserve completed takes even if a draft was opened before generation.
			media := map[string]config.Cue{}
			for _, e := range current.Episodes {
				for _, sc := range e.Scenes {
					for _, q := range sc.Cues {
						if q.Kind == "line" {
							media[q.ID] = q
						}
					}
				}
			}
			for _, e := range l.Episodes {
				for _, sc := range e.Scenes {
					for i, q := range sc.Cues {
						if old, ok := media[q.ID]; ok && q.Kind == "line" {
							sc.Cues[i].Audio, sc.Cues[i].Take = old.Audio, old.Take
						}
					}
				}
			}
		} else if current.Revision != l.Revision {
			return ErrConflict
		}
		for i := range l.Episodes {
			l.Episodes[i].Order = i
		}
		c.AIMessages.Episodes = l.Episodes
		c.AIMessages.ScenePolicy = l.Policy
		if !c.AIMessages.ValidEpisodes() {
			return ErrInvalid
		}
		return nil
	})
	if err == nil {
		s.invalidateRecordings()
	}
	return err
}

type take struct {
	presentation              Presentation
	name, delivery, signature string
	duration                  time.Duration
}

func (s *Service) sceneTake(c config.AIMessages, q config.Cue) (take, error) {
	for _, ch := range c.Characters {
		if ch.ID != q.Character {
			continue
		}
		for _, im := range ch.Images {
			if im.ID != q.Image {
				continue
			}
			p, err := s.resolve(ch, im)
			if err != nil {
				return take{}, err
			}
			delivery := im.Delivery
			if delivery == "" {
				delivery = ch.DefaultDelivery
			}
			return take{presentation: p, name: ch.Label, delivery: delivery, signature: fingerprint([]string{ch.ID, im.ID, q.Text, p.VoiceID, delivery})}, nil
		}
	}
	return take{}, ErrInvalid
}

func findLine(c config.AIMessages, id string) *config.Cue {
	for _, e := range c.Episodes {
		for _, sc := range e.Scenes {
			for i, q := range sc.Cues {
				if q.ID == id && q.Kind == "line" {
					return &sc.Cues[i]
				}
			}
		}
	}
	return nil
}

// GenerateTake bypasses language generation. Only the literal authored line goes to speech.
func (s *Service) GenerateTake(ctx context.Context, id, revision string) error {
	cfg := s.cfg.Snapshot()
	c := cfg.AIMessages
	q := findLine(c, id)
	if q == nil || !validText(q.Text, c.Limits.SpeechMaxChars) {
		return ErrInvalid
	}
	if library(c).Revision != revision {
		return ErrConflict
	}
	t, err := s.sceneTake(c, *q)
	if err != nil {
		return err
	}
	ctx, release, err := s.reservePreview(ctx, configRevision(cfg))
	if err != nil {
		return err
	}
	defer release()
	return s.recordTake(ctx, c, *q, t, func(next config.Config) bool {
		return library(next.AIMessages).Revision == revision && configRevision(next) == configRevision(cfg)
	})
}

func (s *Service) recordTake(ctx context.Context, c config.AIMessages, q config.Cue, t take, valid func(config.Config) bool) error {
	audio, err := s.speech.Synthesize(ctx, c, Prepared{Segments: []Segment{{Text: q.Text, Delivery: t.delivery}}}, t.presentation.VoiceID)
	if err != nil {
		return err
	}
	seconds, err := overlayassets.AudioDurationSeconds(audio)
	if err != nil || seconds <= 0 || seconds > float64(c.Limits.AudioMaxSeconds) || len(audio) > overlayassets.MaxAlertSoundBytes {
		return ErrInvalid
	}
	name, err := overlayassets.Save(s.dir, overlayassets.KindSceneSound, audio)
	if err != nil {
		return errors.Errorf("save scene recording: %w", err)
	}
	err = s.cfg.Mutate(func(next *config.Config) error {
		if ctx.Err() != nil || !valid(*next) {
			return ErrConflict
		}
		line := findLine(next.AIMessages, q.ID)
		if line == nil {
			return ErrConflict
		}
		line.Audio, line.Take = name, t.signature
		return nil
	})
	if err != nil {
		// Only this attempt owns the new random asset. Leave the prior take intact.
		if cleanupErr := overlayassets.Delete(s.dir, name); cleanupErr != nil {
			clog.Errorf(ctx, "remove uncommitted scene audio: %w", cleanupErr)
		}
	}
	return err
}

func (s *Service) loadTake(c config.AIMessages, q config.Cue) (take, error) {
	t, err := s.sceneTake(c, q)
	if err != nil || q.Take != t.signature || !config.ValidOverlayAssetName(q.Audio) {
		return take{}, ErrInvalid
	}
	f, err := os.Open(filepath.Join(s.dir, q.Audio))
	if err != nil {
		return take{}, ErrInvalid
	}
	defer func() { _ = f.Close() }()
	data, err := overlayassets.ReadLimited(f, overlayassets.MaxAlertSoundBytes)
	if err != nil {
		return take{}, ErrInvalid
	}
	seconds, err := overlayassets.AudioDurationSeconds(data)
	if err != nil || seconds <= 0 || seconds > 600 {
		return take{}, ErrInvalid
	}
	t.duration = time.Duration(seconds * float64(time.Second))
	return t, nil
}
