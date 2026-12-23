// The base map: OpenFreeMap vector tiles (OpenMapTiles schema, no key needed) drawn with
// our own quiet style, coloured from the theme tokens (--color-map-* in tokens.css), so the
// route stays the loudest thing on it. No sprite: no icons, road shields or POIs.
import { cssToken } from '../../composables/cssTokens.js';

export const TILES_URL = 'https://tiles.openfreemap.org/planet';
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

// Token name -> palette key. Each token holds RGB channels ("233 237 241").
const TOKENS = {
  land: 'map-land',
  area: 'map-area',
  green: 'map-green',
  water: 'map-water',
  building: 'map-building',
  road: 'map-road',
  roadMajor: 'map-road-major',
  roadCasing: 'map-road-casing',
  rail: 'map-rail',
  boundary: 'map-boundary',
  label: 'map-label',
  labelStrong: 'map-label-strong',
  labelWater: 'map-label-water',
  halo: 'map-halo',
  route: 'accent',
  routeCasing: 'map-casing',
  routePreview: 'map-preview',
  routeNone: 'faint',
  speed1: 'speed-1',
  speed2: 'speed-2',
  speed3: 'speed-3',
  speed4: 'speed-4',
  speed5: 'speed-5',
  // The routes compared (R17), one colour for each letter.
  routeA: 'route-a',
  routeB: 'route-b',
  routeC: 'route-c',
  routeD: 'route-d',
};

// The palette for the theme in force: colours from the CSS variables on <html> (read once a
// theme).
export function readMapPalette(element = document.documentElement) {
  const palette = {};
  for (const [key, token] of Object.entries(TOKENS)) {
    const channels = cssToken(`--color-${token}`, element).split(/\s+/);
    palette[key] = channels.length === 3 ? `rgb(${channels.join(', ')})` : '#808080';
  }
  return palette;
}

const SOURCE = 'openmaptiles';
const NAME = ['coalesce', ['get', 'name'], ['get', 'name:latin'], ['get', 'name_en']];
const isArea = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
const isLine = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
const isPoint = ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false];
const notTunnel = ['!=', ['get', 'brunnel'], 'tunnel'];
const classIn = (...classes) => ['match', ['get', 'class'], classes, true, false];
// Roads in tunnels are drawn faded.
const tunnelFade = ['case', ['==', ['get', 'brunnel'], 'tunnel'], 0.4, 1];

// Line width by zoom: [[zoom, width], …], growing faster at high zoom.
const byZoom = (stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops.flat()];
const wider = (stops, by) =>
  stops.map(([zoom, width]) => [zoom, width + (zoom >= 12 ? by : by / 3)]);

const ROADS = {
  minor: {
    classes: ['minor', 'service', 'track'],
    minzoom: 12,
    width: [
      [12, 0.5],
      [14, 2],
      [16, 5],
      [18, 12],
    ],
  },
  major: {
    classes: ['primary', 'secondary', 'tertiary', 'trunk'],
    minzoom: 7,
    width: [
      [7, 0.6],
      [10, 1.2],
      [12, 2],
      [14, 4],
      [16, 8],
      [18, 18],
    ],
  },
  motorway: {
    classes: ['motorway'],
    minzoom: 5,
    width: [
      [5, 0.8],
      [8, 1.5],
      [10, 2],
      [12, 3],
      [14, 5],
      [16, 10],
      [18, 22],
    ],
  },
};

const halo = (p) => ({ 'text-halo-color': p.halo, 'text-halo-width': 1.25, 'text-halo-blur': 0.5 });

export function baseLayers(p) {
  const roadFilter = (road) => ['all', isLine, classIn(...road.classes)];
  const casing = (id, road) => ({
    id: `road-${id}-casing`,
    type: 'line',
    source: SOURCE,
    'source-layer': 'transportation',
    minzoom: road.minzoom,
    filter: roadFilter(road),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': p.roadCasing,
      'line-width': byZoom(wider(road.width, 1.5)),
      'line-opacity': tunnelFade,
    },
  });
  const road = (id, road, color) => ({
    id: `road-${id}`,
    type: 'line',
    source: SOURCE,
    'source-layer': 'transportation',
    minzoom: road.minzoom,
    filter: roadFilter(road),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': byZoom(road.width), 'line-opacity': tunnelFade },
  });
  const place = (id, classes, minzoom, size, strong = false) => ({
    id: `place-${id}`,
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'place',
    minzoom,
    filter: classIn(...classes),
    layout: {
      'text-field': NAME,
      'text-font': [strong ? 'Noto Sans Bold' : 'Noto Sans Regular'],
      'text-size': size,
      'text-max-width': 8,
      ...(strong ? {} : { 'text-letter-spacing': 0.02 }),
    },
    paint: { 'text-color': strong ? p.labelStrong : p.label, ...halo(p) },
  });

  return [
    { id: 'land', type: 'background', paint: { 'background-color': p.land } },
    {
      id: 'landuse-built',
      type: 'fill',
      source: SOURCE,
      'source-layer': 'landuse',
      filter: [
        'all',
        isArea,
        classIn('residential', 'suburb', 'neighbourhood', 'commercial', 'industrial'),
      ],
      paint: {
        'fill-color': p.area,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0, 10, 1],
      },
    },
    {
      id: 'landcover-green',
      type: 'fill',
      source: SOURCE,
      'source-layer': 'landcover',
      filter: ['all', isArea, classIn('wood', 'grass')],
      paint: {
        'fill-color': p.green,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0, 11, 0.9],
      },
    },
    {
      id: 'park',
      type: 'fill',
      source: SOURCE,
      'source-layer': 'park',
      filter: isArea,
      paint: { 'fill-color': p.green },
    },
    {
      id: 'water',
      type: 'fill',
      source: SOURCE,
      'source-layer': 'water',
      filter: ['all', isArea, notTunnel],
      paint: { 'fill-color': p.water },
    },
    {
      id: 'waterway',
      type: 'line',
      source: SOURCE,
      'source-layer': 'waterway',
      filter: ['all', isLine, notTunnel],
      paint: {
        'line-color': p.water,
        'line-width': byZoom([
          [8, 0.5],
          [14, 1.5],
          [18, 4],
        ]),
      },
    },
    {
      id: 'building',
      type: 'fill',
      source: SOURCE,
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-color': p.building,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1],
      },
    },
    {
      id: 'boundary-state',
      type: 'line',
      source: SOURCE,
      'source-layer': 'boundary',
      minzoom: 5,
      filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
      paint: {
        'line-color': p.boundary,
        'line-width': 1,
        'line-dasharray': [3, 2],
        'line-opacity': 0.6,
      },
    },
    {
      id: 'boundary-country',
      type: 'line',
      source: SOURCE,
      'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': p.boundary,
        'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1, 12, 2],
      },
    },
    casing('minor', { ...ROADS.minor, minzoom: 14 }),
    casing('major', ROADS.major),
    casing('motorway', ROADS.motorway),
    {
      id: 'road-path',
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom: 14,
      filter: ['all', isLine, classIn('path')],
      paint: { 'line-color': p.road, 'line-width': 1, 'line-dasharray': [2, 2] },
    },
    road('minor', ROADS.minor, p.road),
    road('major', ROADS.major, p.roadMajor),
    road('motorway', ROADS.motorway, p.roadMajor),
    {
      id: 'rail',
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom: 11,
      filter: ['all', isLine, classIn('rail', 'transit'), notTunnel],
      paint: {
        'line-color': p.rail,
        'line-width': byZoom([
          [11, 0.6],
          [16, 1.5],
        ]),
        'line-dasharray': [3, 3],
      },
    },
    {
      id: 'water-name',
      type: 'symbol',
      source: SOURCE,
      'source-layer': 'water_name',
      filter: isPoint,
      layout: {
        'text-field': NAME,
        'text-font': ['Noto Sans Italic'],
        'text-size': 12,
        'text-max-width': 6,
      },
      paint: { 'text-color': p.labelWater, ...halo(p) },
    },
    {
      id: 'road-name',
      type: 'symbol',
      source: SOURCE,
      'source-layer': 'transportation_name',
      minzoom: 13,
      filter: [
        'all',
        isLine,
        classIn('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'),
      ],
      layout: {
        'symbol-placement': 'line',
        'text-field': NAME,
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 16, 12],
        'text-rotation-alignment': 'map',
      },
      paint: { 'text-color': p.label, ...halo(p) },
    },
    place('local', ['suburb', 'quarter', 'neighbourhood', 'hamlet'], 12, 11),
    place('village', ['village'], 10, ['interpolate', ['linear'], ['zoom'], 10, 11, 14, 13]),
    place('town', ['town'], 7, ['interpolate', ['linear'], ['zoom'], 7, 11, 14, 15], true),
    place('city', ['city'], 4, ['interpolate', ['linear'], ['zoom'], 4, 11, 10, 16], true),
  ];
}

// The route on top of the base map, from routeSpeed.js: each piece in the colour of its
// speed band over an outline in the map's colours; gaps (no signal, GPS jumps) dashed.
export const ROUTE_SOURCE = 'route';
// The stretch picked on a chart (6.3): the same lines on top, while the rest of the route is
// dimmed (DIMMED).
export const RANGE_SOURCE = 'route-range';
export const RANGE = { source: RANGE_SOURCE, prefix: 'range' };
export const DIMMED = { 'route-casing': 0.25, 'route-gap': 0.35, 'route-line': 0.3 };
const isGap = ['==', ['get', 'gap'], true];
// layer: what the route shows (mapLayer.js): 'speed' colours each piece by its band;
// 'events' draws it in the accent colour, under the marks of its events; 'preview' in grey,
// while its speeds are still loading.
export function routeLayers(p, { source = ROUTE_SOURCE, prefix = 'route' } = {}, layer = 'speed') {
  return [
    {
      id: `${prefix}-casing`,
      type: 'line',
      source,
      filter: ['!', isGap],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': p.routeCasing, 'line-width': 8, 'line-opacity': 0.9 },
    },
    {
      id: `${prefix}-gap`,
      type: 'line',
      source,
      filter: isGap,
      paint: { 'line-color': p.routeNone, 'line-width': 2.5, 'line-dasharray': [1.5, 1.5] },
    },
    {
      id: `${prefix}-line`,
      type: 'line',
      source,
      filter: ['!', isGap],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        // band: 1–5 by speed, 0 no reading, -1 a route without any speed (accent). Events:
        // all accent; preview: grey, while the speeds are on their way (R14).
        'line-color':
          layer === 'preview'
            ? p.routePreview
            : layer === 'events'
              ? p.route
              : [
                  'match',
                  ['get', 'band'],
                  1,
                  p.speed1,
                  2,
                  p.speed2,
                  3,
                  p.speed3,
                  4,
                  p.speed4,
                  5,
                  p.speed5,
                  0,
                  p.routeNone,
                  p.route,
                ],
        'line-width': 4.5,
      },
    },
  ];
}

export function buildMapStyle(p) {
  return {
    version: 8,
    name: 'gorque',
    glyphs: GLYPHS_URL,
    sources: { [SOURCE]: { type: 'vector', url: TILES_URL } },
    layers: baseLayers(p),
  };
}

// Repaint a map already on screen with another palette (theme change) or route layer: only
// paint properties differ, so nothing is reloaded and the route stays.
export function applyPalette(map, p, routeLayer = 'speed') {
  const route = [...routeLayers(p, {}, routeLayer), ...routeLayers(p, RANGE, routeLayer)];
  for (const layer of [...baseLayers(p), ...route]) {
    if (!map.getLayer(layer.id)) continue;
    for (const [property, value] of Object.entries(layer.paint || {})) {
      map.setPaintProperty(layer.id, property, value);
    }
  }
}
