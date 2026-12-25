package middlewares

import (
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"os"
	"strings"
	"time"
)

// CORS returns a middleware handler to configure Cross-Origin Resource Sharing policies for incoming HTTP requests.
// In development it allows every origin. Otherwise it allows the origins in CORS_ORIGINS, a
// comma-separated list. With none set it lets every request through as it is: the app calls the
// API from its own origin, which needs no CORS.
func CORS() gin.HandlerFunc {

	corsConfig := cors.Config{
		AllowMethods:     []string{"GET", "POST", "PUT"},
		AllowHeaders:     []string{"Authorization", "Content-Type"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}

	if os.Getenv("ENV") == "development" {
		corsConfig.AllowAllOrigins = true
	} else {
		origins := corsOrigins(os.Getenv("CORS_ORIGINS"))
		if len(origins) == 0 {
			return func(c *gin.Context) { c.Next() }
		}
		corsConfig.AllowOrigins = origins
	}

	return cors.New(corsConfig)
}

// corsOrigins splits a comma-separated list of origins, leaving out the empty items.
func corsOrigins(value string) []string {
	var origins []string
	for _, origin := range strings.Split(value, ",") {
		if origin = strings.TrimSpace(origin); origin != "" {
			origins = append(origins, origin)
		}
	}
	return origins
}
