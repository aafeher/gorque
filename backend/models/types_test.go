package models

import (
	"reflect"
	"testing"
)

// The chart settings name metrics by these codes, and the stored readings carry the names
// Torque uploads them under (the form tags of UserDataRequest): the two must be the same,
// or a chart asks for a metric that is never there ("k0d" while Torque sends "kd").
func TestUserDataCodesAreTorqueUploadNames(t *testing.T) {
	uploaded := map[string]bool{}
	fields := reflect.TypeOf(UserDataRequest{})
	for i := 0; i < fields.NumField(); i++ {
		if tag := fields.Field(i).Tag.Get("form"); tag != "" {
			uploaded[tag] = true
		}
	}

	for code, item := range UserDataItems {
		if !uploaded[string(code)] {
			t.Errorf("code %q is not a name Torque uploads", code)
		}
		if item.Http != code {
			t.Errorf("code %q has Http %q", code, item.Http)
		}
	}
}
