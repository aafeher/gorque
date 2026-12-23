package models

import "testing"

// The weight is kept with the rest of the profile, and a later profile upload replaces it.
func TestDeviceProfileKeepsTheWeight(t *testing.T) {
	statsTestSetup(t, nil)
	if err := DeviceCreateOrUpdate(&Device{DeviceID: "car", UserID: 7, ProfileName: "Car", ProfileWeight: 1600}); err != nil {
		t.Fatal(err)
	}
	if err := DeviceCreateOrUpdate(&Device{DeviceID: "car", UserID: 7, ProfileName: "Car", ProfileWeight: 1450, ProfileVe: 85}); err != nil {
		t.Fatal(err)
	}
	device, err := DeviceGetByDeviceID(7, "car")
	if err != nil {
		t.Fatal(err)
	}
	if device.ProfileWeight != 1450 || device.ProfileVe != 85 {
		t.Errorf("weight %v, VE %v; want 1450, 85", device.ProfileWeight, device.ProfileVe)
	}
}
