package main

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

// preflight sends the OPTIONS request a browser sends before a cross-origin API call.
func preflight(r *gin.Engine, path, origin string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodOptions, path, nil)
	req.Header.Set("Origin", origin)
	req.Header.Set("Access-Control-Request-Method", "GET")
	req.Header.Set("Access-Control-Request-Headers", "authorization")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

// A preflight gets CORS's answer, not a 404, for each origin in the list.
func TestPreflightIsAnswered(t *testing.T) {
	gin.SetMode(gin.TestMode)
	t.Setenv("ENV", "production")
	t.Setenv("CORS_ORIGINS", "https://a.example, https://b.example")
	r := newRouter()
	for _, path := range []string{"/api/data", "/api/auth/login"} {
		for _, origin := range []string{"https://a.example", "https://b.example"} {
			w := preflight(r, path, origin)
			if w.Code != http.StatusNoContent || w.Header().Get("Access-Control-Allow-Origin") != origin {
				t.Errorf("%s from %s: %d, allow origin %q", path, origin, w.Code, w.Header().Get("Access-Control-Allow-Origin"))
			}
		}
	}
	if w := preflight(r, "/api/data", "https://c.example"); w.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Errorf("an origin not in the list is allowed: %q", w.Header().Get("Access-Control-Allow-Origin"))
	}
}

// In development every origin is allowed.
func TestPreflightInDevelopment(t *testing.T) {
	gin.SetMode(gin.TestMode)
	t.Setenv("ENV", "development")
	t.Setenv("CORS_ORIGINS", "")
	if w := preflight(newRouter(), "/api/data", "http://localhost:3000"); w.Code != http.StatusNoContent || w.Header().Get("Access-Control-Allow-Origin") == "" {
		t.Errorf("preflight: %d, allow origin %q", w.Code, w.Header().Get("Access-Control-Allow-Origin"))
	}
}

// Without CORS_ORIGINS outside development the router is set up (cors.New panicked on the
// empty origin), and requests pass without CORS headers.
func TestNoCORSWithoutOrigins(t *testing.T) {
	gin.SetMode(gin.TestMode)
	t.Setenv("ENV", "production")
	t.Setenv("CORS_ORIGINS", " ")
	r := newRouter()
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	req.Header.Set("Origin", "https://a.example")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK || w.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Errorf("health: %d, allow origin %q", w.Code, w.Header().Get("Access-Control-Allow-Origin"))
	}
}
