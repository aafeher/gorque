// Summary figures of one route, worked out in the browser from the records the map already
// loads (GET /data: { data: { "<ISO time>": { kff1006: 47.09, kd: 52, … } } }). Plain
// functions, no Vue, so they can be tested on their own. Numbers and times are written in
// the language on show (i18n/locale.js); the words are English until 9.2.
//
// The server works the same figures out for the route list (backend/models/route_stats.go,
// GET /session/stats): a change to a rule here belongs there too, with its method number
// raised, so the list and the header keep agreeing (e2e/statscheck.mjs compares them).
import { dateFormat, numberFormat } from '../../i18n/locale.js';

// Torque names its values by PID; standard OBD ones are sent without a leading zero ("kd"),
// so the zero-padded spelling ("k0d") is read too.
const KEYS = {
  lat: ['kff1006'],
  lon: ['kff1005'],
  obdSpeed: ['kd', 'k0d'], // km/h, from the car
  gpsSpeed: ['kff1001'], // km/h, from the phone
  rpm: ['kc', 'k0c'],
  fuelUsed: ['kff1271'], // litres since the Torque trip began
  fuelRate: ['kff125d'], // litres per hour
};

// A longer silence (no signal, the app paused) is not counted as driving at the last speed.
export const MAX_GAP_MS = 30000;
// Below this the car stands; GPS drift while parked is not distance.
const MOVING_KMH = 2;
// Faster than this between two fixes is a GPS jump, not a drive.
export const MAX_PLAUSIBLE_KMH = 250;
// Shorter than this, litres per 100 km says more about rounding than about the drive.
const MIN_CONSUMPTION_KM = 1;

function read(row, keys) {
  for (const key of keys) {
    const value = row[key];
    if (value === undefined || value === null || value === '') continue;
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return null;
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// The records in time order, each with the values the summary needs.
export function toRecords(data) {
  return Object.entries(data || {})
    .map(([time, row]) => {
      const lat = read(row, KEYS.lat);
      const lon = read(row, KEYS.lon);
      return {
        t: new Date(time).getTime(),
        fix: lat !== null && lon !== null && !(lat === 0 && lon === 0) ? [lat, lon] : null,
        obdSpeed: read(row, KEYS.obdSpeed),
        gpsSpeed: read(row, KEYS.gpsSpeed),
        rpm: read(row, KEYS.rpm),
        fuelUsed: read(row, KEYS.fuelUsed),
        fuelRate: read(row, KEYS.fuelRate),
      };
    })
    .filter((record) => Number.isFinite(record.t))
    .sort((a, b) => a.t - b.t);
}

function maxOf(records, key) {
  let best = null;
  for (const record of records) {
    const value = record[key];
    if (value !== null && (best === null || value > best.value)) best = { value, at: record.t };
  }
  return best;
}

// Litres used: the trip counter's increases (it may restart mid-route), or else the flow
// rate added up over time.
function fuelUsed(records) {
  const counter = records.filter((r) => r.fuelUsed !== null);
  if (counter.length >= 2) {
    let litres = 0;
    for (let i = 1; i < counter.length; i++) {
      litres += Math.max(0, counter[i].fuelUsed - counter[i - 1].fuelUsed);
    }
    return { litres, source: 'trip' };
  }
  let litres = 0;
  let seen = false;
  for (let i = 1; i < records.length; i++) {
    const a = records[i - 1];
    const b = records[i];
    const dt = b.t - a.t;
    if (a.fuelRate === null || b.fuelRate === null || dt > MAX_GAP_MS) continue;
    litres += (((a.fuelRate + b.fuelRate) / 2) * dt) / 3600000;
    seen = true;
  }
  return seen ? { litres, source: 'flow' } : null;
}

// Which speed to use, 'obdSpeed' or 'gpsSpeed': the car's own when it reports one; the
// phone's when the car sends none or only zeros (the adapter not talking to the car yet)
// and the phone has its own. The tiles and the map use the same one.
export function speedKeyFor(records) {
  const obdMax = maxOf(records, 'obdSpeed');
  const hasGpsSpeed = records.some((r) => r.gpsSpeed !== null);
  return (obdMax && obdMax.value > 0) || !hasGpsSpeed ? 'obdSpeed' : 'gpsSpeed';
}

// session: { StartTime, EndTime } of the route, so the duration matches the route list.
export function summarizeRoute(data, session = null) {
  const records = toRecords(data);
  const fixes = records.filter((r) => r.fix);

  const speedKey = speedKeyFor(records);
  const speedAt = (record) => record[speedKey];

  let distanceKm = null;
  if (fixes.length >= 2) {
    distanceKm = 0;
    for (let i = 1; i < fixes.length; i++) {
      const a = fixes[i - 1];
      const b = fixes[i];
      const km = haversineKm(a.fix[0], a.fix[1], b.fix[0], b.fix[1]);
      const hours = (b.t - a.t) / 3600000;
      if (hours > 0 && km / hours > MAX_PLAUSIBLE_KMH) continue;
      const sa = speedAt(a);
      const sb = speedAt(b);
      if (sa !== null && sb !== null && sa < MOVING_KMH && sb < MOVING_KMH) continue;
      distanceKm += km;
    }
  }

  let movingMs = 0;
  let speedSeen = false;
  for (let i = 1; i < records.length; i++) {
    const a = records[i - 1];
    const b = records[i];
    const dt = b.t - a.t;
    const sa = speedAt(a);
    const sb = speedAt(b);
    if (sa === null || sb === null) continue;
    speedSeen = true;
    if (dt <= MAX_GAP_MS && (sa + sb) / 2 >= MOVING_KMH) movingMs += dt;
  }

  const start = new Date(session?.StartTime);
  const end = new Date(session?.EndTime);
  let durationMs = end - start;
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    durationMs = records.length ? records[records.length - 1].t - records[0].t : 0;
  }

  const perHour = (km, ms) => (km !== null && ms >= 60000 ? km / (ms / 3600000) : null);
  const maxSpeed = maxOf(records, speedKey);
  const maxRpm = maxOf(records, 'rpm');
  const fuel = fuelUsed(records);

  return {
    records: records.length,
    fixes: fixes.length,
    distanceKm,
    durationMs,
    movingMs: speedSeen ? movingMs : null,
    avgKmh: distanceKm ? perHour(distanceKm, durationMs) : null,
    movingAvgKmh: distanceKm && speedSeen ? perHour(distanceKm, movingMs) : null,
    maxKmh: maxSpeed && maxSpeed.value > 0 ? maxSpeed.value : null,
    maxKmhAt: maxSpeed && maxSpeed.value > 0 ? new Date(maxSpeed.at) : null,
    speedSource: maxSpeed && maxSpeed.value > 0 ? (speedKey === 'obdSpeed' ? 'obd' : 'gps') : null,
    maxRpm: maxRpm && maxRpm.value > 0 ? maxRpm.value : null,
    maxRpmAt: maxRpm && maxRpm.value > 0 ? new Date(maxRpm.at) : null,
    fuelLitres: fuel ? fuel.litres : null,
    fuelSource: fuel ? fuel.source : null,
    consumption:
      fuel && fuel.litres > 0 && distanceKm >= MIN_CONSUMPTION_KM
        ? (fuel.litres / distanceKm) * 100
        : null,
  };
}

const clock = dateFormat({
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const fixed = (digits) =>
  numberFormat({ minimumFractionDigits: digits, maximumFractionDigits: digits });
const one = fixed(1);
const whole = fixed(0);
const two = fixed(2);

// [{ value, unit }] pieces, so the number can be set large and the unit small.
function durationParts(ms) {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return [{ value: '<1', unit: 'min' }];
  if (minutes < 60) return [{ value: String(minutes), unit: 'min' }];
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [{ value: String(hours), unit: 'h' }];
  if (rest) parts.push({ value: String(rest), unit: 'min' });
  return parts;
}

function minutesText(ms) {
  return durationParts(ms)
    .map((p) => `${p.value} ${p.unit}`)
    .join(' ');
}

// The tiles of the route header: [{ id, label, parts: [{ value, unit }], note }].
// A figure that cannot be worked out shows "—" and says why in its note.
export function summaryTiles(stats) {
  const none = [{ value: '—', unit: '' }];
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return [
    {
      id: 'distance',
      label: 'Distance',
      parts:
        stats.distanceKm === null ? none : [{ value: one.format(stats.distanceKm), unit: 'km' }],
      note: stats.fixes ? plural(stats.fixes, 'GPS point') : 'no GPS data',
    },
    {
      id: 'duration',
      label: 'Duration',
      parts: durationParts(stats.durationMs),
      note: stats.movingMs ? `moving ${minutesText(stats.movingMs)}` : '',
    },
    {
      id: 'avg-speed',
      label: 'Avg speed',
      parts: stats.avgKmh === null ? none : [{ value: whole.format(stats.avgKmh), unit: 'km/h' }],
      note: stats.movingAvgKmh === null ? '' : `moving ${whole.format(stats.movingAvgKmh)} km/h`,
    },
    {
      id: 'max-speed',
      label: 'Max speed',
      parts: stats.maxKmh === null ? none : [{ value: whole.format(stats.maxKmh), unit: 'km/h' }],
      note:
        stats.maxKmhAt === null
          ? 'no speed data'
          : `at ${clock.format(stats.maxKmhAt)}${stats.speedSource === 'gps' ? ' · GPS' : ''}`,
    },
    {
      id: 'consumption',
      label: 'Avg consumption',
      parts:
        stats.consumption === null
          ? none
          : [{ value: one.format(stats.consumption), unit: 'L/100 km' }],
      note:
        stats.fuelLitres === null
          ? 'no fuel data'
          : stats.consumption === null
            ? 'too short to tell'
            : `${two.format(stats.fuelLitres)} L used`,
    },
    {
      id: 'max-rpm',
      label: 'Max RPM',
      parts: stats.maxRpm === null ? none : [{ value: whole.format(stats.maxRpm), unit: 'rpm' }],
      note: stats.maxRpmAt === null ? 'no RPM data' : `at ${clock.format(stats.maxRpmAt)}`,
    },
  ];
}
