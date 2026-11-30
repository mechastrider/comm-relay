package youtube

import (
	"context"
	"fmt"
	"sync"

	"github.com/muonsoft/errors"

	"golang.org/x/oauth2"
	"golang.org/x/oauth2/google"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/netproxy"
)

const (
	platformYouTube = "youtube"
	oauthScope      = "https://www.googleapis.com/auth/youtube.readonly"
)

// OAuthConfig builds a Google OAuth2 config from persisted settings and server port.
func OAuthConfig(cfg config.Config) (*oauth2.Config, error) {
	oauth := cfg.YouTube.OAuth
	if !oauth.HasClientCredentials() {
		return nil, ErrNotConfigured
	}

	redirectURL, err := redirectURL(cfg.ServerPort)
	if err != nil {
		return nil, err
	}

	return &oauth2.Config{
		ClientID:     oauth.ClientID,
		ClientSecret: oauth.ClientSecret,
		RedirectURL:  redirectURL,
		Scopes:       []string{oauthScope},
		Endpoint:     google.Endpoint,
	}, nil
}

func redirectURL(serverPort int) (string, error) {
	if serverPort < 1 || serverPort > 65535 {
		return "", fmt.Errorf("invalid server_port %d", serverPort)
	}
	return fmt.Sprintf("http://127.0.0.1:%d/oauth/youtube/callback", serverPort), nil
}

func tokenFromConfig(oauth config.YouTubeOAuth) *oauth2.Token {
	if oauth.AccessToken == "" && oauth.RefreshToken == "" {
		return nil
	}

	return &oauth2.Token{
		AccessToken:  oauth.AccessToken,
		RefreshToken: oauth.RefreshToken,
		TokenType:    oauth.TokenType,
		Expiry:       oauth.Expiry,
	}
}

// PersistingTokenSource saves refreshed tokens back to the config store.
type PersistingTokenSource struct {
	mu       sync.Mutex
	expected config.YouTubeOAuth
	store    *config.Store
	initErr  error
	base     oauth2.TokenSource
}

// NewPersistingTokenSource wraps a token source that writes refreshed tokens to disk.
func NewPersistingTokenSource(store *config.Store, oauthCfg *oauth2.Config, token *oauth2.Token, proxyCfg *config.SOCKS5Config) *PersistingTokenSource {
	ctx := context.Background()
	if proxyCfg != nil {
		var err error
		ctx, err = netproxy.OAuth2Context(ctx, proxyCfg)
		if err != nil {
			return &PersistingTokenSource{initErr: err}
		}
	}

	expected := config.YouTubeOAuth{ClientID: oauthCfg.ClientID, ClientSecret: oauthCfg.ClientSecret}
	if token != nil {
		expected.RefreshToken = token.RefreshToken
	}
	return &PersistingTokenSource{expected: expected,
		store: store,
		base:  oauthCfg.TokenSource(ctx, token),
	}
}

// Token returns a valid access token, persisting refreshes to config.
func (p *PersistingTokenSource) Token() (*oauth2.Token, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.initErr != nil {
		return nil, p.initErr
	}
	token, err := p.base.Token()
	if err != nil {
		return nil, err
	}

	err = p.store.AcceptYouTubeToken(p.expected, token)
	if token.RefreshToken != "" && (err == nil || errors.Is(err, config.ErrTokenPending)) {
		p.expected.RefreshToken = token.RefreshToken
	}
	if err != nil {
		return nil, err
	}
	return token, nil
}
