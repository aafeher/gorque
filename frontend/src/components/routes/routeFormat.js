// Grouping, labels and search for the route list. Plain functions, no Vue, so they can be
// tested on their own. Times are shown in the browser's time zone; the UI is English for now.

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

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
  if (key === dayKey(now)) return 'Today';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (key === dayKey(yesterday)) return 'Yesterday';
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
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

// "<1 min", "34 min", "1 h 5 min", "2 h". Whole minutes elapsed, so 34 min 50 s is 34 min.
export function formatDuration(ms) {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return '<1 min';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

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
      const longDay = start.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      // Read out as one phrase: "Sat, Jun 21, 2025, 12:44 to 13:18, 33 min".
      const spoken = [label, range.replace(' – ', ' to '), duration].filter(Boolean).join(', ');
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
        searchText: [dayKey(start), label, longDay, range, duration].join(' ').toLowerCase(),
      };
    })
    .sort((a, b) => b.start - a.start);
}

// The whole query as typed first, so "jun 21" means that day (and not a 13:21 start on
// Jun 22); if nothing has it, every word on its own: "saturday 12:4", "06-21", "34 min".
export function filterRoutes(routes, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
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

// "1.8 L · d00b33…" for the vehicle picker.
export function vehicleSummary(device) {
  const parts = [];
  const litres = Number(device?.ProfileDisplacement);
  if (litres > 0) parts.push(`${litres.toFixed(1)} L`);
  if (device?.DeviceID) parts.push(`${device.DeviceID.slice(0, 6)}…`);
  return parts.join(' · ');
}
