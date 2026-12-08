package aimessage

import (
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/mechastrider/comm-relay/internal/config"
)

var keywordToken = regexp.MustCompile(`[\p{L}\p{N}]+`)

// KeywordMatch identifies the selected rule and the words found in the source.
type KeywordMatch struct {
	RuleID string   `json:"rule_id"`
	Words  []string `json:"words"`
}

func normalized(word string) string { return strings.ReplaceAll(strings.ToLower(word), "ё", "е") }

// MatchKeywords prefers exact matches in operator order. Tied fuzzy rules stay silent.
func MatchKeywords(text string, rules []config.KeywordRule) KeywordMatch {
	if strings.HasPrefix(strings.TrimSpace(text), "!") {
		return KeywordMatch{}
	}
	words := keywordToken.FindAllString(text, -1)
	tokens := make([]string, len(words))
	for i, w := range words {
		tokens[i] = normalized(w)
	}
	var fuzzy KeywordMatch
	count := 0
	for _, rule := range rules {
		if !rule.Enabled {
			continue
		}
		match := KeywordMatch{RuleID: rule.ID}
		approximate := false
		for _, group := range rule.Groups {
			start, end, cost := matchGroup(tokens, group, rule.AllowTypo)
			if cost > 1 {
				match.RuleID = ""
				break
			}
			approximate = approximate || cost == 1
			match.Words = append(match.Words, strings.Join(words[start:end], " "))
		}
		if match.RuleID == "" {
			continue
		}
		if !approximate {
			return match
		}
		count++
		fuzzy = match
	}
	if count == 1 {
		return fuzzy
	}
	return KeywordMatch{}
}

func matchGroup(words, phrases []string, fuzzy bool) (start, end, best int) {
	best = 2
	for _, phrase := range phrases {
		p := keywordToken.FindAllString(normalized(phrase), -1)
		if len(p) == 0 {
			continue
		}
		for i := 0; i+len(p) <= len(words); i++ {
			cost := 0
			for j, w := range p {
				if w == words[i+j] {
					continue
				}
				if cost != 0 || !fuzzy || utf8.RuneCountInString(w) < 5 || !oneEdit([]rune(w), []rune(words[i+j])) {
					cost = 2
					break
				}
				cost++
			}
			if cost < best {
				start, end, best = i, i+len(p), cost
			}
			if best == 0 {
				return
			}
		}
	}
	return
}

func oneEdit(a, b []rune) bool {
	if len(a) > len(b) {
		a, b = b, a
	}
	if len(b)-len(a) > 1 {
		return false
	}
	for i := range a {
		if a[i] == b[i] {
			continue
		}
		if len(a) != len(b) {
			return slices.Equal(a[i:], b[i+1:])
		}
		if slices.Equal(a[i+1:], b[i+1:]) {
			return true
		}
		return i+1 < len(a) && a[i] == b[i+1] && a[i+1] == b[i] && slices.Equal(a[i+2:], b[i+2:])
	}
	return true
}

func keywordCatalog(chars []config.AICharacter, ids []string) []config.AICharacter {
	if len(ids) == 0 {
		return chars
	}
	chars = slices.Clone(chars)
	for i, ch := range chars {
		chars[i].Images = nil
		for _, im := range ch.Images {
			if slices.Contains(ids, im.ID) {
				chars[i].Images = append(chars[i].Images, im)
			}
		}
	}
	return chars
}
