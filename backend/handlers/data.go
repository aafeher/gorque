package handlers

import (
	"net/http"
	"strconv"
	"time"

	"github.com/aafeher/gorque/models"
	"github.com/gin-gonic/gin"
)

// sessionOfQuery finds the user's session named by the device-id and session-id query
// parameters; when it can't, it has answered the request and returns false.
func sessionOfQuery(c *gin.Context) (models.Session, bool) {
	user, ok := GetUserFromContext(c)
	if !ok {
		return models.Session{}, false
	}

	deviceID := c.Query("device-id")
	if deviceID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "device ID is required"})
		return models.Session{}, false
	}

	sessionID := c.Query("session-id")
	if sessionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "session not found"})
		return models.Session{}, false
	}

	session, err := models.SessionGetByIdentifiers(sessionID, deviceID, user.ID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return models.Session{}, false
	}
	return session, true
}

// msParam reads an optional time given in epoch milliseconds.
func msParam(c *gin.Context, name string) (*time.Time, bool) {
	value := c.Query(name)
	if value == "" {
		return nil, true
	}
	ms, err := strconv.ParseInt(value, 10, 64)
	if err != nil {
		return nil, false
	}
	at := time.UnixMilli(ms).UTC()
	return &at, true
}

// dataQuery reads the optional parameters of GET /data: fields (comma-separated keys) and
// from / to (epoch ms, to left out). When they don't make sense it has answered the request
// and returns false.
func dataQuery(c *gin.Context) (models.SessionDataQuery, bool) {
	var q models.SessionDataQuery
	if list, given := c.GetQuery("fields"); given {
		fields, err := models.ParseFieldList(list)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return q, false
		}
		q.Fields = fields
	}
	from, okFrom := msParam(c, "from")
	to, okTo := msParam(c, "to")
	if !okFrom || !okTo || (from != nil && to != nil && !from.Before(*to)) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "from and to must be epoch milliseconds, from before to"})
		return q, false
	}
	q.From, q.To = from, to
	return q, true
}

// GetData retrieves time-series data for a specific user, device, and session within a defined time range.
// It verifies the user, extracts query parameters, validates session existence, and queries the InfluxDB instance.
// The response includes data, GPS coordinates, and the center point of the captured coordinates.
// Optional: fields (only those fields, without the tags) and from / to (only that stretch, in
// epoch ms), so a page can load a route piece by piece.
func GetData(c *gin.Context) {
	session, ok := sessionOfQuery(c)
	if !ok {
		return
	}
	q, ok := dataQuery(c)
	if !ok {
		return
	}

	data, coords, center, err := session.GetSessionDataFor(q)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":   data,
		"coords": coords,
		"center": center,
	})
}

// GetDataFields tells how many readings each field of a route has, the window they are read
// from and the time of the first and the last of them (epoch ms; null without readings):
// what GET /data has to send, before it is sent.
func GetDataFields(c *gin.Context) {
	session, ok := sessionOfQuery(c)
	if !ok {
		return
	}

	counts, span, err := session.GetFieldCounts()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	from, to := session.DataWindow()
	var first, last *int64
	if span != nil {
		f, l := span.First.UnixMilli(), span.Last.UnixMilli()
		first, last = &f, &l
	}
	c.JSON(http.StatusOK, gin.H{
		"fields": counts,
		"from":   from.UnixMilli(),
		"to":     to.UnixMilli(),
		"first":  first,
		"last":   last,
	})
}
