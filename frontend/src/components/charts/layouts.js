// Chart layouts (R9b): which metrics share a chart. A layout is a list of panels, top to
// bottom, each { id, metrics: [key, …] }. Metrics of one unit share an axis, so a panel takes
// at most two units (the left axis and the right one), and no more metrics than there are
// series colours. The functions here change nothing: each returns the new list, or null
// when the change is not allowed.
import { SERIES_SLOTS } from './chartTheme.js';

export const MAX_UNITS = 2;
export const MAX_METRICS = SERIES_SLOTS;

// The ready-made layouts, as the Layout menu lists them. Driving is the one a first visit
// opens with (the design's).
export const PRESETS = {
  driving: [['kd', 'kff1001'], ['k4', 'kc'], ['k5']],
  engine: [['kc'], ['k4', 'k11'], ['k5', 'kf'], ['k10']],
  fuel: [['kff125d'], ['kff1207', 'kff1208'], ['k6', 'k7'], ['kff126b']],
};
export const PRESET_IDS = Object.keys(PRESETS);
export const FIRST_LAYOUT = 'driving';

// Panels from lists of keys: [['kd', 'kff1001'], ['k5']] → [{ id: 'p1', … }, { id: 'p2', … }].
// The ids stay with the panels through every change, so a chart is not drawn anew when a
// metric joins it.
export const toPanels = (lists) =>
  lists.map((metrics, i) => ({ id: `p${i + 1}`, metrics: [...metrics] }));
export const toLists = (panels) => panels.map((panel) => [...panel.metrics]);

export const presetPanels = (id) => toPanels(PRESETS[id] || PRESETS[FIRST_LAYOUT]);

function nextId(panels) {
  const used = panels.map((panel) => Number(String(panel.id).slice(1)) || 0);
  return `p${Math.max(0, ...used) + 1}`;
}

export const unitsOf = (metrics, unitOf) => [...new Set(metrics.map(unitOf))];

export const panelOf = (panels, key) => panels.find((panel) => panel.metrics.includes(key));

// Why panel cannot take key: 'full' (a colour for each metric), 'units' (a third unit), or
// null when it can. A metric already there can always move within it.
export function refusal(panel, key, unitOf) {
  const others = panel.metrics.filter((k) => k !== key);
  if (others.length >= MAX_METRICS) return 'full';
  if (unitsOf([...others, key], unitOf).length > MAX_UNITS) return 'units';
  return null;
}

// A panel that a change leaves without metrics goes; one that had none before (a new chart
// still waiting for its first metric) stays.
function prune(next, before) {
  const empty = new Set(before.filter((p) => !p.metrics.length).map((p) => p.id));
  return next.filter((panel) => panel.metrics.length || empty.has(panel.id));
}

const without = (panels, key) =>
  panels.map((panel) => ({ ...panel, metrics: panel.metrics.filter((k) => k !== key) }));

/**
 * key into panel to, at index among that panel's other metrics (the end when left out), out
 * of the panel it was in, if any. Null when the panel cannot take it or is not there.
 */
export function moveMetric(panels, key, to, unitOf, index) {
  const target = panels.find((panel) => panel.id === to);
  if (!target || refusal(target, key, unitOf)) return null;
  const next = without(panels, key);
  const metrics = next.find((panel) => panel.id === to).metrics;
  const at = Number.isInteger(index)
    ? Math.min(Math.max(index, 0), metrics.length)
    : metrics.length;
  metrics.splice(at, 0, key);
  return prune(next, panels);
}

/**
 * key on a chart of its own, at index in the new list (right after the panel it leaves when
 * left out).
 */
export function splitOff(panels, key, index) {
  const from = panels.findIndex((panel) => panel.metrics.includes(key));
  const next = without(panels, key);
  const own = { id: nextId(panels), metrics: [key] };
  next.splice(from < 0 ? next.length : from + 1, 0, own);
  const kept = prune(next, panels);
  if (Number.isInteger(index)) {
    kept.splice(kept.indexOf(own), 1);
    kept.splice(Math.min(Math.max(index, 0), kept.length), 0, own);
  }
  return kept;
}

// Every metric of the panel on a chart of its own, where the panel was.
export function splitPanel(panels, id) {
  const at = panels.findIndex((panel) => panel.id === id);
  if (at < 0 || panels[at].metrics.length < 2) return null;
  let serial = Number(nextId(panels).slice(1));
  const parts = panels[at].metrics.map((key, i) => ({
    id: i ? `p${serial++}` : id,
    metrics: [key],
  }));
  return [...panels.slice(0, at), ...parts, ...panels.slice(at + 1)];
}

export const removeMetric = (panels, key) => prune(without(panels, key), panels);

export function removePanel(panels, id) {
  const next = panels.filter((panel) => panel.id !== id);
  return next.length === panels.length ? null : next;
}

export const addPanel = (panels) => [...panels, { id: nextId(panels), metrics: [] }];

// The panel to index in the list (0: the top).
export function movePanel(panels, id, index) {
  const from = panels.findIndex((panel) => panel.id === id);
  if (from < 0) return null;
  const to = Math.min(Math.max(index, 0), panels.length - 1);
  if (to === from) return null;
  const next = [...panels];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/**
 * A layout as it was stored (lists of keys), made whole: no key twice, no panel past the
 * limits (what does not fit starts a panel of its own after it). Null when nothing usable
 * is there.
 */
export function readLists(raw, unitOf) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const lists = [];
  for (const list of raw) {
    if (!Array.isArray(list)) continue;
    let current = [];
    lists.push(current);
    for (const key of list) {
      if (typeof key !== 'string' || !key || seen.has(key)) continue;
      seen.add(key);
      if (refusal({ metrics: current }, key, unitOf)) {
        current = [];
        lists.push(current);
      }
      current.push(key);
    }
  }
  const kept = lists.filter((list) => list.length);
  return kept.length ? kept : null;
}

// The same layout: the same metrics in the same panels, in the same order.
export const sameLayout = (a, b) => JSON.stringify(toLists(a)) === JSON.stringify(toLists(b));
