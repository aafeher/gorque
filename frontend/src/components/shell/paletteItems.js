// What the command palette (7.2) lists. Plain functions, no Vue, so they can be tested on
// their own. Routes are searched as in the route list (by day, date or time); commands
// by the start of any word of their name, group or keywords; both without case and accents.
import { filterRoutes, foldText } from '../routes/routeFormat.js';
import { t } from '../../i18n/index.js';

// At most this many routes for a search; the rest are counted.
export const ROUTE_LIMIT = 50;
// With nothing typed: this many recent and newest routes.
export const RECENT_SHOWN = 5;
export const NEWEST_SHOWN = 5;

// Every route of every vehicle, newest first. With more than one vehicle each row names
// its vehicle, and a search finds it by that name too.
export function paletteRoutes(vehicles, routesOf) {
  const multi = (vehicles?.length || 0) > 1;
  const all = [];
  for (const vehicle of vehicles || []) {
    const name = vehicle.ProfileName || t('common.unnamedVehicle');
    for (const row of routesOf?.[vehicle.DeviceID] || []) {
      all.push({
        ...row,
        key: `${vehicle.DeviceID}:${row.id}`,
        vehicleId: vehicle.DeviceID,
        vehicleName: multi ? name : '',
        searchText: multi ? `${row.searchText} ${foldText(name)}` : row.searchText,
      });
    }
  }
  return all.sort((a, b) => b.start - a.start);
}

const words = (text) =>
  foldText(text || '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

// Commands whose name, group or keywords have a word starting with each typed word.
export function matchCommands(commands, query) {
  const typed = words(query);
  if (!typed.length) return commands;
  return commands.filter((command) => {
    const own = words(`${command.group} ${command.label} ${command.keywords || ''}`);
    return typed.every((word) => own.some((w) => w.startsWith(word)));
  });
}

// Commands into sections by group, in the order they come.
function commandSections(commands) {
  const sections = [];
  for (const command of commands) {
    let section = sections.find((s) => s.label === command.group);
    if (!section)
      sections.push((section = { id: `group-${command.group}`, label: command.group, items: [] }));
    section.items.push({ kind: 'command', key: `command:${command.id}`, command });
  }
  return sections;
}

const routeItem = (route, recent = false) => ({
  kind: 'route',
  key: `route:${route.key}`,
  route,
  recent,
});

// The sections to show: [{ id, label, items }], items { kind: 'route' | 'command', key, … };
// with a search also how many routes matched (`matched`) of how many (`total`).
// Nothing typed: the recent routes (not the open one), the newest of the vehicle on show,
// then every command. A search: the commands that match, then the routes.
export function paletteSections({
  query = '',
  routes = [],
  commands = [],
  recent = [],
  vehicle = null,
  openRoute = null,
}) {
  const typed = query.trim();
  if (!typed) {
    const isOpen = (r) => r.vehicleId === vehicle && r.id === openRoute;
    const byKey = new Map(routes.map((r) => [r.key, r]));
    const recentRows = recent
      .map((r) => byKey.get(`${r.vehicle}:${r.route}`))
      .filter((r) => r && !isOpen(r))
      .slice(0, RECENT_SHOWN);
    const seen = new Set(recentRows.map((r) => r.key));
    const own = routes.filter((r) => r.vehicleId === vehicle);
    const newest = (own.length ? own : routes)
      .filter((r) => !seen.has(r.key))
      .slice(0, NEWEST_SHOWN);
    const sections = [];
    if (recentRows.length)
      sections.push({
        id: 'recent',
        label: t('palette.section.recent'),
        items: recentRows.map((r) => routeItem(r, true)),
      });
    if (newest.length)
      sections.push({
        id: 'newest',
        label: t('palette.section.newest'),
        items: newest.map((r) => routeItem(r)),
      });
    return {
      sections: [...sections, ...commandSections(commands)],
      matched: null,
      total: routes.length,
    };
  }
  const found = filterRoutes(routes, typed);
  const sections = commandSections(matchCommands(commands, typed));
  if (found.length) {
    sections.push({
      id: 'routes',
      label: t('palette.section.routes'),
      items: found.slice(0, ROUTE_LIMIT).map((r) => routeItem(r)),
    });
  }
  return { sections, matched: found.length, total: routes.length };
}
