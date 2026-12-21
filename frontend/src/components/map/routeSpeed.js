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
//   track: [{ t, lngLat, kmh, gap }] the same fixes with their time, speed (null without a
//     reading) and whether the step from the fix before is a gap,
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
    track: fixes.map((r, i) => ({
      t: r.t,
      lngLat: lngLat(r),
      kmh: speedAt(r),
      gap: i > 0 && isGap(fixes[i - 1], r),
    })),
    startAt: fixes.length ? new Date(fixes[0].t) : null,
    endAt: fixes.length ? new Date(fixes[fixes.length - 1].t) : null,
    source: hasSpeed ? (key === 'obdSpeed' ? 'obd' : 'gps') : null,
    bands: [...new Set(solid.map((f) => f.properties.band).filter((b) => b > 0))].sort(),
    hasUnknown: hasSpeed && solid.some((f) => f.properties.band === BAND_UNKNOWN),
    hasGap: features.some((f) => f.properties.gap),
  };
}

// Where the car was at time t (epoch ms), from the track of speedRoute: { lngLat, kmh, at }.
// Between two fixes the place is worked out along the straight line between them; across a
// gap, where the path is unknown, it is the nearer fix. Null before the first fix and after
// the last (no position known there).
export function trackAt(track, t) {
  if (!track?.length || !Number.isFinite(t) || t < track[0].t || t > track[track.length - 1].t) {
    return null;
  }
  let lo = 0;
  let hi = track.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  const a = track[lo];
  const b = track[lo + 1];
  if (a.t === t || !b) return { lngLat: a.lngLat, kmh: a.kmh, at: a.t };
  if (b.gap) {
    const near = t - a.t <= b.t - t ? a : b;
    return { lngLat: near.lngLat, kmh: near.kmh, at: near.t };
  }
  const f = (t - a.t) / (b.t - a.t);
  const mix = (x, y) => x + (y - x) * f;
  const kmh = a.kmh === null || b.kmh === null ? (f < 0.5 ? a.kmh : b.kmh) : mix(a.kmh, b.kmh);
  return { lngLat: [mix(a.lngLat[0], b.lngLat[0]), mix(a.lngLat[1], b.lngLat[1])], kmh, at: t };
}
