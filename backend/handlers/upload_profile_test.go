package handlers

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/aafeher/gorque/models"
	"github.com/gin-gonic/gin"
)

// A profile upload as Torque Pro sends it (made-up values), read into the vehicle's record.
func TestUploadProfileCarriesTheWeight(t *testing.T) {
	gin.SetMode(gin.TestMode)
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest(http.MethodGet, "/upload?eml=a%40b.c&v=9&session=1750000000000&id=car&time=1750000000000"+
		"&profileName=Test+Car&profileFuelType=1&profileWeight=1600.0&profileVe=88.0&profileFuelCost=620.0"+
		"&profileDisplacement=1.8&profileTankCapacity=50.0&profileTankUsed=20.5&profileVehicleType=0"+
		"&profileOdometer=329&profileMPGAdjust=1.0&profileBoostAdjust=0.0&profileDragCoeff=0.3&profileOBDAdjust=1.0", nil)
	var data models.UserDataRequest
	if err := c.ShouldBindQuery(&data); err != nil {
		t.Fatal(err)
	}
	s := NewUploadService()
	fields := s.extractFields(data)
	if kind := s.determineCallType(fields); kind != "profile" {
		t.Fatalf("call type %q, want profile", kind)
	}
	device := models.Device{DeviceID: "car"}
	if err := s.mapFieldsToProfile(&device, fields); err != nil {
		t.Fatal(err)
	}
	if device.ProfileWeight != 1600 {
		t.Errorf("weight %v, want 1600", device.ProfileWeight)
	}
	// profileVe is a prefix of profileVehicleType: each lands in its own column.
	if device.ProfileVe != 88 || device.ProfileVehicleType != 0 || device.ProfileFuelType != 1 || device.ProfileName != "Test Car" {
		t.Errorf("profile %+v", device)
	}
}
