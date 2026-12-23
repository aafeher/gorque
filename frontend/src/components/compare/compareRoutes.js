// Routes side by side (R17): which are picked, under which letter, and what their figures
// say next to each other. Plain functions, no Vue, so they can be tested on their own.
import { numberFormat } from '../../i18n/locale.js';
import { t } from '../../i18n/index.js';

// Two to four routes of one vehicle, each under a letter of its own. A letter stays with its
// route while others come and go, and so do its colour and line style: a route taken off
// leaves its letter free for the next one added.
export const LETTERS = ['a', 'b', 'c', 'd'];
export const MAX_ROUTES = LETTERS.length;
export const letterOf = (slot) => slot.letter.toUpperCase();

// The picked routes in the URL (?a=…&b=…), in letter order: [{ letter, id }]. A route named
// twice counts once, under its first letter.
export function slotsOf(query) {
  const seen = new Set();
  const slots = [];
  for (const letter of LETTERS) {
    const raw = query?.[letter];
    const id = Array.isArray(raw) ? raw[0] : raw;
    if (!id || seen.has(String(id))) continue;
    seen.add(String(id));
    slots.push({ letter, id: String(id) });
  }
  return slots;
}

// The query with the route added under the first free letter; null when it is in already or
// four are.
export function withRoute(query, id) {
  const slots = slotsOf(query);
  if (slots.some((slot) => slot.id === String(id))) return null;
  const free = LETTERS.find((letter) => !slots.some((slot) => slot.letter === letter));
  if (!free) return null;
  return { ...clean(query, slots), [free]: String(id) };
}

export function withoutLetter(query, letter) {
  const slots = slotsOf(query).filter((slot) => slot.letter !== letter);
  return clean(query, slots);
}

// Only the routes that are in (no doubles, no empty letters), the rest of the query kept.
function clean(query, slots) {
  const rest = Object.fromEntries(
    Object.entries(query || {}).filter(([key]) => !LETTERS.includes(key))
  );
  for (const slot of slots) rest[slot.letter] = slot.id;
  return rest;
}

// Routes about as long as this one (within 15 %), the most alike first, for the route picker:
// the same drive on another day, likely. Routes under a minute are left out.
export function similarRoutes(routes, statsById, id, { except = [], limit = 5 } = {}) {
  const km = statsById?.[id]?.distanceKm;
  if (!(km > 0)) return [];
  return (routes || [])
    .filter((route) => route.id !== id && !except.includes(route.id) && !route.short)
    .map((route) => ({ route, km: statsById?.[route.id]?.distanceKm }))
    .filter(({ km: other }) => other > 0 && Math.abs(other - km) <= km * 0.15)
    .sort((a, b) => Math.abs(a.km - km) - Math.abs(b.km - km) || b.route.start - a.route.start)
    .slice(0, limit)
    .map(({ route }) => route);
}

// The tiles (R17): each figure of the routes next to each other. better: which way is better
// (low, high), or null for a figure that is neither (a longer route is not a worse one).
// digits: as the tile writes it; the comparing is done on what it shows.
export const COMPARE_TILES = [
  { id: 'distance', label: 'distance', key: 'distanceKm', unit: 'km', digits: 1, better: null },
  {
    id: 'duration',
    label: 'duration',
    key: 'durationMs',
    unit: 'min',
    digits: 0,
    better: 'low',
    // Whole minutes elapsed, as the route list counts them.
    value: (ms) => Math.floor(ms / 60000),
  },
  { id: 'avg-speed', label: 'avgSpeed', key: 'avgKmh', unit: 'km/h', digits: 0, better: 'high' },
  { id: 'max-speed', label: 'maxSpeed', key: 'maxKmh', unit: 'km/h', digits: 0, better: null },
  {
    id: 'consumption',
    label: 'consumption',
    key: 'consumption',
    unit: 'L/100 km',
    digits: 1,
    better: 'low',
  },
  { id: 'max-rpm', label: 'maxRpm', key: 'maxRpm', unit: 'rpm', digits: 0, better: null },
];

const formats = [
  numberFormat({ maximumFractionDigits: 0 }),
  numberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 }),
];
const round = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;
const unitText = (unit) => (unit === 'min' ? t('unit.min') : unit === 'rpm' ? t('unit.rpm') : unit);

/**
 * The tiles of the routes picked: [{ id, label, unit, values, caption }]. label: the tile's
 * name in words. values, one per route:
 * { letter, text, best } (text null without the figure). caption: what the figures say
 * together, null with fewer than two of them: "best: A, C", "differ by 9 km/h", or "the same".
 */
export function compareTiles(slots, statsById) {
  return COMPARE_TILES.map((tile) => {
    const values = slots.map((slot) => {
      const raw = statsById?.[slot.id]?.[tile.key];
      const ok = typeof raw === 'number' && Number.isFinite(raw);
      const shown = ok ? round(tile.value ? tile.value(raw) : raw, tile.digits) : null;
      return {
        letter: slot.letter,
        value: shown,
        text: shown === null ? null : formats[tile.digits].format(shown),
        best: false,
      };
    });
    const known = values.filter((v) => v.value !== null);
    let caption = null;
    if (known.length >= 2) {
      const low = Math.min(...known.map((v) => v.value));
      const high = Math.max(...known.map((v) => v.value));
      if (low === high) {
        caption = { kind: 'same', text: t('compare.same') };
      } else if (tile.better) {
        const best = tile.better === 'low' ? low : high;
        for (const v of known) v.best = v.value === best;
        const letters = known.filter((v) => v.best).map((v) => v.letter.toUpperCase());
        caption = { kind: 'best', text: t('compare.best', { routes: letters.join(', ') }) };
      } else {
        const spread = `${formats[tile.digits].format(round(high - low, tile.digits))} ${unitText(tile.unit)}`;
        caption = { kind: 'spread', text: t('compare.spread', { value: spread }) };
      }
    }
    return {
      id: tile.id,
      label: t(`tile.${tile.label}`),
      unit: unitText(tile.unit),
      values,
      caption,
    };
  });
}
