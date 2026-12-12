package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/bus"
)

func TestGreetings_WhenFreshStore_ExpectFixedDisabledCatalog(t *testing.T) {
	t.Parallel()
	env := newTestEnv(t, bus.New(0))
	recorder := httptest.NewRecorder()
	env.Handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/greetings", nil))
	require.Equal(t, http.StatusOK, recorder.Code)
	assert.Contains(t, recorder.Body.String(), `"id":"new_viewer"`)
	assert.Contains(t, recorder.Body.String(), `"id":"returning_viewer"`)
	assert.Contains(t, recorder.Body.String(), `"enabled":false`)
}

func TestGreetings_WhenUnsafeAsset_ExpectFieldError(t *testing.T) {
	t.Parallel()
	env := newTestEnv(t, bus.New(0))
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/api/greetings/update", strings.NewReader(`{"id":"new_viewer","enabled":true,"splash_template":"Hi","sound":"","duration_ms":5000,"image_asset":"https://bad.example/a.png","sound_volume":70,"layout":"card","image_fit":"contain","image_size_pct":100}`))
	request.Header.Set("Content-Type", "application/json")
	env.Handler.ServeHTTP(recorder, request)
	require.Equal(t, http.StatusBadRequest, recorder.Code)
	assert.Contains(t, recorder.Body.String(), `"image_asset"`)
}
