package main

import (
	"github.com/aafeher/gorque/handlers"
	"github.com/aafeher/gorque/middlewares"
	"github.com/aafeher/gorque/models"
	"github.com/gin-gonic/gin"
	"log"
	"net/http"
	"os"
	"time"
)

func main() {
	log.SetFlags(log.LstdFlags | log.Lshortfile)
	log.SetOutput(os.Stdout)

	// The key signs the sign-in tokens: with an empty one, anyone could make a valid token.
	if len(middlewares.JWTKey) == 0 {
		log.Fatal("JWT_SECRET_KEY environment variable is not set")
	}

	models.ConnectDatabase()

	err := newRouter().Run(":8080")
	if err != nil {
		return
	}
}

// newRouter sets up the routes. CORS runs on the router itself, not on the route groups, so
// that it also answers the browser's preflight requests: an OPTIONS request matches no route,
// and a group's middleware never sees it.
func newRouter() *gin.Engine {
	r := gin.Default()
	r.Use(middlewares.CORS())

	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status": "ok",
		})
	})

	auth := r.Group("/api/auth")
	auth.Use(middlewares.RateLimitMiddleware(5, 5*time.Minute, 5*time.Minute))
	auth.POST("/register", handlers.Register)
	auth.POST("/login", handlers.Login)

	api := r.Group("/api")
	api.Use(middlewares.JWTAuthMiddleware)
	api.GET("/profile", handlers.GetProfile)
	api.PUT("/profile/name", handlers.UpdateProfileName)
	api.PUT("/profile/password", handlers.UpdateProfilePassword)
	api.POST("/refresh", handlers.RefreshToken)

	api.GET("/configuration", handlers.GetConfiguration)

	api.GET("/device", handlers.GetDeviceList)
	api.GET("/session", handlers.GetSessionList)
	api.GET("/session/stats", handlers.GetSessionStats)
	api.GET("/data", handlers.GetData)
	api.GET("/data/fields", handlers.GetDataFields)

	r.GET("/upload", handlers.Upload)

	return r
}
