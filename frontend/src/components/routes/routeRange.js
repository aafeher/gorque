// A stretch of a route: its records, and its figures in the summary tiles' words.
import { summarizeRoute, summaryTiles } from './routeStats.js';

// The records of GET /data ({ "<ISO time>": row }) from `from` to `to` (epoch ms).
export function rowsBetween(data, from, to) {
  return Object.fromEntries(
    Object.entries(data || {}).filter(([time]) => {
      const t = new Date(time).getTime();
      return t >= from && t <= to;
    })
  );
}

// Distance, time, average and top speed of the stretch: summary tiles ({ id, label, parts }).
export function rangeFigures(data, from, to) {
  const wanted = ['distance', 'duration', 'avg-speed', 'max-speed'];
  return summaryTiles(summarizeRoute(rowsBetween(data, from, to))).filter((tile) =>
    wanted.includes(tile.id)
  );
}
