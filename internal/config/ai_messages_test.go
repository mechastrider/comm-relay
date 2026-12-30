package config

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestAISettings_LegacyUpgradeAndDisabledRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "config.json")
	require.NoError(t, os.WriteFile(path, []byte(`{"twitch":{"enabled":false}}`), 0600))
	c, err := Load(path)
	require.NoError(t, err)
	require.False(t, c.Features.ExperimentalAIMessages)
	require.Equal(t, 300, c.AIMessages.Limits.InputMaxChars)
	require.Equal(t, AIChatContext{DialoguePairs: 3, DialogueBytes: 3000, RecentWindowSeconds: 60}, c.AIMessages.ChatContext)
	c.AIMessages.StreamContext = "Custom context"
	require.Equal(t, 4, c.AIMessages.Limits.BannerHoldSeconds)
	c.AIMessages.Limits.BannerHoldSeconds = 0
	c.AIMessages.Limits.ViewerCooldownSeconds = 0
	c.AIMessages.ChatContext.DialoguePairs = 0
	c.AIMessages.ChatContext.RecentWindowSeconds = 180
	require.NoError(t, c.Save(path))
	restored, err := Load(path)
	require.NoError(t, err)
	require.Equal(t, c.AIMessages, restored.AIMessages)
	data, err := json.Marshal(restored.Public())
	require.NoError(t, err)
	require.NotContains(t, string(data), `experimental_ai_messages`)
}
func TestAISettings_RejectsUnsafeEndpointsAndInvalidLimits(t *testing.T) {
	for _, endpoint := range []string{"http://api.example.com/v1", "https://user:secret@example.com", "https://example.com?key=secret", "http://localhost.evil/v1"} {
		require.False(t, ValidAIEndpoint(endpoint))
	}
	for _, endpoint := range []string{"https://api.openai.com/v1", "http://127.0.0.1:1234/v1", "http://[::1]:1234/v1"} {
		require.True(t, ValidAIEndpoint(endpoint))
	}
	c := Default()
	c.AIMessages.Limits.QueueCapacity = 100
	require.Error(t, c.Validate())
}

func TestAIResponseOptions(t *testing.T) {
	c := Default()
	require.False(t, c.AIMessages.SecondaryCheck)
	c.AIMessages.SecondaryCheck = true
	c.AIMessages.LLM.ServiceTier = "fast"
	c.AIMessages.LLM.ReasoningEffort = "low"
	require.NoError(t, c.Validate())
	c.AIMessages.LLM.DecisionsModel = strings.Repeat("a", 201)
	require.Contains(t, ValidationFields(c.Validate()), "ai_messages.llm.decisions_model")
	c.AIMessages.LLM.DecisionsModel = ""
	c.AIMessages.LLM.ServiceTier = "unknown"
	require.Contains(t, ValidationFields(c.Validate()), "ai_messages.llm.service_tier")
	c.AIMessages.LLM.ServiceTier = ""
	c.AIMessages.LLM.ReasoningEffort = "unknown"
	require.Contains(t, ValidationFields(c.Validate()), "ai_messages.llm.reasoning_effort")
}

func TestSpeechModeValidation(t *testing.T) {
	c := Default()
	c.AIMessages.TTS.Model = "custom"
	require.NoError(t, c.Validate())
	c.AIMessages.TTS.SpeechMode = "turbo"
	require.Error(t, c.Validate())
	c.AIMessages.TTS.Model = "eleven_v4_turbo"
	require.NoError(t, c.Validate())
	c.AIMessages.TTS.BufferMS = 501
	require.Error(t, c.Validate())
}
