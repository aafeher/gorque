package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

// dataQueryOf reads the GET /data parameters of a URL's query, as the handler does.
func dataQueryOf(t *testing.T, query string) (int, bool, []string, *int64, *int64) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodGet, "/api/data?"+query, nil)
	q, ok := dataQuery(c)
	var from, to *int64
	if q.From != nil {
		ms := q.From.UnixMilli()
		from = &ms
	}
	if q.To != nil {
		ms := q.To.UnixMilli()
		to = &ms
	}
	return w.Code, ok, q.Fields, from, to
}

func TestDataQueryWithoutOptionsReadsItAll(t *testing.T) {
	_, ok, fields, from, to := dataQueryOf(t, "device-id=car&session-id=1")
	if !ok || fields != nil || from != nil || to != nil {
		t.Errorf("got ok %v, fields %v, from %v, to %v", ok, fields, from, to)
	}
}

func TestDataQueryFieldsAndSpan(t *testing.T) {
	_, ok, fields, from, to := dataQueryOf(t, "fields=kd,kc&from=1750502700000&to=1750503000000")
	if !ok || strings.Join(fields, ",") != "kd,kc" || *from != 1750502700000 || *to != 1750503000000 {
		t.Errorf("got ok %v, fields %v, from %v, to %v", ok, fields, from, to)
	}
	if _, ok, _, from, to := dataQueryOf(t, "from=1750502700000"); !ok || *from != 1750502700000 || to != nil {
		t.Errorf("from alone: ok %v, from %v, to %v", ok, from, to)
	}
}

func TestDataQueryRefusesWhatMakesNoSense(t *testing.T) {
	for _, query := range []string{
		"fields=",
		"fields=kd,",
		"fields=k%22d",
		"from=abc",
		"to=1.5",
		"from=5&to=5",
		"from=6&to=5",
	} {
		code, ok, _, _, _ := dataQueryOf(t, query)
		if ok || code != http.StatusBadRequest {
			t.Errorf("%s: ok %v, status %d", query, ok, code)
		}
	}
}
