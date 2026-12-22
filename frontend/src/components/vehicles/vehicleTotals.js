// A vehicle's totals over all its routes, for the vehicles page (10.1): how many routes,
// since when, how far, how long, and the average consumption. Made from the route list
// (GET /session) and the routes' figures (GET /session/stats), the same figures the route
// list's rows show. Plain functions, no Vue. Numbers, dates and words are in the language
// on show.
import { numberFormat } from '../../i18n/locale.js';
import { t } from '../../i18n/index.js';
import { durationParts, formatDuration } from '../routes/routeFormat.js';
import { formatDay } from '../routes/vehicleProfile.js';

const oneDecimal = numberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
const wholeNumber = numberFormat({ maximumFractionDigits: 0 });

const known = (value) => typeof value === 'number' && Number.isFinite(value);

// "9.3" under 100 km, "308" from there: on a long total a tenth says nothing. Decided on
// the rounded number, so 99.96 is "100", not "100.0".
export function kmText(km) {
  return (Math.round(km * 10) < 1000 ? oneDecimal : wholeNumber).format(km);
}

// routes: rows of toRoutes() (any order); stats: the figures by route id, or null while
// they load or when they couldn't be. A total that no route has a figure for is null.
export function vehicleTotals(routes, stats) {
  const list = routes || [];
  let first = null;
  for (const route of list) if (!first || route.start < first) first = route.start;
  const totals = {
    routes: list.length,
    since: first,
    distanceKm: null,
    withDistance: 0,
    durationMs: null,
    movingMs: null,
    consumption: null,
    withConsumption: 0,
  };
  if (!stats) return totals;
  let km = 0;
  let duration = 0;
  let moving = 0;
  let litres = 0;
  let fuelKm = 0;
  for (const route of list) {
    const figures = stats[route.id];
    if (!figures) continue;
    if (known(figures.distanceKm)) {
      km += figures.distanceKm;
      totals.withDistance += 1;
    }
    if (known(figures.durationMs)) {
      duration += figures.durationMs;
      totals.durationMs = duration;
    }
    if (known(figures.movingMs)) {
      moving += figures.movingMs;
      totals.movingMs = moving;
    }
    // The routes that have a consumption of their own (fuel data, 1 km or more): their
    // litres over their kilometres, so a long drive counts for more than a short one.
    if (known(figures.consumption) && known(figures.fuelLitres) && known(figures.distanceKm)) {
      litres += figures.fuelLitres;
      fuelKm += figures.distanceKm;
      totals.withConsumption += 1;
    }
  }
  if (totals.withDistance) totals.distanceKm = km;
  if (fuelKm > 0) totals.consumption = (litres / fuelKm) * 100;
  return totals;
}

// "42 routes · 308 km" under the vehicle's name in the list; the distance once it is known.
export function vehicleLine(totals) {
  const parts = [t('vehicles.routes', totals.routes)];
  if (totals.distanceKm !== null) parts.push(`${kmText(totals.distanceKm)} km`);
  return parts.join(' · ');
}

// The page's tiles: [{ id, label, parts: [{ value, unit }], note, needsStats }], as the
// route summary has them. needsStats: shown only once the figures are there.
export function totalTiles(totals) {
  const none = [{ value: '—', unit: '' }];
  const distance = totals.distanceKm;
  return [
    {
      id: 'routes',
      label: t('vehicles.tile.routes'),
      parts: [{ value: wholeNumber.format(totals.routes), unit: '' }],
      note: totals.since ? t('vehicles.tile.since', { date: formatDay(totals.since) }) : '',
      needsStats: false,
    },
    {
      id: 'distance',
      label: t('tile.distance'),
      parts: distance === null ? none : [{ value: kmText(distance), unit: 'km' }],
      note:
        distance === null
          ? t('tile.noGps')
          : t('vehicles.tile.perRoute', { km: `${kmText(distance / totals.withDistance)} km` }),
      needsStats: true,
    },
    {
      id: 'time',
      label: t('vehicles.tile.time'),
      parts: totals.durationMs === null ? none : durationParts(totals.durationMs),
      note:
        totals.movingMs === null
          ? ''
          : t('tile.moving', { value: formatDuration(totals.movingMs) }),
      needsStats: true,
    },
    {
      id: 'consumption',
      label: t('tile.consumption'),
      parts:
        totals.consumption === null
          ? none
          : [{ value: oneDecimal.format(totals.consumption), unit: 'L/100 km' }],
      note:
        totals.consumption === null
          ? t('tile.noFuel')
          : t('vehicles.tile.from', totals.withConsumption),
      needsStats: true,
    },
  ];
}
