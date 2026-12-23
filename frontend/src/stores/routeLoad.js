// Loading a route a piece at a time (R14): first its track, then the speeds and the other
// readings the summary uses, then each chart's metrics in the order of the charts. Plain
// functions, no Vue, so they can be tested on their own; mapStore runs them.
//
// GET /data/fields tells how many readings each field has before any comes, so every piece
// can say how far it is. A piece with many readings comes in stretches of the route's time.
import { KEYS } from '../components/routes/routeStats.js';

// The position: the map's preview of the route.
export const TRACK_KEYS = [...KEYS.lat, ...KEYS.lon];
// The rest of what the tiles, the coloured route, its events and the replay read.
export const SPEED_KEYS = Object.entries(KEYS)
  .filter(([name]) => name !== 'lat' && name !== 'lon')
  .flatMap(([, keys]) => keys);

// About this many readings a request (some 100 kB of JSON), in at most this many stretches.
export const CHUNK_READINGS = 2500;
export const MAX_CHUNKS = 12;

// A reading the charts can draw: a number.
export const isReading = (value) =>
  value !== null && value !== '' && Number.isFinite(Number(value));

// The stretches [from, to) (epoch ms) a piece of `readings` readings is fetched in, oldest
// first: whole seconds, as the rows are merged by the second, together the whole window
// ({ from, to }). Cut evenly between its first and last reading where they are known
// ({ first, last }), so no stretch is only the quiet minutes around the route.
export function planChunks(window, readings) {
  const n = Math.max(1, Math.min(MAX_CHUNKS, Math.ceil(readings / CHUNK_READINGS)));
  const second = (ms) => Math.floor(ms / 1000) * 1000;
  const lo = Number.isFinite(window.first)
    ? Math.max(window.from, second(window.first))
    : window.from;
  const hi = Number.isFinite(window.last)
    ? Math.min(window.to, second(window.last) + 1000)
    : window.to;
  const edges = [window.from];
  for (let i = 1; i < n; i++) {
    const edge = lo + Math.round(((hi - lo) * i) / n / 1000) * 1000;
    if (edge > edges[edges.length - 1] && edge < window.to) edges.push(edge);
  }
  edges.push(window.to);
  return edges.slice(1).map((to, i) => ({ from: edges[i], to }));
}

// The keys of a list that have readings on the route, each once.
export const withReadings = (keys, counts) => [...new Set(keys.filter((key) => counts?.[key] > 0))];

// How many readings of each key the rows have.
export function countReadings(rows, keys) {
  const counts = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const row of Object.values(rows || {})) {
    for (const key of keys) if (isReading(row?.[key])) counts[key]++;
  }
  return counts;
}

// The rows with the new ones merged in, by time: a new object, the old one untouched.
export function mergeRows(data, rows) {
  const merged = { ...data };
  for (const [time, row] of Object.entries(rows || {})) {
    merged[time] = merged[time] ? { ...merged[time], ...row } : { ...row };
  }
  return merged;
}

// The pieces still to load, in order: the track, the speeds, then each chart's metrics.
// A key loaded, on its way (busy) or without readings is left out; so is a piece left
// with no keys. panels: [{ id, keys }], as the charts are laid out.
export function planJobs({ counts, loaded, busy = [], panels = [] }) {
  const taken = new Set([...loaded, ...busy]);
  const jobs = [];
  const add = (id, kind, keys) => {
    const missing = withReadings(keys, counts).filter((key) => !taken.has(key));
    missing.forEach((key) => taken.add(key));
    if (missing.length) jobs.push({ id, kind, keys: missing });
  };
  add('track', 'track', TRACK_KEYS);
  add('speed', 'speed', SPEED_KEYS);
  for (const panel of panels) add(`panel:${panel.id}`, 'panel', panel.keys);
  return jobs;
}

// Whether every key with readings is in.
export const allLoaded = (keys, counts, loaded) =>
  withReadings(keys, counts).every((key) => loaded.has(key));

// How far the loading of some keys is: { loaded, total } readings. A key that is in counts
// in full, even where the rows merged two readings of one second.
export function progressOf(keys, { counts, loaded, points }) {
  let done = 0;
  let total = 0;
  for (const key of withReadings(keys, counts)) {
    total += counts[key];
    done += loaded.has(key) ? counts[key] : Math.min(points[key] || 0, counts[key]);
  }
  return { loaded: done, total };
}

// Where a chart's readings are: ready, loading (now), queued (place 0: it comes next) or
// failed (the loading stopped before them), with { loaded, total } readings.
export function panelLoad(keys, { counts, loaded, points, job, queue, failed }) {
  const missing = withReadings(keys, counts).filter((key) => !loaded.has(key));
  const progress = progressOf(keys, { counts, loaded, points });
  if (!missing.length) return { state: 'ready', ...progress };
  if (job && missing.some((key) => job.keys.includes(key))) {
    return { state: 'loading', ...progress };
  }
  if (failed) return { state: 'failed', ...progress };
  const at = queue.findIndex((next) => missing.some((key) => next.keys.includes(key)));
  return { state: 'queued', place: at < 0 ? 0 : at, ...progress };
}
