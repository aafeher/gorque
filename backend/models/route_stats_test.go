package models

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
	"time"
)

// The cases of the frontend's routeStats test (frontend/e2e/unit), so both work a route out
// alike. A straight drive north: 0.001° of latitude is about 111 m.
var statsT0 = time.Date(2025, 6, 21, 10, 44, 0, 0, time.UTC)

func statsAt(s int) time.Time { return statsT0.Add(time.Duration(s) * time.Second) }

type statsRows = map[time.Time]map[string]interface{}

func statsDrive(n, step int, speed float64, extra func(i int) map[string]interface{}) statsRows {
	rows := statsRows{}
	for i := 0; i < n; i++ {
		row := map[string]interface{}{"kff1006": 47 + float64(i)*0.001, "kff1005": 18.0, "kd": speed}
		if extra != nil {
			for k, v := range extra(i) {
				row[k] = v
			}
		}
		rows[statsAt(i*step)] = row
	}
	return rows
}

func statsSummary(rows statsRows, start time.Time, end *time.Time) RouteStats {
	return SummarizeRoute(StatSamplesFromRows(rows), start, end)
}

func near(t *testing.T, name string, got *float64, want, tolerance float64) {
	t.Helper()
	if got == nil || math.Abs(*got-want) > tolerance {
		t.Fatalf("%s: got %v, want %v ± %v", name, deref(got), want, tolerance)
	}
}

func deref(v *float64) interface{} {
	if v == nil {
		return nil
	}
	return *v
}

func TestRouteStatsSamplesInTimeOrderAnyNumberType(t *testing.T) {
	samples := StatSamplesFromRows(statsRows{statsAt(20): {"kd": " 5 "}, statsAt(0): {"kd": int64(1)}, statsAt(10): {"kd": "n/a"}})
	if len(samples) != 3 || *samples[0].OBDSpeed != 1 || samples[1].OBDSpeed != nil || *samples[2].OBDSpeed != 5 {
		t.Fatalf("got %+v", samples)
	}
}

func TestRouteStatsSteadyDrive(t *testing.T) {
	s := statsSummary(statsDrive(11, 10, 40, nil), statsAt(0), ptr(statsAt(100)))
	near(t, "distance", s.DistanceKm, 1.112, 0.005)
	if s.DurationMs != 100000 || s.MovingMs == nil || *s.MovingMs != 100000 {
		t.Fatalf("duration %d, moving %v", s.DurationMs, s.MovingMs)
	}
	near(t, "avg", s.AvgKmh, 40, 0.3)
	near(t, "max", s.MaxKmh, 40, 0)
	if *s.SpeedSource != "obd" || s.Records != 11 || s.Fixes != 11 {
		t.Fatalf("source %v, records %d, fixes %d", *s.SpeedSource, s.Records, s.Fixes)
	}
}

func TestRouteStatsDurationWithoutSessionTimes(t *testing.T) {
	if d := statsSummary(statsDrive(4, 10, 40, nil), time.Time{}, nil).DurationMs; d != 30000 {
		t.Fatalf("no times: %d", d)
	}
	if d := statsSummary(statsDrive(4, 10, 40, nil), statsAt(100), ptr(statsAt(0))).DurationMs; d != 30000 {
		t.Fatalf("end before start: %d", d)
	}
}

func TestRouteStatsParked(t *testing.T) {
	s := statsSummary(statsDrive(10, 10, 0, nil), time.Time{}, nil)
	if *s.DistanceKm != 0 || *s.MovingMs != 0 || s.AvgKmh != nil || s.MaxKmh != nil || s.SpeedSource != nil {
		t.Fatalf("got %+v", s)
	}
}

func TestRouteStatsGPSJumpLeftOut(t *testing.T) {
	rows := statsDrive(5, 10, 40, nil)
	rows[statsAt(20)]["kff1006"] = 48.0 // 100 km away for one fix
	if d := *statsSummary(rows, time.Time{}, nil).DistanceKm; d >= 0.5 {
		t.Fatalf("distance %v", d)
	}
}

func TestRouteStatsLongSilenceIsNotMoving(t *testing.T) {
	rows := statsDrive(3, 10, 40, nil)
	rows[statsAt(200)] = map[string]interface{}{"kff1006": 47.003, "kff1005": 18.0, "kd": 40.0}
	if m := *statsSummary(rows, time.Time{}, nil).MovingMs; m != 20000 {
		t.Fatalf("moving %d", m)
	}
}

func TestRouteStatsCarSpeedWinsElseGPS(t *testing.T) {
	both := statsSummary(statsDrive(3, 10, 40, func(i int) map[string]interface{} { return map[string]interface{}{"kff1001": 39.0 + float64(i)} }), time.Time{}, nil)
	if *both.SpeedSource != "obd" {
		t.Fatalf("both: %v", *both.SpeedSource)
	}
	zeros := statsSummary(statsDrive(3, 10, 0, func(i int) map[string]interface{} { return map[string]interface{}{"kff1001": 30.0 + float64(i)} }), time.Time{}, nil)
	if *zeros.SpeedSource != "gps" || *zeros.MaxKmh != 32 || *zeros.DistanceKm <= 0.2 {
		t.Fatalf("zeros: %v %v %v", *zeros.SpeedSource, *zeros.MaxKmh, *zeros.DistanceKm)
	}
}

func TestRouteStatsZeroPaddedPIDs(t *testing.T) {
	s := statsSummary(statsRows{statsAt(0): {"k0d": 10.0, "k0c": 900.0}, statsAt(10): {"k0d": 50.0, "k0c": 3100.0}}, time.Time{}, nil)
	if *s.MaxKmh != 50 || *s.MaxRpm != 3100 || !s.MaxRpmAt.Equal(statsAt(10)) {
		t.Fatalf("got %v %v %v", *s.MaxKmh, *s.MaxRpm, s.MaxRpmAt)
	}
}

func TestRouteStatsFuelTripCounterAcrossARestart(t *testing.T) {
	counter := []float64{0.5, 0.6, 0.7, 0.05, 0.15}
	s := statsSummary(statsDrive(5, 10, 40, func(i int) map[string]interface{} { return map[string]interface{}{"kff1271": counter[i]} }), time.Time{}, nil)
	near(t, "litres", s.FuelLitres, 0.3, 1e-9) // 0.5→0.7, restart, 0.05→0.15
	if *s.FuelSource != "trip" {
		t.Fatalf("source %v", *s.FuelSource)
	}
}

func TestRouteStatsFuelFlowAndPer100km(t *testing.T) {
	s := statsSummary(statsDrive(37, 10, 40, func(int) map[string]interface{} { return map[string]interface{}{"kff125d": 3.6} }), time.Time{}, nil)
	near(t, "litres", s.FuelLitres, 0.36, 1e-9) // 3.6 L/h for 360 s
	near(t, "consumption", s.Consumption, 0.36 / *s.DistanceKm * 100, 1e-9)
	if *s.FuelSource != "flow" {
		t.Fatalf("source %v", *s.FuelSource)
	}
}

func TestRouteStatsNoConsumptionUnderAKilometre(t *testing.T) {
	s := statsSummary(statsDrive(5, 10, 40, func(i int) map[string]interface{} { return map[string]interface{}{"kff1271": float64(i) * 0.01} }), time.Time{}, nil)
	if s.FuelLitres == nil || s.Consumption != nil {
		t.Fatalf("litres %v, consumption %v", deref(s.FuelLitres), deref(s.Consumption))
	}
}

func TestRouteStatsSpeedProfile(t *testing.T) {
	rows := statsRows{statsAt(0): {"kd": 10.0}, statsAt(5): {"kd": 20.0}, statsAt(10): {"kd": 40.0}, statsAt(300): {"kd": 60.0}}
	p := statsSummary(rows, time.Time{}, nil).SpeedProfile
	if len(p) != SpeedProfilePoints || *p[0] != 15 || *p[1] != 40 || p[2] != nil || *p[SpeedProfilePoints-1] != 60 {
		t.Fatalf("profile %v", p)
	}
	if p := statsSummary(statsRows{statsAt(0): {"kff1006": 47.0}, statsAt(9): {"kff1006": 47.1}}, time.Time{}, nil).SpeedProfile; p == nil || len(p) != 0 {
		t.Fatalf("no speed: %v", p)
	}
}

func TestRouteStatsJSONNamesAsTheFrontendHasThem(t *testing.T) {
	out, _ := json.Marshal(statsSummary(statsDrive(2, 10, 0, nil), time.Time{}, nil))
	for _, want := range []string{`"records":2`, `"distanceKm":0`, `"durationMs":10000`, `"movingMs":0`, `"avgKmh":null`, `"maxKmh":null`, `"maxKmhAt":null`, `"speedSource":null`, `"maxRpm":null`, `"fuelLitres":null`, `"consumption":null`, `"speedProfile":[0`} {
		if !strings.Contains(string(out), want) {
			t.Fatalf("%s not in %s", want, out)
		}
	}
}
