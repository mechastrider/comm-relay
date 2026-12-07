package aimessage

import (
	"slices"
	"sort"

	"github.com/mechastrider/comm-relay/internal/config"
)

// Exchange is one dispatched viewer question and visible character answer.
type Exchange struct {
	Question string `json:"question"`
	Answer   string `json:"answer"`
}

// Dialogue records context selected for one addressed reply.
type Dialogue struct {
	History         []Exchange `json:"history"`
	Role            string     `json:"role"`
	Stream          string     `json:"stream"`
	EstimatedTokens int        `json:"estimated_tokens"`
	Omitted         int        `json:"omitted"`
}

func (s *Service) dialogueLocked(job *Job, c config.AIMessages) *Dialogue {
	d := &Dialogue{Stream: c.StreamContext, History: []Exchange{}}
	for _, ch := range c.Characters {
		if ch.ID == job.TargetID {
			d.Role = ch.Description
			break
		}
	}
	var prior []*Job
	for _, j := range s.jobs {
		if j.Kind == "character_reply" && job.SessionID != "" && j.SessionID == job.SessionID && j.TargetID == job.TargetID && j.ViewerID == job.ViewerID && j.State == "dispatched" && j.Prepared != nil {
			prior = append(prior, j)
		}
	}
	sort.Slice(prior, func(i, j int) bool {
		if prior[i].UpdatedAt.Equal(prior[j].UpdatedAt) {
			return prior[i].ID > prior[j].ID
		}
		return prior[i].UpdatedAt.After(prior[j].UpdatedAt)
	})
	// Approximate multilingual token usage with two UTF-8 bytes per token.
	remaining := 3000
	for _, j := range prior {
		size := len(j.OriginalText) + len(j.Prepared.DisplayText) + 32
		if len(d.History) == 3 || size > remaining {
			break
		}
		remaining -= size
		d.History = append(d.History, Exchange{j.OriginalText, j.Prepared.DisplayText})
	}
	slices.Reverse(d.History)
	d.EstimatedTokens = (3000 - remaining + 1) / 2
	d.Omitted = len(prior) - len(d.History)
	return d
}
