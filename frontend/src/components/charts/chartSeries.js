import { MAX_GAP_MS } from '../routes/routeStats.js';

/**
 * One metric along a route, for a line chart: [{ x: epoch ms, y: number | null }], oldest
 * first. rows: { [ISO time]: { [key]: value } } as the route data has them.
 *
 * Rows without a reading of the metric are left out, so the line joins the readings there
 * are. Where two readings are more than MAX_GAP_MS apart (no signal, or a metric Torque only
 * works out now and then), a null point between them breaks the line, as the map shows a gap.
 */
export function seriesPoints(rows, key) {
  const points = [];
  for (const [time, row] of Object.entries(rows || {})) {
    const value = row?.[key];
    if (value === undefined || value === null || value === '') continue;
    const y = Number(value);
    const x = new Date(time).getTime();
    if (Number.isFinite(y) && Number.isFinite(x)) points.push({ x, y });
  }
  points.sort((a, b) => a.x - b.x);

  const out = [];
  for (let i = 0; i < points.length; i++) {
    if (i && points[i].x - points[i - 1].x > MAX_GAP_MS) {
      out.push({ x: Math.round((points[i - 1].x + points[i].x) / 2), y: null });
    }
    out.push(points[i]);
  }
  return out;
}

// The time in times (epoch ms, oldest first) nearest to t, among those from min to max
// (the part of the route a zoomed chart shows). Null when none is in that span.
export function nearestTime(times, t, min = -Infinity, max = Infinity) {
  if (!times?.length || !Number.isFinite(t)) return null;
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  let best = null;
  for (const i of [lo - 1, lo]) {
    const at = times[i];
    if (at === undefined || at < min || at > max) continue;
    if (best === null || Math.abs(at - t) < Math.abs(best - t)) best = at;
  }
  return best;
}
