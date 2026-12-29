package aimessage

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestGenerationPolicyStreamerSpeech(t *testing.T) {
	t.Parallel()

	for _, inScene := range []bool{false, true} {
		request := Utterance{Kind: "character_reply", Dialogue: &Dialogue{Streamer: true, InScene: inScene}}

		prompt := generationPolicy(request)

		require.Contains(t, prompt, "transcription errors")
		require.Contains(t, prompt, "Preserve negation, numbers and orders")
		require.Contains(t, prompt, "brief in-character question")
		require.Contains(t, prompt, "moderate the original input")

		request.Dialogue.Streamer = false
		require.NotContains(t, generationPolicy(request), "transcription errors")
	}
}

func TestGenerationPolicyDirectAddress(t *testing.T) {
	t.Parallel()
	request := Utterance{Kind: "character_reply", TargetID: "borin", Text: "Where is the gold?"}

	prompt := generationPolicy(request)

	require.Contains(t, prompt, "addressing you directly")
	require.Contains(t, prompt, "Answer their question")
	require.NotContains(t, prompt, "input_decision skip")
}

func TestGenerationPolicyOverheardQuestion(t *testing.T) {
	t.Parallel()
	for _, target := range []string{"", "borin"} {
		request := Utterance{Kind: "keyword_reaction", TargetID: target, Text: "Where is the gold?"}

		prompt := generationPolicy(request)

		require.Contains(t, prompt, "overheard a conversation")
		require.Contains(t, prompt, "selected operator instruction")
		require.Contains(t, prompt, "no natural aside fits, return input_decision skip")
		require.NotContains(t, prompt, "addressing you directly")
		require.NotContains(t, prompt, "ask what they mean")
	}
}

func TestGenerationPolicyHostEvent(t *testing.T) {
	t.Parallel()
	request := Utterance{Kind: "host_reaction", TargetID: "borin"}

	prompt := generationPolicy(request)

	require.Contains(t, prompt, "host reaction to the event")
	require.NotContains(t, prompt, "addressing you directly")
	require.NotContains(t, prompt, "overheard a conversation")
}
