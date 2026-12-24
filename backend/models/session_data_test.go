package models

import (
	"strconv"
	"strings"
	"testing"
	"time"
)

func dataSession() *Session {
	start := time.Date(2025, 6, 21, 10, 44, 20, 274e6, time.UTC)
	end := time.Date(2025, 6, 21, 11, 18, 16, 324e6, time.UTC)
	return &Session{SessionID: "1750502659999", DeviceID: "d00b", StartTime: start, EndTime: &end}
}

func TestParseFieldListKeepsKeysOnceInOrder(t *testing.T) {
	fields, err := ParseFieldList("kd, kc,kff1001,kd")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Join(fields, ",") != "kd,kc,kff1001" {
		t.Errorf("got %v", fields)
	}
}

func TestParseFieldListRefusesWhatIsNoKey(t *testing.T) {
	for _, list := range []string{"", "kd,", `k"d`, "kd or true", "k${x}", strings.Repeat("k", 65)} {
		if _, err := ParseFieldList(list); err == nil {
			t.Errorf("%q let through", list)
		}
	}
	many := make([]string, MaxDataFields+1)
	for i := range many {
		many[i] = "k" + strconv.Itoa(i)
	}
	if _, err := ParseFieldList(strings.Join(many, ",")); err == nil {
		t.Errorf("%d fields let through", len(many))
	}
	if _, err := ParseFieldList(strings.Join(many[:MaxDataFields], ",")); err != nil {
		t.Errorf("%d fields refused", MaxDataFields)
	}
}

func TestDataWindowTenMinutesEitherSideInWholeSeconds(t *testing.T) {
	from, to := dataSession().DataWindow()
	if got := from.Format(time.RFC3339Nano); got != "2025-06-21T10:34:20Z" {
		t.Errorf("from %s", got)
	}
	if got := to.Format(time.RFC3339Nano); got != "2025-06-21T11:28:16Z" {
		t.Errorf("to %s", got)
	}
	open := dataSession()
	open.EndTime = nil
	if _, to := open.DataWindow(); to.Format(time.RFC3339) != "2025-06-21T10:54:20Z" {
		t.Errorf("without an end: to %s", to.Format(time.RFC3339))
	}
}

func TestSessionDataFluxWithoutOptionsIsTheQueryOfOld(t *testing.T) {
	t.Setenv("INFLUX_BUCKET", "gorque")
	query, ok := sessionDataFlux(dataSession(), SessionDataQuery{})
	want := `from(bucket:"gorque")
    |> range(start: 2025-06-21T10:34:20Z, stop: 2025-06-21T11:28:16Z)
    |> filter(fn: (r) => r._measurement == "gorque_data")
    |> filter(fn: (r) => r.id == "d00b")
    |> filter(fn: (r) => r.session == "1750502659999")
    |> sort(columns: ["_time"], desc: false)`
	if !ok || query != want {
		t.Errorf("got\n%s", query)
	}
}

func TestSessionDataFluxFieldsAndSpan(t *testing.T) {
	t.Setenv("INFLUX_BUCKET", "gorque")
	from := time.UnixMilli(1750502700000)
	to := time.UnixMilli(1750503000500)
	query, ok := sessionDataFlux(dataSession(), SessionDataQuery{Fields: []string{"kd", "kc"}, From: &from, To: &to})
	if !ok {
		t.Fatal("no query")
	}
	for _, part := range []string{
		`range(start: 2025-06-21T10:45:00Z, stop: 2025-06-21T10:50:00.5Z)`,
		`filter(fn: (r) => r._field == "kd" or r._field == "kc")`,
		`keep(columns: ["_time", "_field", "_value"])`,
	} {
		if !strings.Contains(query, part) {
			t.Errorf("no %s in\n%s", part, query)
		}
	}
}

func TestSessionDataFluxSpanKeptInsideTheWindow(t *testing.T) {
	early := time.Date(2025, 6, 21, 9, 0, 0, 0, time.UTC)
	late := time.Date(2025, 6, 21, 13, 0, 0, 0, time.UTC)
	query, ok := sessionDataFlux(dataSession(), SessionDataQuery{From: &early, To: &late})
	if !ok || !strings.Contains(query, `range(start: 2025-06-21T10:34:20Z, stop: 2025-06-21T11:28:16Z)`) {
		t.Errorf("got\n%s", query)
	}
	if _, ok := sessionDataFlux(dataSession(), SessionDataQuery{From: &late}); ok {
		t.Error("a span after the window has a query")
	}
	if _, ok := sessionDataFlux(dataSession(), SessionDataQuery{To: &early}); ok {
		t.Error("a span before the window has a query")
	}
}

func TestFluxStringsCannotBeLeft(t *testing.T) {
	for in, want := range map[string]string{
		`car`:             `"car"`,
		`x" or r.id != "`: `"x\" or r.id != \""`,
		`a\`:              `"a\\"`,
		`${secret}`:       `"\${secret}"`,
	} {
		if got := fluxString(in); got != want {
			t.Errorf("%s: got %s, want %s", in, got, want)
		}
	}
	session := dataSession()
	session.DeviceID = `x" or r.id != "`
	if query := fieldCountsFlux(session); !strings.Contains(query, `r.id == "x\" or r.id != \""`) {
		t.Errorf("the id is not one string in\n%s", query)
	}
}

func TestReadingSpanFluxFindsTheFirstAndLastReading(t *testing.T) {
	t.Setenv("INFLUX_BUCKET", "gorque")
	query := readingSpanFlux(dataSession())
	for _, part := range []string{
		`times = from(bucket:"gorque")`,
		`range(start: 2025-06-21T10:34:20Z, stop: 2025-06-21T11:28:16Z)`,
		"|> keep(columns: [\"_time\"])\n    |> group()",
		`union(tables: [times |> min(column: "_time"), times |> max(column: "_time")])`,
	} {
		if !strings.Contains(query, part) {
			t.Errorf("no %s in\n%s", part, query)
		}
	}
}

func TestFieldCountsFluxCountsEachFieldOverTheWindow(t *testing.T) {
	t.Setenv("INFLUX_BUCKET", "gorque")
	query := fieldCountsFlux(dataSession())
	for _, part := range []string{
		`range(start: 2025-06-21T10:34:20Z, stop: 2025-06-21T11:28:16Z)`,
		`r.session == "1750502659999"`,
		"|> count()\n    |> group(columns: [\"_field\"])\n    |> sum()",
	} {
		if !strings.Contains(query, part) {
			t.Errorf("no %s in\n%s", part, query)
		}
	}
}
