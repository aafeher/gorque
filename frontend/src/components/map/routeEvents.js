// The Events layer of the map (R8): where the route reached its top speed and its highest
// revs, and where the car stood for a minute or more on the way. Plain functions, no Vue,
// so they can be tested on their own; the words and numbers are in the language on show.
import { dateFormat, numberFormat } from '../../i18n/locale.js';
import { t } from '../../i18n/index.js';
import {
  MOVING_KMH,
  haversineKm,
  speedKeyFor,
  summarizeRoute,
  toRecords,
} from '../routes/routeStats.js';
import { trackAt } from './routeSpeed.js';

// A stop: standing (under MOVING_KMH) for this long at least.
export const STOP_MIN_MS = 60000;
// Two standing readings this far apart are not one stop: the car moved in between.
const STOP_MOVED_KM = 0.1;

// The stops on the way: runs of standing readings between the first moving one and the
// last, from the first standing reading to the next moving one. Standing before the drive
// begins (warming up) and after it ends (parked) is where the route starts and ends, not a
// stop. records: from toRecords; key: the speed to go by (speedKeyFor). [{ from, to, ms }]
export function findStops(records, key) {
  const read = records.filter((record) => record[key] !== null);
  const moving = (record) => record[key] >= MOVING_KMH;
  const first = read.findIndex(moving);
  const last = read.findLastIndex(moving);
  if (first < 0) return [];

  const stops = [];
  let from = null;
  let previous = null;
  const end = (to) => {
    if (from !== null && to - from >= STOP_MIN_MS) stops.push({ from, to, ms: to - from });
    from = null;
  };
  for (let i = first; i <= last; i++) {
    const record = read[i];
    if (moving(record)) {
      end(record.t);
    } else {
      const moved =
        from !== null &&
        previous?.fix &&
        record.fix &&
        haversineKm(previous.fix[0], previous.fix[1], record.fix[0], record.fix[1]) > STOP_MOVED_KM;
      if (moved) end(previous.t);
      if (from === null) from = record.t;
    }
    previous = record;
  }
  return stops;
}

// The events of a route, most telling first (top speed, top revs, then the stops, longest
// first): [{ kind: 'maxSpeed' | 'maxRpm' | 'stop', t, lngLat, value?, ms? }]. Only those the
// map can place: track is speedRoute's, with the times of the fixes.
export function routeEvents(data, track) {
  if (!track?.length) return [];
  const stats = summarizeRoute(data);
  const records = toRecords(data);
  const events = [];
  const add = (event) => {
    const at = trackAt(track, event.t);
    if (at) events.push({ ...event, lngLat: at.lngLat });
  };
  if (stats.maxKmhAt) add({ kind: 'maxSpeed', t: stats.maxKmhAt.getTime(), value: stats.maxKmh });
  if (stats.maxRpmAt) add({ kind: 'maxRpm', t: stats.maxRpmAt.getTime(), value: stats.maxRpm });
  const stops = findStops(records, speedKeyFor(records)).sort((a, b) => b.ms - a.ms);
  for (const stop of stops) add({ kind: 'stop', t: stop.from, ms: stop.ms });
  return events;
}

const clock = dateFormat({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const whole = numberFormat({ maximumFractionDigits: 0 });

// "1:04", "1:02:05": how long a stop took, as a clock shows it.
export function stopClock(ms) {
  const seconds = Math.round(ms / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
// "1 min 4 s", read out.
function stopSpoken(ms) {
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const parts = [];
  if (minutes >= 60) parts.push(t('map.event.hours', { n: Math.floor(minutes / 60) }));
  if (minutes % 60) parts.push(t('map.event.minutes', { n: minutes % 60 }));
  if (seconds % 60) parts.push(t('map.event.seconds', { n: seconds % 60 }));
  return parts.join(' ');
}

// What an event says beside its mark ("114 km/h · 12:49", "Stop 1:04 · 12:59"), and its
// name for screen readers ("Max speed: 114 km/h, at 12:49").
export function eventText(event) {
  const time = clock.format(event.t);
  if (event.kind === 'stop') {
    return {
      label: t('map.event.stopLabel', { duration: stopClock(event.ms), time }),
      name: t('map.event.stopName', { duration: stopSpoken(event.ms), time }),
    };
  }
  const value =
    event.kind === 'maxSpeed'
      ? `${whole.format(event.value)} km/h`
      : `${whole.format(event.value)} ${t('unit.rpm')}`;
  return {
    label: `${value} · ${time}`,
    name: t(`map.event.${event.kind}Name`, { value, time }),
  };
}

// Where each label goes beside its mark, so labels cover neither each other, nor marks,
// nor what lies over the map (its buttons, the legend), and stay inside it. Greedy, in the
// order given (the most telling first): right of the mark, left, above, below; a label
// with no room left is left out (its mark still says it, on hover and to screen readers).
// items: [{ x, y, w, h }] (mark centre, label size); keepOut: [{ left, top, right, bottom }];
// size: { width, height }. Returns 'right' | 'left' | 'top' | 'bottom' | null for each.
export const MARK_PX = 24;
const GAP_PX = 2;
export function placeLabels(items, { keepOut = [], size, mark = MARK_PX } = {}) {
  const half = mark / 2;
  const marks = items.map(({ x, y }) => ({
    left: x - half,
    top: y - half,
    right: x + half,
    bottom: y + half,
  }));
  const taken = [...keepOut];
  const overlaps = (a, b) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const inside = (r) =>
    r.left >= 0 && r.top >= 0 && r.right <= size.width && r.bottom <= size.height;
  return items.map(({ x, y, w, h }, index) => {
    const at = {
      right: { left: x + half + GAP_PX, top: y - h / 2 },
      left: { left: x - half - GAP_PX - w, top: y - h / 2 },
      top: { left: x - w / 2, top: y - half - GAP_PX - h },
      bottom: { left: x - w / 2, top: y + half + GAP_PX },
    };
    for (const [side, { left, top }] of Object.entries(at)) {
      const rect = { left, top, right: left + w, bottom: top + h };
      if (!inside(rect)) continue;
      if (taken.some((other) => overlaps(rect, other))) continue;
      if (marks.some((other, i) => i !== index && overlaps(rect, other))) continue;
      taken.push(rect);
      return side;
    }
    return null;
  });
}
