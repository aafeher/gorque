package models

import (
	"errors"
	"strings"
	"sync"
	"testing"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// A database of its own in memory, and samples made up per session instead of InfluxDB.
func statsTestSetup(t *testing.T, samples func(*Session) ([]StatSample, error)) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:"+strings.ReplaceAll(t.Name(), "/", "_")+"?mode=memory&cache=shared"), &gorm.Config{Logger: logger.Discard})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.AutoMigrate(&User{}, &Device{}, &Session{}, &SessionStat{}); err != nil {
		t.Fatal(err)
	}
	keptDB, keptLoad := DBSQLite, loadStatSamples
	DBSQLite, loadStatSamples = db, samples
	t.Cleanup(func() {
		DBSQLite, loadStatSamples = keptDB, keptLoad
		if raw, err := db.DB(); err == nil {
			raw.Close()
		}
	})
}

// loadCount counts the reads per session; they run side by side.
type loadCount struct {
	sync.Mutex
	n map[string]int
}

func (c *loadCount) add(id string) {
	c.Lock()
	defer c.Unlock()
	c.n[id]++
}

func (c *loadCount) of(id string) int {
	c.Lock()
	defer c.Unlock()
	return c.n[id]
}

func statsSessions() []Session {
	return []Session{
		{SessionID: "a", DeviceID: "car", UserID: 7, StartTime: statsAt(0), EndTime: ptr(statsAt(100)), TotalRecords: 11},
		{SessionID: "b", DeviceID: "car", UserID: 7, StartTime: statsAt(0), EndTime: ptr(statsAt(50)), TotalRecords: 6},
	}
}

func TestSessionStatsWorkedOutOnceThenKept(t *testing.T) {
	loads := &loadCount{n: map[string]int{}}
	statsTestSetup(t, func(s *Session) ([]StatSample, error) {
		loads.add(s.SessionID)
		return StatSamplesFromRows(statsDrive(s.TotalRecords, 10, 40, nil)), nil
	})

	first, err := SessionStatsFor(statsSessions())
	if err != nil {
		t.Fatal(err)
	}
	if len(first) != 2 || first["a"].DurationMs != 100000 || first["b"].DurationMs != 50000 || first["a"].Records != 11 {
		t.Fatalf("first: %+v", first)
	}
	var rows []SessionStat
	DBSQLite.Order("session_id").Find(&rows)
	if len(rows) != 2 || rows[0].UserID != 7 || rows[0].SourceRecords != 11 || rows[0].Method != RouteStatsMethod || rows[0].TotalDistance == nil || rows[0].MaxRPM != nil || rows[0].Figures == "" {
		t.Fatalf("kept rows: %+v", rows)
	}

	again, err := SessionStatsFor(statsSessions())
	if err != nil || loads.of("a") != 1 || loads.of("b") != 1 {
		t.Fatalf("again: loads %v, err %v", loads.n, err)
	}
	if *again["a"].DistanceKm != *first["a"].DistanceKm || !again["a"].MaxKmhAt.Equal(*first["a"].MaxKmhAt) || len(again["a"].SpeedProfile) != SpeedProfilePoints {
		t.Fatalf("kept figures differ: %+v", again["a"])
	}
}

func TestSessionStatsWorkedOutAgainAfterNewUploads(t *testing.T) {
	loads := &loadCount{n: map[string]int{}}
	statsTestSetup(t, func(s *Session) ([]StatSample, error) {
		loads.add(s.SessionID)
		return StatSamplesFromRows(statsDrive(s.TotalRecords, 10, 40, nil)), nil
	})
	sessions := statsSessions()
	if _, err := SessionStatsFor(sessions); err != nil {
		t.Fatal(err)
	}
	sessions[1].TotalRecords = 9
	sessions[1].EndTime = ptr(statsAt(80))
	got, err := SessionStatsFor(sessions)
	if err != nil {
		t.Fatal(err)
	}
	if loads.of("a") != 1 || loads.of("b") != 2 || got["b"].Records != 9 || got["b"].DurationMs != 80000 {
		t.Fatalf("loads %v, b %+v", loads.n, got["b"])
	}
	var count int64
	DBSQLite.Model(&SessionStat{}).Count(&count)
	if count != 2 {
		t.Fatalf("%d rows, want the 2 updated in place", count)
	}

	// a new way of working them out: all again
	DBSQLite.Model(&SessionStat{}).Where("1 = 1").Update("method", RouteStatsMethod-1)
	if _, err := SessionStatsFor(sessions); err != nil || loads.of("a") != 2 || loads.of("b") != 3 {
		t.Fatalf("after a method change: loads %v, err %v", loads.n, err)
	}
}

func TestSessionStatsAFailedReadKeepsNothing(t *testing.T) {
	statsTestSetup(t, func(s *Session) ([]StatSample, error) {
		if s.SessionID == "b" {
			return nil, errors.New("influx is down")
		}
		return StatSamplesFromRows(statsDrive(3, 10, 40, nil)), nil
	})
	_, err := SessionStatsFor(statsSessions())
	if err == nil || !strings.Contains(err.Error(), "session b: influx is down") {
		t.Fatalf("err %v", err)
	}
	var count int64
	DBSQLite.Model(&SessionStat{}).Where("session_id = ?", "b").Count(&count)
	if count != 0 {
		t.Fatal("kept figures for a session that could not be read")
	}
}

func TestSessionStatsNoSessions(t *testing.T) {
	statsTestSetup(t, func(*Session) ([]StatSample, error) { t.Fatal("nothing to read"); return nil, nil })
	got, err := SessionStatsFor(nil)
	if err != nil || len(got) != 0 {
		t.Fatalf("got %v, %v", got, err)
	}
}
