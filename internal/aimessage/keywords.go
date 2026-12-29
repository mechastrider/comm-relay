package aimessage

import (
	"regexp"
	"slices"
	"strings"
	"unicode/utf16"
	"unicode/utf8"

	"github.com/mechastrider/comm-relay/internal/config"
)

var keywordToken = regexp.MustCompile(`[\p{L}\p{N}]+`)

// KeywordCandidate describes one locally eligible rule in operator order.
type KeywordCandidate struct {
	Ranges      [][2]int `json:"ranges,omitempty"`
	RuleID      string   `json:"rule_id"`
	Name        string   `json:"name"`
	Words       []string `json:"words"`
	Approximate bool     `json:"approximate"`
	CharacterID string   `json:"character_id"`
	Instruction string   `json:"instruction"`
	ImageIDs    []string `json:"image_ids"`
}

func normalized(word string) string { return strings.ReplaceAll(strings.ToLower(word), "ё", "е") }

func wholeText(text string) string {
	return strings.TrimSpace(strings.TrimRight(strings.TrimSpace(text), ".!?…"))
}

func wholePhrase(text string) string {
	return strings.Join(strings.Fields(wholeText(text)), " ")
}

func matchesWhole(phrase string, rule config.KeywordRule) bool {
	return phrase != "" && len(rule.Groups) == 1 && slices.ContainsFunc(rule.Groups[0], func(alt string) bool {
		return strings.EqualFold(phrase, wholePhrase(alt))
	})
}

// PriorityKeyword returns the first exclusive rule in operator order.
func PriorityKeyword(text string, rules []config.KeywordRule) *config.KeywordRule {
	var phrase string
	for i := range rules {
		r := &rules[i]
		if !r.Enabled || !r.ExactMatch || !r.PriorityOverNames {
			continue
		}
		if phrase == "" {
			phrase = wholePhrase(text)
			if phrase == "" || strings.HasPrefix(phrase, "!") {
				return nil
			}
		}
		if matchesWhole(phrase, *r) {
			return r
		}
	}
	return nil
}

// MatchKeywords selects a priority rule or keeps all ordinary matching rules.
func MatchKeywords(text string, rules []config.KeywordRule, host string) []KeywordCandidate {
	if strings.HasPrefix(strings.TrimSpace(text), "!") {
		return []KeywordCandidate{}
	}
	if priority := PriorityKeyword(text, rules); priority != nil {
		rules = []config.KeywordRule{*priority}
	}
	message := ParsePhraseMessage(text)
	var phrase string
	matches := []KeywordCandidate{}
	for _, rule := range rules {
		if !rule.Enabled {
			continue
		}
		match := KeywordCandidate{RuleID: rule.ID, Name: rule.Name, CharacterID: rule.CharacterID, Instruction: rule.Instruction, ImageIDs: rule.ImageIDs}
		if match.CharacterID == "" {
			match.CharacterID = host
		}
		var result *PhraseMatch
		if rule.ExactMatch {
			if phrase == "" {
				phrase = wholePhrase(text)
			}
			if !matchesWhole(phrase, rule) {
				continue
			}
			original := wholeText(text)
			start := len(utf16.Encode([]rune(text[:strings.Index(text, original)])))
			result = &PhraseMatch{Words: []string{original}, Ranges: [][2]int{{start, start + len(utf16.Encode([]rune(original)))}}}
		} else {
			result = message.Match(rule.Groups, rule.AllowTypo)
		}
		if result == nil {
			continue
		}
		match.Words = result.Words
		match.Ranges = result.Ranges
		match.Approximate = result.Approximate
		matches = append(matches, match)
	}
	return matches
}

// PhraseMessage tokenizes ordinary chat once for all candidate rules.
type PhraseMessage struct {
	words, tokens []string
	positions     [][2]int
}

// PhraseMatch preserves the matched viewer spelling and marks approximate matches.
type PhraseMatch struct {
	Ranges      [][2]int `json:"ranges,omitempty"`
	Words       []string `json:"words"`
	Approximate bool     `json:"approximate"`
}

// ParsePhraseMessage prepares ordinary chat for local matching.
func ParsePhraseMessage(text string) PhraseMessage {
	if strings.HasPrefix(strings.TrimSpace(text), "!") {
		return PhraseMessage{}
	}
	words := keywordToken.FindAllString(text, -1)
	tokens := make([]string, len(words))
	for i, w := range words {
		tokens[i] = normalized(w)
	}
	positions := make([][2]int, len(words))
	offset, prev := 0, 0
	for i, r := range keywordToken.FindAllStringIndex(text, -1) {
		offset += len(utf16.Encode([]rune(text[prev:r[0]])))
		positions[i][0] = offset
		offset += len(utf16.Encode([]rune(words[i])))
		positions[i][1] = offset
		prev = r[1]
	}
	return PhraseMessage{words, tokens, positions}
}

// Match requires an alternative from every group.
func (m PhraseMessage) Match(groups [][]string, allowTypo bool) *PhraseMatch {
	if len(m.tokens) == 0 || len(groups) == 0 {
		return nil
	}
	var result PhraseMatch
	for _, group := range groups {
		start, end, cost := matchGroup(m.tokens, group, allowTypo)
		if cost > 1 {
			return nil
		}
		result.Approximate = result.Approximate || cost == 1
		result.Ranges = append(result.Ranges, [2]int{m.positions[start][0], m.positions[end-1][1]})
		result.Words = append(result.Words, strings.Join(m.words[start:end], " "))
	}
	return &result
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

// candidateCatalog limits provider-visible characters and emotions to the union of eligible rules.
func candidateCatalog(chars []config.AICharacter, candidates []KeywordCandidate) []config.AICharacter {
	var out []config.AICharacter
	for _, ch := range chars {
		var images []config.AIImage
		for _, im := range ch.Images {
			for _, candidate := range candidates {
				if candidate.CharacterID == ch.ID && (len(candidate.ImageIDs) == 0 || slices.Contains(candidate.ImageIDs, im.ID)) {
					images = append(images, im)
					break
				}
			}
		}
		if len(images) > 0 {
			ch.Images = images
			out = append(out, ch)
		}
	}
	return out
}

func validateSelection(p Prepared, c config.AIMessages, request Utterance) error {
	if request.Kind == "keyword_reaction" {
		found := false
		if p.InputDecision == "skip" || p.InputDecision == "reject" {
			found = p.RuleID == ""
		} else {
			for _, candidate := range request.Candidates {
				if candidate.RuleID == p.RuleID && candidate.CharacterID == p.CharacterID && (len(candidate.ImageIDs) == 0 || slices.Contains(candidate.ImageIDs, p.ImageID)) {
					found = true
					break
				}
			}
		}
		if !found {
			return &ProviderError{Code: "schema_mismatch", Field: "rule_id", Rule: "invalid_selection"}
		}
	}
	return validateCandidate(p, c, request.Kind)
}
