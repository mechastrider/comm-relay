package api

import (
	"encoding/json"
	"mime"
	"net"
	"net/http"
	"net/url"
	"strings"
)

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func writeFieldErrors(w http.ResponseWriter, status int, msg string, fields map[string]string) {
	writeJSON(w, status, map[string]any{
		"error":  msg,
		"fields": fields,
	})
}

func localJSONRequest(r *http.Request) bool {
	host := func(s string) string {
		h, _, e := net.SplitHostPort(s)
		if e == nil {
			return h
		}
		return s
	}
	origin := r.Header.Get("Origin")
	u, e := url.Parse(origin)
	mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	localHost := host(r.Host)
	hostAllowed := net.ParseIP(localHost).IsLoopback() || strings.EqualFold(localHost, "localhost")
	return net.ParseIP(host(r.RemoteAddr)).IsLoopback() && hostAllowed && mt == "application/json" && (origin == "" || (e == nil && u.Host == r.Host && u.Scheme == "http"))
}
