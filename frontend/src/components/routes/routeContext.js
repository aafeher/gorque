import { formatDuration } from './routeFormat.js';
import { numberFormat } from '../../i18n/locale.js';
import { t } from '../../i18n/index.js';

// The context under each summary tile (8.3, design R6): the route next to the ones before
// it. One bar per route, the current one last; under them the average of those routes.
// Plain functions, no Vue, so they can be tested on their own.
export const CONTEXT_SIZE = 10;

const one = numberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
const whole = numberFormat({ maximumFractionDigits: 0 });

// Each tile's figure in the route figures (GET /session/stats) and how it is written.
const TILE_FIGURES = {
  distance: { key: 'distanceKm', format: (v) => `${one.format(v)} km` },
  duration: { key: 'durationMs', format: (v) => formatDuration(v) },
  'avg-speed': { key: 'avgKmh', format: (v) => `${whole.format(v)} km/h` },
  'max-speed': { key: 'maxKmh', format: (v) => `${whole.format(v)} km/h` },
  consumption: { key: 'consumption', format: (v) => `${one.format(v)} L/100 km` },
  'max-rpm': { key: 'maxRpm', format: (v) => `${whole.format(v)} ${t('unit.rpm')}` },
};

// The routes to compare, oldest first: the current one and the drives before it. Routes
// under a minute (a single upload, dimmed in the list) are left out, unless current.
// routes: newest first, as the route list has them.
export function contextRoutes(routes, currentId, size = CONTEXT_SIZE) {
  const index = (routes || []).findIndex((route) => route.id === currentId);
  if (index < 0) return [];
  const earlier = routes
    .slice(index + 1)
    .filter((route) => !route.short)
    .slice(0, size - 1);
  return [...earlier.reverse(), routes[index]];
}

// { [tileId]: { bars, caption, spoken } | null }, or null without figures. bars has
// CONTEXT_SIZE slots, the routes at the end: { id, height (% of the highest), current, title }
// or null for a slot without a route or a figure. A tile gets none when fewer than two of
// the routes have its figure: there is nothing to compare.
export function tileContext(routes, statsById, currentId) {
  if (!statsById) return null;
  const set = contextRoutes(routes, currentId);
  if (set.length < 2) return null;
  const context = {};
  for (const [tileId, { key, format }] of Object.entries(TILE_FIGURES)) {
    const values = set.map((route) => {
      const value = statsById[route.id]?.[key];
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    });
    const known = values.filter((value) => value !== null);
    if (known.length < 2) {
      context[tileId] = null;
      continue;
    }
    const highest = Math.max(...known);
    const mean = known.reduce((sum, value) => sum + value, 0) / known.length;
    const bars = set.map((route, i) =>
      values[i] === null
        ? null
        : {
            id: route.id,
            // the lowest still shows, as in the design
            height: highest > 0 ? Math.max(6, Math.round((values[i] / highest) * 100)) : 6,
            current: route.id === currentId,
            title: `${route.dayLabel}, ${route.range}: ${format(values[i])}`,
          }
    );
    context[tileId] = {
      bars: [...Array(CONTEXT_SIZE - set.length).fill(null), ...bars],
      caption: t('tile.context', { value: format(mean), n: set.length }),
      spoken: t('tile.contextSpoken', { value: format(mean), n: set.length }),
    };
  }
  return context;
}
