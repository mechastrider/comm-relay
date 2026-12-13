package config

import (
	"fmt"
	"strings"
)

// Dictionary is a portable switch shared by all characters.
type Dictionary struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Enabled bool   `json:"enabled"`
}

// DictionaryArticle stores the portable facts and aliases for one subject.
type DictionaryArticle struct {
	ID           string   `json:"id"`
	DictionaryID string   `json:"dictionary_id"`
	Title        string   `json:"title"`
	Aliases      []string `json:"aliases"`
	Text         string   `json:"text"`
}

func (a AIMessages) validateDictionaries(fields FieldErrors) {
	dictionaries := map[string]bool{}
	for i, d := range a.Dictionaries {
		path := fmt.Sprintf("ai_messages.dictionaries.%d.", i)
		if !aiIdentifier.MatchString(d.ID) || dictionaries[d.ID] {
			fields[path+"id"] = "Use a unique identifier."
		}
		if strings.TrimSpace(d.Name) == "" {
			fields[path+"name"] = "Enter a dictionary name."
		}
		dictionaries[d.ID] = true
	}
	ids := map[string]bool{}
	for i, v := range a.Articles {
		path := fmt.Sprintf("ai_messages.articles.%d.", i)
		if !aiIdentifier.MatchString(v.ID) || ids[v.ID] {
			fields[path+"id"] = "Use a unique identifier."
		}
		ids[v.ID] = true
		if !dictionaries[v.DictionaryID] {
			fields[path+"dictionary_id"] = "Select an existing dictionary."
		}
		if strings.TrimSpace(v.Title) == "" {
			fields[path+"title"] = "Enter an article title."
		}
		if strings.TrimSpace(v.Text) == "" || len(v.Text) > 4096 {
			fields[path+"text"] = "Enter a reference of up to 4096 UTF-8 bytes."
		}
		for _, s := range v.Aliases {
			if strings.TrimSpace(s) == "" {
				fields[path+"aliases"] = "Remove empty aliases."
			}
		}
	}
}
