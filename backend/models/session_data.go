package models

import (
	"context"
	"errors"
	"math"
	"os"
	"regexp"
	"sort"
	"strings"
	"time"
)

// SessionDataQuery narrows what GetSessionDataFor reads of a route. The zero value reads it
// all, as GET /data always did.
type SessionDataQuery struct {
	// Only these fields, and none of the tags; every field and tag when empty.
	Fields []string
	// Only the readings from From (included) to To (left out), within the route's window.
	From *time.Time
	To   *time.Time
}

// MaxDataFields is the most fields one query may name.
const MaxDataFields = 256

var fieldKeyPattern = regexp.MustCompile(`^[A-Za-z0-9_]{1,64}$`)

// ErrBadFields is returned for a field list ParseFieldList refuses.
var ErrBadFields = errors.New("fields must be a comma-separated list of field keys")

// ParseFieldList reads "kd,kc,kff1001": field keys of letters, digits and _, each once, at
// most MaxDataFields of them.
func ParseFieldList(list string) ([]string, error) {
	seen := make(map[string]bool)
	fields := make([]string, 0)
	for _, field := range strings.Split(list, ",") {
		field = strings.TrimSpace(field)
		if !fieldKeyPattern.MatchString(field) {
			return nil, ErrBadFields
		}
		if !seen[field] {
			seen[field] = true
			fields = append(fields, field)
		}
	}
	if len(fields) > MaxDataFields {
		return nil, ErrBadFields
	}
	return fields, nil
}

// DataWindow is the stretch of time a route's readings are read from: ten minutes either side
// of its start and its end, in whole seconds.
func (session *Session) DataWindow() (time.Time, time.Time) {
	end := session.StartTime
	if session.EndTime != nil {
		end = *session.EndTime
	}
	return session.StartTime.Add(-10 * time.Minute).Truncate(time.Second),
		end.Add(10 * time.Minute).Truncate(time.Second)
}

// fluxString writes s as a Flux string literal, so an id can't end the string early or
// interpolate.
func fluxString(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, `"`, `\"`)
	s = strings.ReplaceAll(s, `${`, `\${`)
	return `"` + s + `"`
}

// sessionFilter is the start of every query of a route's readings: its bucket, the span
// from start to stop and its measurement, device and session.
func sessionFilter(session *Session, start, stop string) string {
	return `from(bucket:` + fluxString(os.Getenv("INFLUX_BUCKET")) + `)
    |> range(start: ` + start + `, stop: ` + stop + `)
    |> filter(fn: (r) => r._measurement == "gorque_data")
    |> filter(fn: (r) => r.id == ` + fluxString(session.DeviceID) + `)
    |> filter(fn: (r) => r.session == ` + fluxString(session.SessionID) + `)`
}

// fieldFilter keeps the readings of the fields named (each a key ParseFieldList lets
// through).
func fieldFilter(fields []string) string {
	conditions := make([]string, 0, len(fields))
	for _, field := range fields {
		conditions = append(conditions, `r._field == `+fluxString(field))
	}
	return `
    |> filter(fn: (r) => ` + strings.Join(conditions, " or ") + `)`
}

// sessionDataFlux is the query of GetSessionDataFor. Without fields and times it is the one
// GET /data always made.
func sessionDataFlux(session *Session, q SessionDataQuery) (string, bool) {
	from, to := session.DataWindow()
	start := from.Format(time.RFC3339)
	stop := to.Format(time.RFC3339)
	if q.From != nil || q.To != nil {
		if q.From != nil && q.From.After(from) {
			from = *q.From
		}
		if q.To != nil && q.To.Before(to) {
			to = *q.To
		}
		if !from.Before(to) {
			return "", false
		}
		start = from.UTC().Format(time.RFC3339Nano)
		stop = to.UTC().Format(time.RFC3339Nano)
	}
	query := sessionFilter(session, start, stop)
	if len(q.Fields) > 0 {
		query += fieldFilter(q.Fields) + `
    |> keep(columns: ["_time", "_field", "_value"])`
	}
	return query + `
    |> sort(columns: ["_time"], desc: false)`, true
}

// GetSessionDataFor reads the route's readings asked for from InfluxDB, merged by the second:
// the rows by time (RFC 3339), the positions in time order and the middle of their bounds.
// A span outside the route's window has no readings.
func (session *Session) GetSessionDataFor(q SessionDataQuery) (map[string]map[string]interface{}, [][]float64, []float64, error) {
	query, ok := sessionDataFlux(session, q)
	if !ok {
		return map[string]map[string]interface{}{}, [][]float64{}, []float64{0, 0}, nil
	}

	result, err := DBInflux.QueryAPI(os.Getenv("INFLUX_ORG")).Query(context.Background(), query)
	if err != nil {
		return nil, nil, nil, err
	}

	withTags := len(q.Fields) == 0
	var orderedTimes []time.Time
	timeBasedData := make(map[string]map[string]interface{})
	for result.Next() {
		record := result.Record()
		timeStr := record.Time().Format(time.RFC3339)
		if _, exists := timeBasedData[timeStr]; !exists {
			timeBasedData[timeStr] = make(map[string]interface{})
			orderedTimes = append(orderedTimes, record.Time())
		}
		timeBasedData[timeStr][record.Field()] = record.Value()
		if !withTags {
			continue
		}
		for key, value := range record.Values() {
			if key != "_time" && key != "_value" && key != "_field" && key != "_measurement" {
				timeBasedData[timeStr][key] = value
			}
		}
	}
	if result.Err() != nil {
		return nil, nil, nil, result.Err()
	}

	// The readings come field by field, each in time order; the positions go in the order of
	// the route.
	sort.SliceStable(orderedTimes, func(i, j int) bool { return orderedTimes[i].Before(orderedTimes[j]) })
	coords := make([][]float64, 0)
	minLat, maxLat := math.MaxFloat64, -math.MaxFloat64
	minLon, maxLon := math.MaxFloat64, -math.MaxFloat64
	for _, at := range orderedTimes {
		data := timeBasedData[at.Format(time.RFC3339)]
		lat, ok := data["kff1006"].(float64)
		if !ok {
			continue
		}
		lon, ok := data["kff1005"].(float64)
		if !ok {
			continue
		}
		coords = append(coords, []float64{lat, lon})
		minLat, maxLat = math.Min(minLat, lat), math.Max(maxLat, lat)
		minLon, maxLon = math.Min(minLon, lon), math.Max(maxLon, lon)
	}

	return timeBasedData, coords, []float64{(minLat + maxLat) / 2, (minLon + maxLon) / 2}, nil
}

// fieldCountsFlux counts each field's readings over the route's window.
func fieldCountsFlux(session *Session) string {
	from, to := session.DataWindow()
	return sessionFilter(session, from.Format(time.RFC3339), to.Format(time.RFC3339)) + `
    |> count()
    |> group(columns: ["_field"])
    |> sum()`
}

// readingSpanFlux finds the first and the last reading of the route's window.
func readingSpanFlux(session *Session) string {
	from, to := session.DataWindow()
	return `times = ` + sessionFilter(session, from.Format(time.RFC3339), to.Format(time.RFC3339)) + `
    |> keep(columns: ["_time"])
    |> group()
union(tables: [times |> min(column: "_time"), times |> max(column: "_time")])`
}

// ReadingSpan is the time of a route's first and last reading.
type ReadingSpan struct {
	First time.Time
	Last  time.Time
}

// GetFieldCounts tells how many readings of each field the route has and when the first and
// the last of them are (nil without any), so a page can say how much is still to come
// before it has the readings, and fetch them in even stretches.
func (session *Session) GetFieldCounts() (map[string]int64, *ReadingSpan, error) {
	queryAPI := DBInflux.QueryAPI(os.Getenv("INFLUX_ORG"))
	result, err := queryAPI.Query(context.Background(), fieldCountsFlux(session))
	if err != nil {
		return nil, nil, err
	}
	counts := make(map[string]int64)
	for result.Next() {
		record := result.Record()
		if n, ok := record.Value().(int64); ok {
			counts[record.Field()] += n
		}
	}
	if result.Err() != nil {
		return nil, nil, result.Err()
	}
	if len(counts) == 0 {
		return counts, nil, nil
	}

	result, err = queryAPI.Query(context.Background(), readingSpanFlux(session))
	if err != nil {
		return nil, nil, err
	}
	var span *ReadingSpan
	for result.Next() {
		at := result.Record().Time()
		if span == nil {
			span = &ReadingSpan{First: at, Last: at}
		}
		if at.Before(span.First) {
			span.First = at
		}
		if at.After(span.Last) {
			span.Last = at
		}
	}
	if result.Err() != nil {
		return nil, nil, result.Err()
	}
	return counts, span, nil
}
