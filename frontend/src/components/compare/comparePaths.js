// The routes compared on the map (12.2, R17): the line style of each letter, whether they
// went the same way, and where their letters go when they end in one place. Plain
// functions, no Vue, so they can be tested on their own.

// Each letter's line, A widest and at the bottom, so routes on one road show through each
// other: A solid, B dashed, C dotted, D dash-dot. Not only the colour tells them apart.
// width in px; dash in line widths (MapLibre's line-dasharray), svg the same in px for the
// legend's swatches (drawn 2 px wide).
export const ROUTE_LINES = {
  a: { width: 6, dash: null, svg: null },
  b: { width: 4.5, dash: [2.5, 1.6], svg: '7 4' },
  c: { width: 3.5, dash: [0, 2], svg: '0 4.5' },
  d: { width: 3, dash: [3.5, 1.8, 0, 1.8], svg: '7 3.5 0 3.5' },
};

// Metres east and north of the first point, near enough for a town or a county.
function toMetres(lngLats) {
  if (!lngLats.length) return [];
  const [lng0, lat0] = lngLats[0];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  return lngLats.map(([lng, lat]) => [(lng - lng0) * kx, (lat - lat0) * ky]);
}

// A point every `step` metres along a line ([[x, y], …]), the ends included.
function along(line, step) {
  const out = [];
  let left = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const length = Math.hypot(bx - ax, by - ay);
    let at = left;
    for (; at <= length; at += step) {
      const f = length ? at / length : 0;
      out.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
    }
    left = at - length;
  }
  if (line.length) out.push(line[line.length - 1]);
  return out;
}

// How far a point is from a segment.
function toSegment([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const f = length2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length2)) : 0;
  return Math.hypot(ax + f * dx - px, ay + f * dy - py);
}

// The segments of a line in cells of `size` metres, so a point looks only at those near it.
function cellsOf(line, size) {
  const cells = new Map();
  const key = (cx, cy) => `${cx},${cy}`;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const x0 = Math.floor(Math.min(ax, bx) / size);
    const x1 = Math.floor(Math.max(ax, bx) / size);
    const y0 = Math.floor(Math.min(ay, by) / size);
    const y1 = Math.floor(Math.max(ay, by) / size);
    // A jump of kilometres (a GPS glitch, no signal) is no road to follow.
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) continue;
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const k = key(cx, cy);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(i);
      }
    }
  }
  return (point) => {
    const cx = Math.floor(point[0] / size);
    const cy = Math.floor(point[1] / size);
    const near = new Set();
    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let y = cy - 1; y <= cy + 1; y++)
        for (const i of cells.get(key(x, y)) || []) near.add(i);
    }
    return near;
  };
}

// Two routes went the same way when each keeps within TOLERANCE_M of the other for at least
// SHARE of its way (a point every STEP_M): the same roads, give or take the GPS and the side
// of the road, and not a detour of more than a tenth.
export const TOLERANCE_M = 100;
export const SHARE = 0.9;
const STEP_M = 50;

// The share of line a (lng/lat points) that lies within TOLERANCE_M of line b.
export function coverage(a, b) {
  if (a.length < 2 || b.length < 2) return 0;
  const [ma, mb] = (() => {
    const both = toMetres([...a, ...b]);
    return [both.slice(0, a.length), both.slice(a.length)];
  })();
  const near = cellsOf(mb, TOLERANCE_M);
  const points = along(ma, STEP_M);
  let close = 0;
  for (const point of points) {
    for (const i of near(point)) {
      if (toSegment(point, mb[i - 1], mb[i]) <= TOLERANCE_M) {
        close++;
        break;
      }
    }
  }
  return close / points.length;
}

export const samePath = (a, b) => coverage(a, b) >= SHARE && coverage(b, a) >= SHARE;

// The routes that went the same way, by letter: lines { a: [[lng, lat], …], … } (a route
// without positions left out). Returns the groups of two or more, the largest first, each
// in letter order: [['a', 'c']], or [] when no two went the same way.
export function pathGroups(lines) {
  const letters = Object.keys(lines)
    .filter((letter) => lines[letter]?.length >= 2)
    .sort();
  const root = Object.fromEntries(letters.map((letter) => [letter, letter]));
  const find = (letter) => (root[letter] === letter ? letter : (root[letter] = find(root[letter])));
  for (let i = 0; i < letters.length; i++) {
    for (let j = i + 1; j < letters.length; j++) {
      if (find(letters[i]) === find(letters[j])) continue;
      if (samePath(lines[letters[i]], lines[letters[j]])) root[find(letters[j])] = find(letters[i]);
    }
  }
  const groups = {};
  for (const letter of letters) (groups[find(letter)] ||= []).push(letter);
  return Object.values(groups)
    .filter((group) => group.length > 1)
    .sort((x, y) => y.length - x.length || x[0].localeCompare(y[0]));
}

// What the page says of it: all on one path, some, or none. Null with fewer than two routes
// with positions.
export function pathVerdict(lines) {
  const drawn = Object.values(lines).filter((line) => line?.length >= 2).length;
  if (drawn < 2) return null;
  const groups = pathGroups(lines);
  if (groups[0]?.length === drawn) return { kind: 'same', count: drawn, letters: groups[0] };
  if (groups.length) return { kind: 'some', letters: groups[0] };
  return { kind: 'different' };
}

// Where the letters at the routes' ends go (screen px, [{ x, y }] in letter order): those
// closer than `size` to one another side by side, centred where they meet; the others at
// their end. Returns the shift of each, [{ dx, dy }].
export function spreadLabels(points, size = 26) {
  const shifts = points.map(() => ({ dx: 0, dy: 0 }));
  const done = new Set();
  for (let i = 0; i < points.length; i++) {
    if (done.has(i) || !points[i]) continue;
    const group = [i];
    for (let j = i + 1; j < points.length; j++) {
      if (done.has(j) || !points[j]) continue;
      if (
        group.some((k) => Math.hypot(points[k].x - points[j].x, points[k].y - points[j].y) < size)
      ) {
        group.push(j);
      }
    }
    group.forEach((k) => done.add(k));
    if (group.length < 2) continue;
    const cx = group.reduce((sum, k) => sum + points[k].x, 0) / group.length;
    const cy = group.reduce((sum, k) => sum + points[k].y, 0) / group.length;
    group.forEach((k, n) => {
      shifts[k] = {
        dx: cx + (n - (group.length - 1) / 2) * size - points[k].x,
        dy: cy - points[k].y,
      };
    });
  }
  return shifts;
}

// The map's layers for the routes (MapLibre style layers), in the colours of palette p
// (readMapPalette): every outline first, so a route on top of another doesn't cut it, then
// A to D, then the rings where they began. Each letter has its source (sourceOf), filled by
// routeFeatures.
export const MAP_LETTERS = ['a', 'b', 'c', 'd'];
export const sourceOf = (letter) => `compare-${letter}`;
// The charts' cursor (12.3): a dot where each route was at its moment there.
export const CURSOR_SOURCE = 'compare-cursor';
const colourOf = (p, letter) => p[`route${letter.toUpperCase()}`];
const isLine = ['==', ['geometry-type'], 'LineString'];
const isGap = ['==', ['get', 'gap'], true];
const round = { 'line-join': 'round', 'line-cap': 'round' };
export function compareLayers(p) {
  const layer = (letter, part, spec) => ({
    id: `${sourceOf(letter)}-${part}`,
    source: sourceOf(letter),
    ...spec,
  });
  return [
    ...MAP_LETTERS.map((letter) =>
      layer(letter, 'casing', {
        type: 'line',
        filter: ['all', isLine, ['!', isGap]],
        layout: round,
        paint: {
          'line-color': p.routeCasing,
          'line-width': ROUTE_LINES[letter].width + 4,
          'line-opacity': 0.9,
        },
      })
    ),
    ...MAP_LETTERS.map((letter) =>
      layer(letter, 'gap', {
        type: 'line',
        filter: ['all', isLine, isGap],
        paint: {
          'line-color': colourOf(p, letter),
          'line-width': 1.5,
          'line-opacity': 0.6,
          'line-dasharray': [2, 2],
        },
      })
    ),
    ...MAP_LETTERS.map((letter) =>
      layer(letter, 'line', {
        type: 'line',
        filter: ['all', isLine, ['!', isGap]],
        layout: round,
        paint: {
          'line-color': colourOf(p, letter),
          'line-width': ROUTE_LINES[letter].width,
          ...(ROUTE_LINES[letter].dash && { 'line-dasharray': ROUTE_LINES[letter].dash }),
        },
      })
    ),
    ...MAP_LETTERS.map((letter) =>
      layer(letter, 'start', {
        type: 'circle',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 4.5,
          'circle-color': p.land,
          'circle-stroke-color': colourOf(p, letter),
          'circle-stroke-width': 3,
        },
      })
    ),
    {
      id: CURSOR_SOURCE,
      type: 'circle',
      source: CURSOR_SOURCE,
      paint: {
        'circle-radius': 6,
        'circle-color': [
          'match',
          ['get', 'letter'],
          ...MAP_LETTERS.flatMap((l) => [l, colourOf(p, l)]),
          p.routeA,
        ],
        'circle-stroke-color': p.land,
        'circle-stroke-width': 2.5,
      },
    },
  ];
}

// What the map draws of a route, from speedRoute (routeSpeed.js): its pieces (gaps marked)
// and a point where it began.
export function routeFeatures(shown) {
  const features = shown.route.features.map((feature) => ({
    ...feature,
    properties: { gap: feature.properties.gap },
  }));
  if (shown.points.length) {
    features.push({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Point', coordinates: shown.points[0] },
    });
  }
  return { type: 'FeatureCollection', features };
}
