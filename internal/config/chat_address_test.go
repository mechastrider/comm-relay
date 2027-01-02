package config

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestChatAddress_ValidateOwnershipAndClone(t *testing.T) {
	t.Parallel()
	a := AIMessages{
		Characters: []AICharacter{{ID: "a", ChatName: "Jake", ChatAddress: &ChatAddress{Enabled: true, Names: []string{"Джейк", "jake"}}}, {ID: "b", ChatName: "Ben"}},
		Commands:   []AICommand{{CharacterID: "b", Trigger: "pilot"}},
	}
	fields := FieldErrors{}
	a.validateChatAddresses(fields)
	require.Empty(t, fields)
	for _, name := range []string{"джейк", "BEN", "Pilot", "два слова", "!jake", ""} {
		copyAI := a.Clone()
		copyAI.Characters[0].ChatAddress.Names[1] = name
		invalid := FieldErrors{}
		copyAI.validateChatAddresses(invalid)
		require.Contains(t, invalid, "ai_messages.characters.chat_address")
	}
	require.Equal(t, "jake", a.Characters[0].ChatAddress.Names[1])
}
