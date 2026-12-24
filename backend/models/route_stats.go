package models

import (
	"encoding/json"
	"math"
	"sort"
	"strconv"
	"strings"
	"time"
)

// Summary figures of a route, worked out the same way the frontend works them out for the
// route on show (frontend/src/components/routes/routeStats.js): the two must stay in step,
// so a route reads the same in the route list as in its own header. These are plain
// functions over the samples; SessionStatsFor (session_stats.go) loads and keeps them.

const (
	// A longer silence (no signal, the app paused) is not counted as driving at the last speed.
	statsMaxGap = 30 * time.Second
	// Below this the car stands; GPS drift while parked is not distance.
	statsMovingKmh = 2.0
	// Faster than this between two fixes is a GPS jump, not a drive.
	statsMaxPlausibleKmh = 250.0
	// Shorter than this, litres per 100 km says more about rounding than about the drive.
	statsMinConsumptionKm = 1.0
	// The speed profile (the route list's sparkline): this many even slices of the route.
	SpeedProfilePoints = 30
)

// The Torque fields the figures need. Standard OBD PIDs are sent without a leading zero
// ("kd"); the zero-padded spelling ("k0d") is read too.
var statFieldKeys = map[string][]string{
	"lat":      {"kff1006"},
	"lon":      {"kff1005"},
	"obdSpeed": {"kd", "k0d"}, // km/h, from the car
	"gpsSpeed": {"kff1001"},   // km/h, from the phone
	"rpm":      {"kc", "k0c"}, // 1/min
	"fuelUsed": {"kff1271"},   // litres since the Torque trip began
	"fuelRate": {"kff125d"},   // litres per hour
}

// StatFields lists every field name the figures read, for the database query.
func StatFields() []string {
	var fields []string
	for _, keys := range statFieldKeys {
		fields = append(fields, keys...)
	}
	sort.Strings(fields)
	return fields
}

// StatSample is one moment of a route with the values the figures use; nil where the
// upload had none.
type StatSample struct {
	At       time.Time
	Fix      *[2]float64 // lat, lon
	OBDSpeed *float64
	GPSSpeed *float64
	RPM      *float64
	FuelUsed *float64
	FuelRate *float64
}

// RouteStats are the figures of one route, named as the frontend names them.
type RouteStats struct {
	Records      int        `json:"records"`
	Fixes        int        `json:"fixes"`
	DistanceKm   *float64   `json:"distanceKm"`
	DurationMs   int64      `json:"durationMs"`
	MovingMs     *int64     `json:"movingMs"`
	AvgKmh       *float64   `json:"avgKmh"`
	MovingAvgKmh *float64   `json:"movingAvgKmh"`
	MaxKmh       *float64   `json:"maxKmh"`
	MaxKmhAt     *time.Time `json:"maxKmhAt"`
	SpeedSource  *string    `json:"speedSource"` // "obd" or "gps"
	MaxRpm       *float64   `json:"maxRpm"`
	MaxRpmAt     *time.Time `json:"maxRpmAt"`
	FuelLitres   *float64   `json:"fuelLitres"`
	FuelSource   *string    `json:"fuelSource"`  // "trip" (the counter) or "flow" (the rate)
	Consumption  *float64   `json:"consumption"` // L/100 km
	// The speed over the route in SpeedProfilePoints even slices of its time, km/h to one
	// decimal; null in a slice without readings. Empty when there is no speed at all.
	SpeedProfile []*float64 `json:"speedProfile"`
}

// statNumber reads an uploaded value as a number: InfluxDB gives floats, integers or text.
func statNumber(value interface{}) (float64, bool) {
	var number float64
	switch v := value.(type) {
	case float64:
		number = v
	case float32:
		number = float64(v)
	case int64:
		number = float64(v)
	case int:
		number = float64(v)
	case uint64:
		number = float64(v)
	case json.Number:
		parsed, err := v.Float64()
		if err != nil {
			return 0, false
		}
		number = parsed
	case string:
		parsed, err := strconv.ParseFloat(strings.TrimSpace(v), 64)
		if err != nil {
			return 0, false
		}
		number = parsed
	default:
		return 0, false
	}
	if math.IsNaN(number) || math.IsInf(number, 0) {
		return 0, false
	}
	return number, true
}

func statRead(row map[string]interface{}, name string) *float64 {
	for _, key := range statFieldKeys[name] {
		if number, ok := statNumber(row[key]); ok {
			return &number
		}
	}
	return nil
}

// StatSamplesFromRows turns rows of uploaded values, keyed by their time, into samples in
// time order.
func StatSamplesFromRows(rows map[time.Time]map[string]interface{}) []StatSample {
	samples := make([]StatSample, 0, len(rows))
	for at, row := range rows {
		sample := StatSample{
			At:       at,
			OBDSpeed: statRead(row, "obdSpeed"),
			GPSSpeed: statRead(row, "gpsSpeed"),
			RPM:      statRead(row, "rpm"),
			FuelUsed: statRead(row, "fuelUsed"),
			FuelRate: statRead(row, "fuelRate"),
		}
		lat, lon := statRead(row, "lat"), statRead(row, "lon")
		if lat != nil && lon != nil && !(*lat == 0 && *lon == 0) {
			sample.Fix = &[2]float64{*lat, *lon}
		}
		samples = append(samples, sample)
	}
	sort.Slice(samples, func(i, j int) bool { return samples[i].At.Before(samples[j].At) })
	return samples
}

// haversineKm is the distance of two points on the Earth, in km.
func haversineKm(lat1, lon1, lat2, lon2 float64) float64 {
	rad := math.Pi / 180
	dLat := (lat2 - lat1) * rad
	dLon := (lon2 - lon1) * rad
	h := math.Pow(math.Sin(dLat/2), 2) + math.Cos(lat1*rad)*math.Cos(lat2*rad)*math.Pow(math.Sin(dLon/2), 2)
	return 2 * 6371.0088 * math.Asin(math.Min(1, math.Sqrt(h)))
}

type statPick func(StatSample) *float64

func obdSpeedOf(s StatSample) *float64 { return s.OBDSpeed }
func gpsSpeedOf(s StatSample) *float64 { return s.GPSSpeed }
func rpmOf(s StatSample) *float64      { return s.RPM }

// statMax is the highest value and the first moment it was reached.
func statMax(samples []StatSample, pick statPick) (float64, time.Time, bool) {
	best, at, seen := 0.0, time.Time{}, false
	for _, sample := range samples {
		if v := pick(sample); v != nil && (!seen || *v > best) {
			best, at, seen = *v, sample.At, true
		}
	}
	return best, at, seen
}

// statSpeedPick chooses the speed: the car's own when it reports one; the phone's when the
// car sends none or only zeros (the adapter not talking to the car yet) and the phone has its
// own.
func statSpeedPick(samples []StatSample) (statPick, string) {
	obdMax, _, obdSeen := statMax(samples, obdSpeedOf)
	hasGPS := false
	for _, sample := range samples {
		if sample.GPSSpeed != nil {
			hasGPS = true
			break
		}
	}
	if (obdSeen && obdMax > 0) || !hasGPS {
		return obdSpeedOf, "obd"
	}
	return gpsSpeedOf, "gps"
}

// statFuel is the litres used: the trip counter's increases (it may restart mid-route), or
// else the flow rate added up over time.
func statFuel(samples []StatSample) (float64, string, bool) {
	var counter []float64
	for _, sample := range samples {
		if sample.FuelUsed != nil {
			counter = append(counter, *sample.FuelUsed)
		}
	}
	if len(counter) >= 2 {
		litres := 0.0
		for i := 1; i < len(counter); i++ {
			litres += math.Max(0, counter[i]-counter[i-1])
		}
		return litres, "trip", true
	}
	litres, seen := 0.0, false
	for i := 1; i < len(samples); i++ {
		a, b := samples[i-1], samples[i]
		dt := b.At.Sub(a.At)
		if a.FuelRate == nil || b.FuelRate == nil || dt > statsMaxGap {
			continue
		}
		litres += (*a.FuelRate + *b.FuelRate) / 2 * dt.Hours()
		seen = true
	}
	return litres, "flow", seen
}

// statSpeedProfile averages the speed in even slices of the route's time.
func statSpeedProfile(samples []StatSample, speed statPick) []*float64 {
	profile := []*float64{}
	if len(samples) < 2 {
		return profile
	}
	start := samples[0].At
	span := samples[len(samples)-1].At.Sub(start)
	if span <= 0 {
		return profile
	}
	var sums, counts [SpeedProfilePoints]float64
	seen := false
	for _, sample := range samples {
		v := speed(sample)
		if v == nil {
			continue
		}
		i := int(float64(sample.At.Sub(start)) / float64(span) * SpeedProfilePoints)
		if i >= SpeedProfilePoints {
			i = SpeedProfilePoints - 1
		}
		sums[i] += *v
		counts[i]++
		seen = true
	}
	if !seen {
		return profile
	}
	profile = make([]*float64, SpeedProfilePoints)
	for i := range profile {
		if counts[i] > 0 {
			mean := math.Round(sums[i]/counts[i]*10) / 10
			profile[i] = &mean
		}
	}
	return profile
}

func ptr[T any](v T) *T { return &v }

// SummarizeRoute works out the figures of a route from its samples (in time order). start
// and end are the session's, so the duration matches the route list; without them the
// samples give it.
func SummarizeRoute(samples []StatSample, start time.Time, end *time.Time) RouteStats {
	stats := RouteStats{Records: len(samples), SpeedProfile: []*float64{}}
	speed, speedSource := statSpeedPick(samples)

	var fixes []StatSample
	for _, sample := range samples {
		if sample.Fix != nil {
			fixes = append(fixes, sample)
		}
	}
	stats.Fixes = len(fixes)

	if len(fixes) >= 2 {
		distance := 0.0
		for i := 1; i < len(fixes); i++ {
			a, b := fixes[i-1], fixes[i]
			km := haversineKm(a.Fix[0], a.Fix[1], b.Fix[0], b.Fix[1])
			hours := b.At.Sub(a.At).Hours()
			if hours > 0 && km/hours > statsMaxPlausibleKmh {
				continue
			}
			sa, sb := speed(a), speed(b)
			if sa != nil && sb != nil && *sa < statsMovingKmh && *sb < statsMovingKmh {
				continue
			}
			distance += km
		}
		stats.DistanceKm = &distance
	}

	var moving time.Duration
	speedSeen := false
	for i := 1; i < len(samples); i++ {
		a, b := samples[i-1], samples[i]
		sa, sb := speed(a), speed(b)
		if sa == nil || sb == nil {
			continue
		}
		speedSeen = true
		if dt := b.At.Sub(a.At); dt <= statsMaxGap && (*sa+*sb)/2 >= statsMovingKmh {
			moving += dt
		}
	}
	if speedSeen {
		stats.MovingMs = ptr(moving.Milliseconds())
	}

	stats.DurationMs = -1
	if end != nil && !start.IsZero() && !end.Before(start) {
		stats.DurationMs = end.Sub(start).Milliseconds()
	}
	if stats.DurationMs < 0 {
		stats.DurationMs = 0
		if len(samples) > 0 {
			stats.DurationMs = samples[len(samples)-1].At.Sub(samples[0].At).Milliseconds()
		}
	}

	perHour := func(km float64, ms int64) *float64 {
		if ms < 60000 {
			return nil
		}
		return ptr(km / (float64(ms) / 3600000))
	}
	if stats.DistanceKm != nil && *stats.DistanceKm != 0 {
		stats.AvgKmh = perHour(*stats.DistanceKm, stats.DurationMs)
		if speedSeen {
			stats.MovingAvgKmh = perHour(*stats.DistanceKm, moving.Milliseconds())
		}
	}

	if top, at, ok := statMax(samples, speed); ok && top > 0 {
		stats.MaxKmh, stats.MaxKmhAt, stats.SpeedSource = ptr(top), ptr(at), ptr(speedSource)
	}
	if top, at, ok := statMax(samples, rpmOf); ok && top > 0 {
		stats.MaxRpm, stats.MaxRpmAt = ptr(top), ptr(at)
	}
	if litres, source, ok := statFuel(samples); ok {
		stats.FuelLitres, stats.FuelSource = ptr(litres), ptr(source)
		if litres > 0 && stats.DistanceKm != nil && *stats.DistanceKm >= statsMinConsumptionKm {
			stats.Consumption = ptr(litres / *stats.DistanceKm * 100)
		}
	}

	stats.SpeedProfile = statSpeedProfile(samples, speed)
	return stats
}
