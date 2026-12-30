package aimessage

import (
	"context"
	"io"
	"time"

	"github.com/muonsoft/clog"

	"github.com/mechastrider/comm-relay/internal/config"
)

// liveSpeech exposes only complete MPEG-1 Layer III frames from mp3_44100_128.
// Published prefixes are immutable. Slow readers never block the producer.
type liveSpeech struct {
	data    []byte
	changed chan struct{}
	frames  int
	offset  int
	started bool
	capped  bool
}

func (l *liveSpeech) scan(data []byte, limit int) (bool, error) {
	if l.offset == 0 && len(data) >= 3 && string(data[:3]) == "ID3" {
		if len(data) < 10 {
			return false, nil
		}
		l.offset = 10 + int(data[6]&127)<<21 + int(data[7]&127)<<14 + int(data[8]&127)<<7 + int(data[9]&127)
	}
	for len(data) >= l.offset+4 {
		b := data[l.offset:]
		if b[0] != 255 || b[1]&0xfe != 0xfa || b[2]&0xfc != 0x90 {
			return false, &ProviderError{Code: "audio_duration"}
		}
		size := 417 + int((b[2]>>1)&1)
		if len(b) < size {
			break
		}
		if (l.frames+1)*1152 > limit*44100 {
			return true, nil
		}
		l.offset += size
		l.frames++
	}
	return false, nil
}

// StreamSpeech returns a reader function only while the matching asset is growing.
func (s *Service) StreamSpeech(name string) func(context.Context, io.Writer, func() error) error {
	s.mu.Lock()
	l := s.streams[name]
	s.mu.Unlock()
	if l == nil {
		return nil
	}
	return func(ctx context.Context, w io.Writer, flush func() error) error {
		offset := 0
		for {
			s.mu.Lock()
			data, changed := l.data, l.changed
			s.mu.Unlock()
			if len(data) > offset {
				if _, err := w.Write(data[offset:]); err != nil {
					return err
				}
				if err := flush(); err != nil {
					return err
				}
				offset = len(data)
			}
			if changed == nil {
				return nil
			}
			select {
			case <-changed:
			case <-ctx.Done():
				return ctx.Err()
			}
		}
	}
}

func (l *liveSpeech) buffered(ms int) bool {
	if ms == 0 {
		ms = 250
	}
	return l.frames*1152*1000 >= ms*44100
}

func (s *Service) beginSpeech(ctx context.Context, j Job, c config.AIMessages, p Presentation, run *speechRun) *liveSpeech {
	l := &liveSpeech{}
	if c.TTS.SpeechMode == "" || c.TTS.WaitForComplete || j.Reaction == "level_up" {
		return l
	}
	run.progress = func(data []byte) error {
		capped, err := l.scan(data, c.Limits.AudioMaxSeconds)
		if err != nil {
			return err
		}
		if l.frames == 0 || (!capped && !l.buffered(c.TTS.BufferMS)) {
			return nil
		}
		var publish func()
		defer func() {
			if publish != nil {
				publish()
			}
		}()
		s.mu.Lock()
		defer s.mu.Unlock()
		if !l.started {
			s.syncLocked(ctx)
		}
		current := s.jobs[j.ID]
		if ctx.Err() != nil || current == nil || current.ConfigRevision != s.revision || !s.now().Before(current.ExpiresAt) {
			return context.Canceled
		}
		if !l.started {
			if current.State != "synthesizing" {
				return context.Canceled
			}
			s.updateVoiceLocked()
			if s.voice.playing.id != "" || s.paused != "" || s.voice.holding && !current.Streamer {
				return nil
			}
			for _, other := range s.jobs {
				if other.State == "ready" && (!s.voice.holding || other.Streamer) && earlier(other, current, c.Dialogue.Disabled) {
					return nil
				}
			}
			check, e := s.presentation(c, *current.Prepared)
			if e != nil || check != p {
				return &ProviderError{Code: "catalog_changed"}
			}
			if s.streams == nil {
				s.streams = make(map[string]*liveSpeech)
			}
			current.Presentation = p
			current.AudioAsset = "ai_" + j.ID + ".mp3"
			current.AudioDurationMS = c.Limits.AudioMaxSeconds * 1000
			current.UpdatedAt = s.now()
			s.streams[current.AudioAsset] = l
			publish = s.dispatchLocked(ctx, current)
			if current.State != "dispatched" {
				delete(s.streams, current.AudioAsset)
				return context.Canceled
			}
			l.started = true
		}
		l.data = data[:l.offset]
		if l.changed != nil {
			close(l.changed)
		}
		l.changed = make(chan struct{})
		if capped {
			l.capped = true
			return &ProviderError{Code: "audio_duration"}
		}
		return nil
	}
	return l
}

func (s *Service) endSpeech(ctx context.Context, id string, l *liveSpeech, run *speechRun, elapsed time.Duration, err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if l.started {
		delete(s.streams, "ai_"+id+".mp3")
		close(l.changed)
		l.changed = nil
	}
	j := s.jobs[id]
	if j == nil {
		return
	}
	if j.StageTimings == nil {
		j.StageTimings = map[string]int64{}
	}
	for key, value := range run.metrics() {
		j.StageTimings[key] = value
	}
	j.StageTimings["synthesize"] = elapsed.Milliseconds()
	if !l.started {
		return
	}
	j.AudioDurationMS = l.frames * 1152000 / 44100
	p := &s.voice.playing
	if err != nil {
		s.emit(map[string]any{"type": "ai_message_cancel", "job_ids": []string{id}})
		if p.id == id {
			s.finishPlaybackLocked(false)
		}
		if ctx.Err() != nil {
			j.State = "canceled"
			j.ErrorCode = "canceled_or_timeout"
		} else {
			// The failure path records the provider error at its original stage.
			j.State = "synthesizing"
		}
	} else if p.id == id && len(p.awaiting) == 0 {
		p.ends = s.now().Add(time.Duration(j.AudioDurationMS) * time.Millisecond)
	}
	if err == nil {
		clog.Debug(ctx, "AI speech stream completed", "job_id", id, "frames", l.frames)
	}
}
