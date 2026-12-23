// The replay's clock (R10): plain functions over the times of the route's readings (epoch
// ms, oldest first), so they can be tested on their own.
import { MAX_GAP_MS } from '../routes/routeStats.js';

// A silence longer than this (no reading at all: Torque paused, or the phone lost the car)
// is skipped; a stop with the logging on is played as it was.
export const SKIP_MS = MAX_GAP_MS;
// The scrubber's keys: an arrow moves 5 s of the route, Page Up and Page Down a tenth of it.
export const KEY_STEP_MS = 5000;

// Where Play starts: where the replay is, unless that is outside the stretch it plays
// [from, to] or at its end; then at the stretch's start.
export function playFrom(at, from, to) {
  return Number.isFinite(at) && at >= from && at < to ? at : from;
}

// The index of the last reading at or before t, -1 before the first.
function lastAtOrBefore(times, t) {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

// The replay ms of the route on from at, within [from, to]: { t, ended }. Out of the
// stretch (another one was picked meanwhile) it goes to the stretch's start; into a silence,
// to its end; at the stretch's end it stops there.
export function advance(times, at, ms, from, to) {
  if (!Number.isFinite(at) || at < from || at > to) return { t: from, ended: false };
  let t = at + ms;
  const i = lastAtOrBefore(times, t);
  if (i >= 0 && i + 1 < times.length && times[i] < t && times[i + 1] - times[i] > SKIP_MS) {
    t = times[i + 1];
  }
  if (t >= to) return { t: to, ended: true };
  return { t, ended: false };
}

// The scrubber's keys: where a key moves the replay from at, within the route [start, end];
// null for any other key.
export function stepTo(key, at, start, end) {
  const page = (end - start) / 10;
  const moves = {
    ArrowRight: at + KEY_STEP_MS,
    ArrowUp: at + KEY_STEP_MS,
    ArrowLeft: at - KEY_STEP_MS,
    ArrowDown: at - KEY_STEP_MS,
    PageUp: at + page,
    PageDown: at - page,
    Home: start,
    End: end,
  };
  if (!(key in moves)) return null;
  return Math.min(end, Math.max(start, moves[key]));
}
