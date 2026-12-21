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

// ChatLine contains the public chat fields needed to understand one message.
type ChatLine struct {
	Platform string `json:"platform,omitempty"`
	Author   string `json:"author"`
	Text     string `json:"text"`
}

// ChatContext contains an exact quote or an excerpt from the live chat.
type ChatContext struct {
	Quote  *ChatLine  `json:"quote,omitempty"`
	Recent []ChatLine `json:"recent,omitempty"`
}

// Dialogue records context selected for one addressed reply.
type Dialogue struct {
	InScene         bool           `json:"in_scene,omitempty"`
	Scene           map[string]any `json:"-"`
	Streamer        bool           `json:"streamer,omitempty"`
	StreamerRole    string         `json:"streamer_role,omitempty"`
	Relationship    string         `json:"relationship,omitempty"`
	References      []Reference    `json:"references,omitempty"`
	History         []Exchange     `json:"history"`
	Role            string         `json:"role"`
	Stream          string         `json:"stream"`
	EstimatedTokens int            `json:"estimated_tokens"`
	Omitted         int            `json:"omitted"`
	Chat            ChatContext    `json:"chat,omitzero"`
}

func (s *Service) dialogueLocked(job *Job, c config.AIMessages) *Dialogue {
	d := &Dialogue{Stream: c.StreamContext, History: []Exchange{}}
	for _, ch := range c.Characters {
		if ch.ID == job.TargetID {
			d.Role = ch.Description
			if job.Streamer && ch.External != nil {
				d.Streamer = true
				d.StreamerRole = c.External.Role
				d.Relationship = ch.External.Relationship
			}
			break
		}
	}
	if _, ok := s.show.scene.Cast[job.TargetID]; ok && s.show.Phase == "discussion" {
		d.InScene = true
		d.References = selectReferences(job.OriginalText, c, nil)
		return d
	}
	var prior []*Job
	for _, j := range s.jobs {
		if (j.Dialogue == nil || !j.Dialogue.InScene) && j.Kind == "character_reply" && job.SessionID != "" && j.SessionID == job.SessionID && j.TargetID == job.TargetID && j.Streamer == job.Streamer && j.ViewerID == job.ViewerID && j.State == "dispatched" && j.Prepared != nil {
			prior = append(prior, j)
		}
	}
	sort.Slice(prior, func(i, j int) bool {
		if prior[i].UpdatedAt.Equal(prior[j].UpdatedAt) {
			return prior[i].ID > prior[j].ID
		}
		return prior[i].UpdatedAt.After(prior[j].UpdatedAt)
	})
	var previous []Reference
	if job.ViewerID != "" && c.ChatContext.DialoguePairs > 0 && len(prior) > 0 && prior[0].Dialogue != nil && followsTopic(job.OriginalText) {
		previous = prior[0].Dialogue.References
	}
	d.References = selectReferences(job.OriginalText, c, previous)
	// Approximate multilingual token usage with two UTF-8 bytes per token.
	remaining := c.ChatContext.DialogueBytes
	for _, j := range prior {
		size := len(j.OriginalText) + len(j.Prepared.DisplayText) + 32
		if len(d.History) >= c.ChatContext.DialoguePairs || size > remaining {
			break
		}
		remaining -= size
		d.History = append(d.History, Exchange{j.OriginalText, j.Prepared.DisplayText})
	}
	slices.Reverse(d.History)
	d.EstimatedTokens = (c.ChatContext.DialogueBytes - remaining + 1) / 2
	d.Omitted = len(prior) - len(d.History)
	return d
}
