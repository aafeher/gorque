package models

import "sort"

// Metric is one value Torque can upload, as the charts offer it: its upload code, Torque's
// names for it and its unit.
type Metric struct {
	Key       UserDataCode `json:"key"`
	Name      string       `json:"name"`
	ShortName string       `json:"shortName"`
	Unit      string       `json:"unit"`
}

// Metrics lists every metric of UserDataItems, ordered by code, so the same list comes
// every time.
func Metrics() []Metric {
	list := make([]Metric, 0, len(UserDataItems))
	for code, item := range UserDataItems {
		list = append(list, Metric{
			Key:       code,
			Name:      item.FullName,
			ShortName: item.ShortName,
			Unit:      item.Unit,
		})
	}
	sort.Slice(list, func(i, j int) bool { return list[i].Key < list[j].Key })
	return list
}
