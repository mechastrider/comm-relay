package aimessage

import (
	"strings"
	"unicode"
)

func spokenName(platform, name, override string, denylist []string) string {
	if override != "" {
		name = override
	} else {
		if platform == "youtube" {
			name = strings.TrimPrefix(name, "@")
		}
		name = strings.ReplaceAll(name, "_", " ")
	}
	name = strings.Join(strings.Fields(strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Cf, r) || unicode.IsControl(r) {
			return -1
		}
		return r
	}, name)), " ")
	lower := strings.ToLower(name)
	if strings.ContainsAny(name, "<>/") || strings.Contains(lower, "www.") {
		return ""
	}
	for _, word := range denylist {
		if word != "" && strings.Contains(lower, strings.ToLower(word)) {
			return ""
		}
	}
	return name
}
