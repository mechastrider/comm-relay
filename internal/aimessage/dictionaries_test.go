package aimessage

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
)

func TestDictionarySelection(t *testing.T) {
	c := config.AIMessages{Dictionaries: []config.Dictionary{{ID: "lore", Name: "Lore", Enabled: true}}}
	for _, a := range []config.DictionaryArticle{
		{ID: "m", Title: "Marauder", Aliases: []string{"MAD", "мародёр"}},
		{ID: "a", Title: "AC-10"}, {ID: "g", Title: "AC"},
	} {
		a.DictionaryID = "lore"
		a.Text = a.Title
		c.Articles = append(c.Articles, a)
	}
	for _, word := range []string{"MAD", "мародёре", "мародёром", "Maruader"} { //nolint:misspell // Exercise an adjacent transposition.
		refs := selectReferences(word, c, nil)
		require.Len(t, refs, 1)
		require.Equal(t, "m", refs[0].ID)
	}
	require.Empty(t, selectReferences("I'm mad", c, nil))
	refs := selectReferences("AC/10 на мародёре", c, nil)
	require.Len(t, refs, 2)
	require.Equal(t, "a", refs[0].ID)
	require.Equal(t, "AC/10", refs[0].Match)
	require.True(t, followsTopic("А почему?"))
	require.False(t, followsTopic("Как стрим?"))
	require.Len(t, selectReferences("А почему?", c, refs), 2)
	c.Dictionaries[0].Enabled = false
	require.Empty(t, selectReferences("MAD", c, refs))
}
