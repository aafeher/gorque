// The routes compared on one chart (12.3, R17): each metric's readings lined up by the
// distance driven or by the time since the start, so the same stretch of road (or the same
// minute of the drive) sits at the same place for every route. Plain functions, no Vue, so
// they can be tested on their own.
import {
  KEYS,
  MAX_GAP_MS,
  MAX_PLAUSIBLE_KMH,
  haversineKm,
  toRecords,
} from '../routes/routeStats.js';

export const ALIGNS = ['distance', 'time'];

// A metric of one route under another key: Torque writes the car's speed as kd or k0d, the
// revs as kc or k0c. The key itself when the route has it, else one that means the same.
export function keyFor(counts, key) {
  if (counts?.[key] > 0) return key;
  const same = Object.values(KEYS).find((keys) => keys.includes(key));
  return same?.find((other) => counts?.[other] > 0) || key;
}

// How far the car had come at each fix: [{ t, km }], oldest first, from the GPS positions
// (GPS jumps left out). Empty without two fixes.
export function distanceAlong(data) {
  const fixes = toRecords(data).filter((r) => r.fix);
  if (fixes.length < 2) return [];
  const along = [{ t: fixes[0].t, km: 0 }];
  let km = 0;
  for (let i = 1; i < fixes.length; i++) {
    const a = fixes[i - 1];
    const b = fixes[i];
    const step = haversineKm(a.fix[0], a.fix[1], b.fix[0], b.fix[1]);
    const hours = (b.t - a.t) / 3600000;
    if (!(hours > 0 && step / hours > MAX_PLAUSIBLE_KMH)) km += step;
    along.push({ t: b.t, km });
  }
  return along;
}

// The first index of a sorted list whose value is not below v.
function lowerBound(list, v, of) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (of(list[mid]) < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Where the car was at time t: km along, between the fixes on either side; before the first
// fix 0, after the last the whole way.
export function kmAtTime(along, t) {
  if (!along.length) return null;
  const i = lowerBound(along, t, (p) => p.t);
  if (i === 0) return 0;
  if (i >= along.length) return along[along.length - 1].km;
  const a = along[i - 1];
  const b = along[i];
  return b.t === a.t ? b.km : a.km + ((b.km - a.km) * (t - a.t)) / (b.t - a.t);
}

// When the car had come km along: the first moment it got there.
export function timeAtKm(along, km) {
  if (!along.length || km < 0 || km > along[along.length - 1].km) return null;
  const i = lowerBound(along, km, (p) => p.km);
  if (i === 0) return along[0].t;
  const a = along[i - 1];
  const b = along[i];
  return b.km === a.km ? b.t : a.t + ((b.t - a.t) * (km - a.km)) / (b.km - a.km);
}

// A route ready for the charts: its readings in time order, where its x starts, and how far
// it got. start: the first reading's time.
export function prepareRoute(data) {
  const times = Object.keys(data || {})
    .map((time) => new Date(time).getTime())
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const along = distanceAlong(data);
  return {
    start: times.length ? times[0] : null,
    end: times.length ? times[times.length - 1] : null,
    along,
    km: along.length ? along[along.length - 1].km : null,
  };
}

// The x of a moment of the route: km driven, or minutes since its first reading.
export function xAtTime(prepared, t, align) {
  if (align === 'distance') return prepared.along.length ? kmAtTime(prepared.along, t) : null;
  return prepared.start === null ? null : (t - prepared.start) / 60000;
}
// And back: the moment of the route at x (null past its end, or by distance without GPS).
export function timeAtX(prepared, x, align) {
  if (align === 'distance') return timeAtKm(prepared.along, x);
  if (prepared.start === null) return null;
  const t = prepared.start + x * 60000;
  return t <= prepared.end ? t : null;
}

// One metric of one route as points [{ x, y }] in time order, x by align; a null y where two
// readings are more than MAX_GAP_MS apart breaks the line. Empty by distance without GPS.
export function alignedPoints(data, key, prepared, align) {
  if (align === 'distance' && !prepared.along.length) return [];
  const readings = [];
  for (const [time, row] of Object.entries(data || {})) {
    const value = row?.[key];
    if (value === undefined || value === null || value === '') continue;
    const y = Number(value);
    const t = new Date(time).getTime();
    if (Number.isFinite(y) && Number.isFinite(t)) readings.push({ t, y });
  }
  readings.sort((a, b) => a.t - b.t);
  const points = [];
  for (let i = 0; i < readings.length; i++) {
    const { t, y } = readings[i];
    if (i && t - readings[i - 1].t > MAX_GAP_MS) points.push({ x: null, y: null });
    points.push({ x: xAtTime(prepared, t, align), y, t });
  }
  return points;
}

// A route's reading at moment t (of alignedPoints): the nearest one, if within `within` ms;
// else null (no reading near then).
export const READING_MS = 15000;
export function readingAt(points, t, within = READING_MS) {
  if (t === null || !Number.isFinite(t)) return null;
  const real = points.filter((p) => p.x !== null);
  if (!real.length) return null;
  const i = lowerBound(real, t, (p) => p.t);
  let best = null;
  for (const p of [real[i - 1], real[i]]) {
    if (p && (best === null || Math.abs(p.t - t) < Math.abs(best.t - t))) best = p;
  }
  return best && Math.abs(best.t - t) <= within ? best : null;
}

// The metric a key is one name of (kd and k0d are both the car's speed): the first key of
// its group, else the key itself.
export function canonicalKey(key) {
  return Object.values(KEYS).find((keys) => keys.includes(key))?.[0] || key;
}

// Round axis numbers from min to max, the first at or below min, the last at or above max:
// `count` steps of one of `sizes` × 10ⁿ.
function ticksOf(min, max, count, sizes = [1, 2, 2.5, 4, 5, 10]) {
  const raw = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = sizes.map((m) => m * power).find((s) => s >= raw * 0.9999);
  const first = Math.floor(min / step) * step;
  const ticks = [];
  for (let v = first; v < max + step * 0.999; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}
// Two or three steps, whichever wastes less room above the highest reading.
export function niceTicks(min, max) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (max <= min) max = min + 1;
  const waste = (ticks) => (ticks[ticks.length - 1] - max) / (ticks[ticks.length - 1] - ticks[0]);
  const [two, three] = [ticksOf(min, max, 2), ticksOf(min, max, 3)];
  return waste(three) < waste(two) - 0.05 ? three : two;
}

// The y range of a chart: from 0 (or the lowest reading, when one is below 0) to the
// highest, as round ticks.
export function yTicks(series) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const points of series) {
    for (const p of points) {
      if (p.y === null) continue;
      if (p.y < lo) lo = p.y;
      if (p.y > hi) hi = p.y;
    }
  }
  if (lo === Infinity) return [0, 1];
  return niceTicks(Math.min(0, lo), hi);
}

// The x axis' numbers from 0 to max, steps of 1, 2 or 5 × 10ⁿ (0.5 km, 2 min), at most
// `count` steps, none past max.
export function xTicks(max, count = 6) {
  if (!(max > 0)) return [0];
  return ticksOf(0, max, Math.max(1, count), [1, 2, 5, 10]).filter((v) => v <= max * 1.0001);
}
