// The route for the map, cut into pieces by speed: consecutive stretches in the same speed
// band become one line, so the map colours them with a plain lookup (no line gradient).
// A long silence on the move or a GPS jump becomes a "gap" piece, drawn dashed. Plain
// functions, no Vue, so they can be tested on their own.
import {
  MAX_GAP_MS,
  MAX_PLAUSIBLE_KMH,
  haversineKm,
  speedKeyFor,
  toRecords,
} from '../routes/routeStats.js';

// Lower limits of the bands 2–5 in km/h (band 1 is below 30). The colours are the
// --color-speed-1 … -5 tokens.
export const SPEED_LIMITS = [30, 50, 70, 90];
export const SPEED_BANDS = [
  { band: 1, from: '0', spoken: 'under 30 km/h' },
  { band: 2, from: '30', spoken: '30 to 50 km/h' },
  { band: 3, from: '50', spoken: '50 to 70 km/h' },
  { band: 4, from: '70', spoken: '70 to 90 km/h' },
  { band: 5, from: '90+', spoken: '90 km/h and over' },
];

// The band property of a piece: 1–5 by speed, 0 for no speed reading, -1 when the route
// has no speed at all (drawn in the accent colour, no legend).
export const BAND_UNKNOWN = 0;
export const BAND_PLAIN = -1;

export function speedBand(kmh) {
  if (kmh === null || kmh === undefined || !Number.isFinite(kmh)) return BAND_UNKNOWN;
  let band = 1;
  for (const limit of SPEED_LIMITS) if (kmh >= limit) band++;
  return band;
}

const lngLat = (record) => [record.fix[1], record.fix[0]];

// A silence counts as a gap only if the car moved meanwhile: the path between is unknown.
// Standing still with the phone quiet (a stop at the lights, a parked car) is not a gap.
const GAP_MIN_KM = 0.1;

function isGap(a, b) {
  const ms = b.t - a.t;
  const km = haversineKm(a.fix[0], a.fix[1], b.fix[0], b.fix[1]);
  if (ms > MAX_GAP_MS && km >= GAP_MIN_KM) return true;
  return ms > 0 && km / (ms / 3600000) > MAX_PLAUSIBLE_KMH;
}

// data: the records of GET /data. Returns
// { route: GeoJSON FeatureCollection, points: [[lng, lat], …] in time order,
//   startAt, endAt: Dates of the first and last fix (null without fixes),
//   source: 'obd' | 'gps' | null, bands: [1–5 present], hasUnknown, hasGap }.
export function speedRoute(data) {
  const records = toRecords(data);
  const fixes = records.filter((r) => r.fix);
  const key = speedKeyFor(records);
  const speedAt = (record) => record[key];
  const hasSpeed = fixes.some((r) => speedAt(r) !== null);

  const features = [];
  let current = null;
  for (let i = 1; i < fixes.length; i++) {
    const a = fixes[i - 1];
    const b = fixes[i];
    const gap = isGap(a, b);
    let band = BAND_PLAIN;
    if (hasSpeed && !gap) {
      const speeds = [speedAt(a), speedAt(b)].filter((v) => v !== null);
      band = speedBand(speeds.length ? speeds.reduce((x, y) => x + y) / speeds.length : null);
    } else if (hasSpeed) {
      band = BAND_UNKNOWN;
    }
    if (current && current.properties.band === band && current.properties.gap === gap) {
      current.geometry.coordinates.push(lngLat(b));
    } else {
      current = {
        type: 'Feature',
        properties: { band, gap },
        geometry: { type: 'LineString', coordinates: [lngLat(a), lngLat(b)] },
      };
      features.push(current);
    }
  }

  const solid = features.filter((f) => !f.properties.gap);
  return {
    route: { type: 'FeatureCollection', features },
    points: fixes.map(lngLat),
    startAt: fixes.length ? new Date(fixes[0].t) : null,
    endAt: fixes.length ? new Date(fixes[fixes.length - 1].t) : null,
    source: hasSpeed ? (key === 'obdSpeed' ? 'obd' : 'gps') : null,
    bands: [...new Set(solid.map((f) => f.properties.band).filter((b) => b > 0))].sort(),
    hasUnknown: hasSpeed && solid.some((f) => f.properties.band === BAND_UNKNOWN),
    hasGap: features.some((f) => f.properties.gap),
  };
}
