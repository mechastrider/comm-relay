package aimessage

import (
	"cmp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/mechastrider/comm-relay/internal/config"
)

// Reference is a snapshot of one selected lore article for generation and audit.
type Reference struct {
	ID         string `json:"id"`
	Dictionary string `json:"dictionary"`
	Title      string `json:"title"`
	Text       string `json:"text"`
	Match      string `json:"match,omitempty"`
}

type matchSpan struct {
	start, end int
	cost       int
}

type loreMatch struct {
	Reference
	matchSpan
}

func aliasCost(alias, word string) int {
	if utf8.RuneCountInString(alias) <= 3 {
		if word == alias {
			return 0
		}
		return 2
	}
	a, b := normalized(alias), normalized(word)
	if a == b {
		return 0
	}
	if utf8.RuneCountInString(a) >= 5 && strings.HasPrefix(b, a) {
		switch strings.TrimPrefix(b, a) {
		case "ом", "ем", "ами", "ями", "ах", "ях", "ов", "ев":
			return 1
		}
	}
	if utf8.RuneCountInString(a) >= 5 && oneEdit([]rune(a), []rune(b)) {
		return 1
	}
	return 2
}

func followsTopic(text string) bool {
	words := keywordToken.FindAllString(normalized(text), -1)
	for _, w := range words {
		switch w {
		case "он", "она", "они", "нем", "ним", "них", "ими", "его", "ему", "него", "ее", "ней", "этот", "этом", "it", "its", "that":
			return true
		}
	}
	switch strings.Join(words, " ") {
	case "почему", "а почему", "а зачем", "why", "how so", "а дальше":
		return true
	}
	return false
}

func selectReferences(text string, c config.AIMessages, previous []Reference) []Reference {
	enabled := map[string]string{}
	for _, d := range c.Dictionaries {
		if d.Enabled {
			enabled[d.ID] = d.Name
		}
	}
	if len(enabled) == 0 {
		return nil
	}
	words := keywordToken.FindAllString(text, -1)
	positions := keywordToken.FindAllStringIndex(text, -1)
	var candidates []loreMatch
	for _, a := range c.Articles {
		name, ok := enabled[a.DictionaryID]
		if !ok {
			continue
		}
		ref := Reference{ID: a.ID, Dictionary: name, Title: a.Title, Text: a.Text}
		for _, alias := range append([]string{a.Title}, a.Aliases...) {
			tokens := keywordToken.FindAllString(alias, -1)
			if len(tokens) == 0 {
				continue
			}
			for i := 0; i+len(tokens) <= len(words); i++ {
				cost := 0
				for j, w := range tokens {
					cost += aliasCost(w, words[i+j])
					if cost > 1 {
						break
					}
				}
				if cost <= 1 {
					last := i + len(tokens) - 1
					ref.Match = text[positions[i][0]:positions[last][1]]
					candidates = append(candidates, loreMatch{ref, matchSpan{i, last, cost}})
				}
			}
		}
		for _, p := range previous {
			if p.ID == a.ID {
				ref.Match = ""
				candidates = append(candidates, loreMatch{ref, matchSpan{-1, -1, 2}})
				break
			}
		}
	}
	slices.SortStableFunc(candidates, func(a, b loreMatch) int {
		return cmp.Or(cmp.Compare(a.cost, b.cost), cmp.Compare(b.end-b.start, a.end-a.start), cmp.Compare(a.start, b.start), strings.Compare(a.ID, b.ID))
	})
	var refs []Reference
	seen := map[string]bool{}
	covered := make([]bool, len(words))
	accepted := make(map[matchSpan]bool)
	remaining := 4096
	for _, m := range candidates {
		if m.start >= 0 && !accepted[m.matchSpan] {
			if slices.Contains(covered[m.start:m.end+1], true) {
				continue
			}
			accepted[m.matchSpan] = true
			for i := m.start; i <= m.end; i++ {
				covered[i] = true
			}
		}
		if seen[m.ID] || len(m.Text) > remaining {
			continue
		}
		remaining -= len(m.Text)
		seen[m.ID] = true
		refs = append(refs, m.Reference)
		if len(refs) == 4 {
			break
		}
	}
	return refs
}
