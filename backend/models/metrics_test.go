package models

import "testing"

func TestMetricsListsEveryItemOnceInOrder(t *testing.T) {
	list := Metrics()
	if len(list) != len(UserDataItems) {
		t.Fatalf("got %d metrics, want %d", len(list), len(UserDataItems))
	}
	seen := map[UserDataCode]bool{}
	for i, metric := range list {
		if seen[metric.Key] {
			t.Errorf("%q listed twice", metric.Key)
		}
		seen[metric.Key] = true
		if i > 0 && list[i-1].Key >= metric.Key {
			t.Errorf("%q comes after %q", metric.Key, list[i-1].Key)
		}
		if metric.Name == "" {
			t.Errorf("%q has no name", metric.Key)
		}
	}
}

func TestMetricsCarryNamesAndUnits(t *testing.T) {
	byKey := map[UserDataCode]Metric{}
	for _, metric := range Metrics() {
		byKey[metric.Key] = metric
	}
	want := map[UserDataCode]Metric{
		"kd": {Key: "kd", Name: "Speed (OBD)", ShortName: "Speed", Unit: "km/h"},
		"kc": {Key: "kc", Name: "Engine RPM", ShortName: "Revs", Unit: "rpm"},
		"k5": {Key: "k5", Name: "Engine Coolant Temperature", ShortName: "Coolant", Unit: "°C"},
	}
	for key, metric := range want {
		if byKey[key] != metric {
			t.Errorf("%q: got %+v, want %+v", key, byKey[key], metric)
		}
	}
}
