package models

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"sync"
	"time"
)

// SessionStat keeps the figures of one session (route_stats.go), so the route list doesn't
// read every route from InfluxDB each time. A row is up to date while the session has as many
// uploads as when it was worked out (SourceRecords) and the calculation is the same
// (Method); otherwise it is worked out again.
type SessionStat struct {
	ID              uint      `gorm:"primarykey;autoIncrement"`
	SessionID       string    `gorm:"column:session_id;index:idx_session_id;not null"`
	UserID          uint      `gorm:"column:user_id;index:idx_session_stats_user_id;not null"`
	TotalDistance   *float64  `gorm:"column:total_distance"`
	MaxSpeed        *float64  `gorm:"column:max_speed"`
	AvgSpeed        *float64  `gorm:"column:avg_speed"`
	MaxRPM          *int      `gorm:"column:max_rpm"`
	AvgRPM          *int      `gorm:"column:avg_rpm"`
	FuelConsumed    *float64  `gorm:"column:fuel_consumed"`
	AvgConsumption  *float64  `gorm:"column:avg_consumption"`
	MaxTemperature  *float64  `gorm:"column:max_temperature"`
	TripDuration    int       `gorm:"column:trip_duration"` // seconds
	DataPointsCount int       `gorm:"column:data_points_count"`
	CalculatedAt    time.Time `gorm:"column:calculated_at;default:CURRENT_TIMESTAMP"`

	// All the figures as the API gives them (RouteStats, JSON).
	Figures string `gorm:"column:figures"`
	// The session's TotalRecords when the figures were worked out.
	SourceRecords int `gorm:"column:source_records"`
	// The calculation the figures come from (RouteStatsMethod).
	Method int `gorm:"column:method"`

	Session Session `gorm:"foreignKey:SessionID;references:SessionID"`
	User    User    `gorm:"foreignKey:UserID;references:ID"`
}

func (SessionStat) TableName() string {
	return "session_stats"
}

// RouteStatsMethod numbers the calculation in route_stats.go: raise it when the figures
// would come out differently, and every kept row is worked out again.
const RouteStatsMethod = 1

// How many sessions are read from InfluxDB at a time when their figures are missing.
const statsParallelLoads = 4

// SQLite takes at most 999 parameters in a query.
const statsQueryBatch = 500

// statsMutex lets one request at a time work out missing figures, so two requests don't
// both read and keep the same session.
var statsMutex sync.Mutex

// loadStatSamples reads the samples of a session; a variable so tests can do without
// InfluxDB.
var loadStatSamples = func(session *Session) ([]StatSample, error) {
	return session.GetStatSamples()
}

// SessionStatsFor gives the figures of each session, keyed by session ID: kept ones while
// they are up to date, the rest worked out from InfluxDB and kept.
func SessionStatsFor(sessions []Session) (map[string]RouteStats, error) {
	statsMutex.Lock()
	defer statsMutex.Unlock()

	kept := make(map[string]SessionStat, len(sessions))
	for from := 0; from < len(sessions); from += statsQueryBatch {
		to := min(from+statsQueryBatch, len(sessions))
		ids := make([]string, 0, to-from)
		for _, session := range sessions[from:to] {
			ids = append(ids, session.SessionID)
		}
		var rows []SessionStat
		if err := DBSQLite.Where("session_id IN ?", ids).Find(&rows).Error; err != nil {
			return nil, err
		}
		for _, row := range rows {
			kept[row.SessionID] = row
		}
	}

	result := make(map[string]RouteStats, len(sessions))
	var stale []Session
	for _, session := range sessions {
		row, ok := kept[session.SessionID]
		if ok && row.Method == RouteStatsMethod && row.SourceRecords == session.TotalRecords && row.Figures != "" {
			var stats RouteStats
			if err := json.Unmarshal([]byte(row.Figures), &stats); err == nil {
				result[session.SessionID] = stats
				continue
			}
		}
		stale = append(stale, session)
	}

	worked := make([]RouteStats, len(stale))
	failed := make([]error, len(stale))
	slots := make(chan struct{}, statsParallelLoads)
	var wg sync.WaitGroup
	for i := range stale {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			slots <- struct{}{}
			defer func() { <-slots }()
			samples, err := loadStatSamples(&stale[i])
			if err != nil {
				failed[i] = fmt.Errorf("session %s: %w", stale[i].SessionID, err)
				return
			}
			worked[i] = SummarizeRoute(samples, stale[i].StartTime, stale[i].EndTime)
		}(i)
	}
	wg.Wait()

	for i, session := range stale {
		if failed[i] != nil {
			return nil, failed[i]
		}
		if err := keepSessionStat(session, worked[i], kept[session.SessionID].ID); err != nil {
			return nil, err
		}
		result[session.SessionID] = worked[i]
	}
	return result, nil
}

// keepSessionStat stores the figures of a session; id is its kept row, 0 for none.
func keepSessionStat(session Session, stats RouteStats, id uint) error {
	figures, err := json.Marshal(stats)
	if err != nil {
		return err
	}
	row := SessionStat{
		ID:              id,
		SessionID:       session.SessionID,
		UserID:          session.UserID,
		TotalDistance:   stats.DistanceKm,
		MaxSpeed:        stats.MaxKmh,
		AvgSpeed:        stats.AvgKmh,
		FuelConsumed:    stats.FuelLitres,
		AvgConsumption:  stats.Consumption,
		TripDuration:    int(stats.DurationMs / 1000),
		DataPointsCount: stats.Records,
		CalculatedAt:    time.Now(),
		Figures:         string(figures),
		SourceRecords:   session.TotalRecords,
		Method:          RouteStatsMethod,
	}
	if stats.MaxRpm != nil {
		row.MaxRPM = ptr(int(*stats.MaxRpm + 0.5))
	}
	if id == 0 {
		return DBSQLite.Create(&row).Error
	}
	return DBSQLite.Save(&row).Error
}

// GetStatSamples reads the values the figures need from InfluxDB, over the same time span
// as GetSessionData, merged by the second as the frontend sees them.
func (session *Session) GetStatSamples() ([]StatSample, error) {
	end := session.StartTime
	if session.EndTime != nil {
		end = *session.EndTime
	}
	conditions := make([]string, 0)
	for _, field := range StatFields() {
		conditions = append(conditions, `r._field == "`+field+`"`)
	}
	query := `from(bucket:"` + os.Getenv("INFLUX_BUCKET") + `")
    |> range(start: ` + session.StartTime.Add(-10*time.Minute).Format(time.RFC3339) + `, stop: ` + end.Add(10*time.Minute).Format(time.RFC3339) + `)
    |> filter(fn: (r) => r._measurement == "gorque_data")
    |> filter(fn: (r) => r.id == "` + session.DeviceID + `")
    |> filter(fn: (r) => r.session == "` + session.SessionID + `")
    |> filter(fn: (r) => ` + strings.Join(conditions, " or ") + `)
    |> keep(columns: ["_time", "_field", "_value"])`

	result, err := DBInflux.QueryAPI(os.Getenv("INFLUX_ORG")).Query(context.Background(), query)
	if err != nil {
		return nil, err
	}
	rows := make(map[time.Time]map[string]interface{})
	for result.Next() {
		record := result.Record()
		at := record.Time().Truncate(time.Second)
		if rows[at] == nil {
			rows[at] = make(map[string]interface{})
		}
		rows[at][record.Field()] = record.Value()
	}
	if result.Err() != nil {
		return nil, result.Err()
	}
	return StatSamplesFromRows(rows), nil
}
