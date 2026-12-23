// A route's track as a GPX 1.1 file, for map apps (Google Earth, OsmAnd, Strava and the
// like): its GPS fixes with their time, and the speed shown on the map (Garmin's
// TrackPointExtension, in m/s, which most apps read). A gap on the map (no signal for a
// while, or a jump no car could make) starts a new segment, so no app draws a line across
// it. Plain functions, no Vue; made in the browser from the records already loaded.
import { speedRoute } from '../map/routeSpeed.js';

const XML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const escapeXml = (text) => String(text).replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);

// 7 decimals: about a centimetre, more than a phone's GPS knows.
const degrees = (value) => Number(value.toFixed(7)).toString();
const metresPerSecond = (kmh) => Number((kmh / 3.6).toFixed(2)).toString();

function point({ t, lngLat, kmh }) {
  const [lon, lat] = lngLat;
  const speed =
    kmh === null || kmh === undefined || !Number.isFinite(kmh) || kmh < 0
      ? ''
      : `<extensions><gpxtpx:TrackPointExtension><gpxtpx:speed>${metresPerSecond(kmh)}</gpxtpx:speed></gpxtpx:TrackPointExtension></extensions>`;
  return `      <trkpt lat="${degrees(lat)}" lon="${degrees(lon)}"><time>${new Date(t).toISOString()}</time>${speed}</trkpt>`;
}

// The points split where the map shows a gap.
export function gpxSegments(track) {
  const segments = [];
  for (const fix of track) {
    if (!segments.length || fix.gap) segments.push([]);
    segments[segments.length - 1].push(fix);
  }
  return segments;
}

// data: the route's records (GET /data rows); name: the track's name. '' when the route has
// no GPS fixes.
export function routeGpx(data, { name = '' } = {}) {
  const { track } = speedRoute(data);
  if (!track.length) return '';
  const title = name ? `<name>${escapeXml(name)}</name>` : '';
  const start = new Date(track[0].t).toISOString();
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="gorque" xmlns="http://www.topografix.com/GPX/1/1"' +
      ' xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v2"' +
      ' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"' +
      ' xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd' +
      ' http://www.garmin.com/xmlschemas/TrackPointExtension/v2 https://www8.garmin.com/xmlschemas/TrackPointExtensionv2.xsd">',
    `  <metadata>${title}<time>${start}</time></metadata>`,
    `  <trk>${title}`,
    ...gpxSegments(track).flatMap((segment) => [
      '    <trkseg>',
      ...segment.map(point),
      '    </trkseg>',
    ]),
    '  </trk>',
    '</gpx>',
    '',
  ].join('\n');
}

const pad = (n) => String(n).padStart(2, '0');

// "mitsubishi-lancer-2025-06-21-1244.gpx": the vehicle's name in plain letters, then the
// route's start in local time.
export function gpxFileName(vehicleName, start) {
  const plain = String(vehicleName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  const d = new Date(start);
  const when = Number.isNaN(d.getTime())
    ? ''
    : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  return `${[plain || 'route', when].filter(Boolean).join('-')}.gpx`;
}

// The file saved through the browser (its usual downloads, or where it asks).
export function saveFile(fileName, text, type = 'application/gpx+xml') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // After the click has handed the file over.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
