package overlayassets

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestAchievementIconStaticVector(t *testing.T) {
	dir := t.TempDir()
	file, err := Save(dir, KindAchievementIcon, []byte(`<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gold"><stop offset="0" stop-color="#fff"/></linearGradient></defs><path fill="url(#gold)" d="M0 0L10 10Z"/></svg>`))
	require.NoError(t, err)
	require.True(t, ValidStoredAchievementIcon(dir, file))
	for _, input := range []string{`<svg><script/></svg>`, `<svg><image href="https://example.com/image.png"/></svg>`, `<svg><path fill="url(elsewhere.svg)"/></svg>`, `<svg><path onclick="go()"/></svg>`, `<svg/><?xml-stylesheet href="remote"?>`} {
		_, err := AlertAssetExtension(KindAchievementIcon, []byte(input))
		require.ErrorIs(t, err, ErrUnsafeSVG)
	}
}
