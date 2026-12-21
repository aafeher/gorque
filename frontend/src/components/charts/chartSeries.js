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
