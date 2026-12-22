// Grouping, labels and search for the route list. Plain functions, no Vue, so they can be
// tested on their own. Times are shown in the browser's time zone, numbers and dates in the
// language on show (i18n/locale.js), and so are the words (t): a list made in a computed
// is made again when the language changes.
import { dateFormat, numberFormat } from '../../i18n/locale.js';
import { t } from '../../i18n/index.js';

const timeFormat = dateFormat({
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const shortDay = dateFormat({ weekday: 'short', month: 'short', day: 'numeric' });
const shortDayYear = dateFormat({
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const longDay = dateFormat({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

// YYYY-MM-DD of the local day, used as the group key.
export function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// "Today", "Yesterday", "Sun, Jun 22", or with the year when it is not this year.
export function dayLabel(date, now = new Date()) {
  const key = dayKey(date);
  if (key === dayKey(now)) return t('day.today');
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (key === dayKey(yesterday)) return t('day.yesterday');
  return (date.getFullYear() === now.getFullYear() ? shortDay : shortDayYear).format(date);
}

// "12:44 – 13:18"; a route that ends on a later day gets "+1".
export function timeRange(start, end) {
  const from = timeFormat.format(start);
  if (!end || Number.isNaN(end.getTime())) return from;
  const days = Math.round(
    (new Date(end.getFullYear(), end.getMonth(), end.getDate()) -
      new Date(start.getFullYear(), start.getMonth(), start.getDate())) /
      86400000
  );
  return `${from} – ${timeFormat.format(end)}${days > 0 ? ` +${days}` : ''}`;
}

// [{ value, unit }]: "<1 min", "34 min", "1 h 5 min", "2 h" ("1 óra 5 perc"). Whole minutes
// elapsed, so 34 min 50 s is 34 min. In pieces, so a tile can set the number large.
export function durationParts(ms) {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  const min = t('unit.min');
  if (minutes < 1) return [{ value: '<1', unit: min }];
  if (minutes < 60) return [{ value: String(minutes), unit: min }];
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [{ value: String(hours), unit: t('unit.h') }];
  if (rest) parts.push({ value: String(rest), unit: min });
  return parts;
}
export function formatDuration(ms) {
  return durationParts(ms)
    .map((part) => `${part.value} ${part.unit}`)
    .join(' ');
}

// What a search compares: without case and accents, so "jun" finds "jún." and "Jún.".
export const foldText = (text) =>
  String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// One display row per session, newest first, with the text a search looks in.
export function toRoutes(sessions, now = new Date()) {
  return (sessions || [])
    .filter((session) => !Number.isNaN(new Date(session.StartTime).getTime()))
    .map((session) => {
      const start = new Date(session.StartTime);
      // No end, an unreadable one, or one before the start: show the start time only.
      let end = session.EndTime ? new Date(session.EndTime) : null;
      if (end && (Number.isNaN(end.getTime()) || end < start)) end = null;
      const range = timeRange(start, end);
      const duration = end ? formatDuration(end - start) : '';
      const label = dayLabel(start, now);
      const longDate = longDay.format(start);
      // Read out as one phrase: "Sat, Jun 21, 2025, 12:44 to 13:18, 33 min".
      const [from, to] = range.split(' – ');
      const spokenRange = to ? t('route.spokenRange', { from, to }) : from;
      const spoken = [label, spokenRange, duration].filter(Boolean).join(', ');
      return {
        id: String(session.SessionID),
        spoken,
        session,
        start,
        day: dayKey(start),
        dayLabel: label,
        range,
        duration,
        // Under a minute: usually a single upload, hardly a drive. Shown dimmed.
        short: !end || end - start < 60000,
        searchText: foldText([dayKey(start), label, longDate, range, duration].join(' ')),
      };
    })
    .sort((a, b) => b.start - a.start);
}

// The whole query as typed first, so "jun 21" means that day (and not a 13:21 start on
// Jun 22); if nothing has it, every word on its own: "saturday 12:4", "06-21", "34 min".
export function filterRoutes(routes, query) {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return routes;
  const phrase = words.join(' ');
  const exact = routes.filter((route) => route.searchText.includes(phrase));
  if (exact.length || words.length === 1) return exact;
  return routes.filter((route) => words.every((word) => route.searchText.includes(word)));
}

// [{ day, label, routes }] in the order the routes come in.
export function groupByDay(routes) {
  const groups = [];
  for (const route of routes) {
    const last = groups[groups.length - 1];
    if (last && last.day === route.day) last.routes.push(route);
    else groups.push({ day: route.day, label: route.dayLabel, routes: [route] });
  }
  return groups;
}

// The route list's figures (8.2) come from the server (GET /session/stats), worked out as
// routeStats.js works them out for the route on show.
const oneDecimal = numberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
const wholeNumber = numberFormat({ maximumFractionDigits: 0 });

// The speed every sparkline of a vehicle is drawn against, so a slow drive looks slow next
// to a fast one: its fastest slice, rounded up to 10 km/h, at least 60.
export function sparklineTop(statsById) {
  let top = 0;
  for (const stats of Object.values(statsById || {})) {
    for (const v of stats?.speedProfile || []) if (v !== null && v > top) top = v;
  }
  return Math.max(60, Math.ceil(top / 10) * 10);
}

// SVG paths of a speed profile in a 100 × 20 box: the line, and the area under it. Slices
// without readings break the line. null when there is nothing to draw.
export function sparklinePaths(profile, top) {
  if (!profile?.length || !(top > 0)) return null;
  const step = profile.length > 1 ? 100 / (profile.length - 1) : 0;
  const x = (i) => (i * step).toFixed(1);
  const y = (v) => (19 - (Math.min(Math.max(v, 0), top) / top) * 17).toFixed(1);
  const lines = [];
  const areas = [];
  let segment = [];
  const close = () => {
    if (!segment.length) return;
    const line = segment.map((i, n) => `${n ? 'L' : 'M'}${x(i)} ${y(profile[i])}`).join(' ');
    lines.push(line);
    areas.push(`${line} L${x(segment[segment.length - 1])} 20 L${x(segment[0])} 20 Z`);
    segment = [];
  };
  profile.forEach((v, i) => (v === null || v === undefined ? close() : segment.push(i)));
  close();
  return lines.length ? { line: lines.join(' '), area: areas.join(' ') } : null;
}

// What a row shows besides its times: { distance, detail, spoken, sparkline }. stats is the
// route's figures, or nothing while they load or when they couldn't be.
export function routeFigures(route, stats, top) {
  // Under 0.05 km it would read "0.0 km" ("0,0 km"): a car that stood or a single upload
  // says nothing, so it is left out. Decided on the number, not the words of a language.
  const km = stats?.distanceKm;
  const distance = typeof km === 'number' && km >= 0.05 ? `${oneDecimal.format(km)} km` : '';
  const avg =
    stats?.avgKmh !== null && stats?.avgKmh !== undefined ? wholeNumber.format(stats.avgKmh) : '';
  return {
    distance,
    detail: [route.duration, avg && t('route.avg', { speed: avg })].filter(Boolean).join(' · '),
    spoken: [route.spoken, distance, avg && t('route.avgSpoken', { speed: avg })]
      .filter(Boolean)
      .join(', '),
    sparkline: sparklinePaths(stats?.speedProfile, top),
  };
}
