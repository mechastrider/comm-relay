package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/muonsoft/errors"
	"github.com/stretchr/testify/require"
)

func TestSupportOpen_WhenAllowlistedURL_ExpectOpened(t *testing.T) {
	t.Parallel()

	for _, url := range []string{supportTelegramURL, projectGitHubURL, projectGitHubURL + "/issues", donationAlertsURL,
		"https://console.cloud.google.com/projectcreate",
		"https://console.cloud.google.com/apis/library/youtube.googleapis.com",
		"https://console.cloud.google.com/auth/branding",
		"https://console.cloud.google.com/auth/audience",
		"https://console.cloud.google.com/auth/scopes",
		"https://console.cloud.google.com/auth/clients",
	} {
		t.Run(url, func(t *testing.T) {
			var openedURL string
			handler := newSupportOpenHandler()
			handler.openURL = func(url string) error {
				openedURL = url
				return nil
			}

			body, err := json.Marshal(supportOpenRequest{URL: url})
			require.NoError(t, err)

			rec := httptest.NewRecorder()
			handler.handleOpen(rec, httptest.NewRequest(http.MethodPost, "/api/support/open", bytes.NewReader(body)))

			require.Equal(t, http.StatusOK, rec.Code)
			require.Equal(t, url, openedURL)

			var payload supportOpenResponse
			require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &payload))
			require.True(t, payload.Opened)
		})
	}
}

func TestSupportOpen_WhenUnknownURL_ExpectBadRequest(t *testing.T) {
	t.Parallel()

	handler := newSupportOpenHandler()
	handler.openURL = func(string) error {
		t.Fatal("opener should not be called for unknown URL")
		return nil
	}

	body, err := json.Marshal(supportOpenRequest{URL: "https://example.com"})
	require.NoError(t, err)

	rec := httptest.NewRecorder()
	handler.handleOpen(rec, httptest.NewRequest(http.MethodPost, "/api/support/open", bytes.NewReader(body)))

	require.Equal(t, http.StatusBadRequest, rec.Code)
}

func TestSupportOpen_WhenOpenerFails_ExpectInternalError(t *testing.T) {
	t.Parallel()

	handler := newSupportOpenHandler()
	handler.openURL = func(string) error {
		return errors.New("open failed")
	}

	body, err := json.Marshal(supportOpenRequest{URL: projectGitHubURL})
	require.NoError(t, err)

	rec := httptest.NewRecorder()
	handler.handleOpen(rec, httptest.NewRequest(http.MethodPost, "/api/support/open", bytes.NewReader(body)))

	require.Equal(t, http.StatusInternalServerError, rec.Code)
}

func TestSupportOpen_WhenGoogleDestinationModified_ExpectRejected(t *testing.T) {
	t.Parallel()
	for _, url := range []string{
		"https://console.cloud.google.com/auth/clients?next=other",
		"https://console.cloud.google.com/auth/other",
		"https://console.cloud.google.com.example.com/auth/clients",
		"http://console.cloud.google.com/auth/clients",
	} {
		require.False(t, isAllowedSupportURL(url), url)
	}
}
