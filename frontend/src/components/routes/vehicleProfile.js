// The vehicle profile Torque Pro uploads (Profile* fields of GET /device), as labelled,
// grouped values with units. Bookkeeping fields (ID, UserID, Version, UpdatedAt, User) are
// left out. Plain functions, no Vue. Numbers, dates and words are in the language on show.
import { dateFormat, numberFormat } from '../../i18n/locale.js';
import { t } from '../../i18n/index.js';

// Torque's fuel type codes. 0 is petrol (the demo car); 1 is taken to be diesel, as in
// Torque's list; any other code is shown as it is.
const FUEL_TYPES = { 0: 'vehicle.petrol', 1: 'vehicle.diesel' };

export function fuelTypeName(code) {
  if (code === null || code === undefined || code === '') return '';
  return FUEL_TYPES[code] ? t(FUEL_TYPES[code]) : t('vehicle.fuelCode', { code });
}

const number = (digits) =>
  numberFormat({ minimumFractionDigits: digits, maximumFractionDigits: digits });
const one = number(1);
// 50 L, but 52.5 L.
const upToOne = numberFormat({ maximumFractionDigits: 1 });
const two = number(2);
const whole = number(0);
const day = dateFormat({ month: 'short', day: 'numeric', year: 'numeric' });
const time = dateFormat({
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};
// Go's zero time ("0001-01-01T00:00:00Z") means never.
const date = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) || d.getFullYear() < 2000 ? null : d;
};

// When the vehicle last uploaded, or null if it never did.
export function lastUploadOf(device) {
  return date(device?.LastSeen);
}

export function formatDay(d) {
  return day.format(d);
}
export function formatDayTime(d) {
  return `${day.format(d)}, ${time.format(d)}`;
}

// "1.8 L" (Torque stores 1.8 as 1.7999999523162842).
export function displacementText(device) {
  const litres = positive(device?.ProfileDisplacement);
  return litres ? `${one.format(litres)} L` : '';
}

// "1.8 L · petrol · d00b33…" for the vehicle picker.
export function vehicleSummary(device) {
  const parts = [];
  const litres = displacementText(device);
  if (litres) parts.push(litres);
  const fuel = fuelTypeName(device?.ProfileFuelType);
  if (fuel) parts.push(fuel.toLowerCase());
  if (device?.DeviceID) parts.push(`${device.DeviceID.slice(0, 6)}…`);
  return parts.join(' · ');
}

const FIELD_IDS = {
  fuelType: 'fuel-type',
  tankUsed: 'tank-used',
  tankLeft: 'tank-left',
  obd: 'obd-adjust',
  mpg: 'mpg-adjust',
  boost: 'boost-adjust',
  deviceId: 'device-id',
};

// [{ id, title, fields: [{ id, label, value, unset?, hint?, mono? }] }]; unset: nothing to
// show ("Not set", "—"), set dimmer.
export function vehicleGroups(device) {
  const d = device || {};
  const NOT_SET = t('vehicle.notSet');
  // key: the message (vehicle.field.*); the id stays as it was (data-field).
  const field = (key, value, more = {}) => ({
    id: FIELD_IDS[key] || key,
    label: t(`vehicle.field.${key}`),
    value: value ?? NOT_SET,
    unset: value === null || value === '—',
    ...more,
  });
  const hint = (id) => ({ hint: t(`vehicle.field.${id}Hint`) });
  const factor = (value) => {
    const n = positive(value);
    if (n === null) return null;
    return n === 1 ? t('vehicle.none', { value: `×${two.format(1)}` }) : `×${two.format(n)}`;
  };

  const capacity = positive(d.ProfileTankCapacity);
  const used = Number(d.ProfileTankUsed);
  const hasUsed = Number.isFinite(used) && used >= 0;
  const fuel = [
    field('fuelType', fuelTypeName(d.ProfileFuelType) || null),
    field('tank', capacity ? `${upToOne.format(capacity)} L` : null),
  ];
  if (hasUsed) fuel.push(field('tankUsed', `${one.format(used)} L`));
  if (capacity && hasUsed) {
    const left = Math.max(0, capacity - used);
    fuel.push(
      field(
        'tankLeft',
        `${one.format(left)} L · ${whole.format((left / capacity) * 100)} %`,
        hint('tankLeft')
      )
    );
  }
  const price = positive(d.ProfileFuelCost);
  // 600, but 1.85
  const priceText = price && (Number.isInteger(price) ? whole : two).format(price);
  fuel.push(
    field('price', price ? t('vehicle.perLitre', { price: priceText }) : null, hint('price'))
  );

  const ve = positive(d.ProfileVe);
  const drag = positive(d.ProfileDragCoeff);
  // kg: Torque uploads its profile in metric units, as the litres below.
  const weight = positive(d.ProfileWeight);
  const boost = Number(d.ProfileBoostAdjust);
  const logged = Number(d.ProfileOdometer);
  const first = date(d.CreatedAt);
  const last = date(d.LastSeen);

  return [
    {
      id: 'engine',
      title: t('vehicle.group.engine'),
      fields: [
        field('displacement', displacementText(d) || null),
        field('ve', ve ? `${whole.format(ve)} %` : null, hint('ve')),
        field('drag', drag ? two.format(drag) : null, hint('drag')),
        field('weight', weight ? `${whole.format(weight)} kg` : null, hint('weight')),
      ],
    },
    { id: 'fuel', title: t('vehicle.group.fuel'), fields: fuel },
    {
      id: 'corrections',
      title: t('vehicle.group.corrections'),
      fields: [
        field('obd', factor(d.ProfileOBDAdjust), hint('obd')),
        field('mpg', factor(d.ProfileMPGAdjust), hint('mpg')),
        field(
          'boost',
          Number.isFinite(boost)
            ? boost === 0
              ? t('vehicle.none', { value: '0' })
              : two.format(boost)
            : null,
          hint('boost')
        ),
      ],
    },
    {
      id: 'torque',
      title: t('vehicle.group.torque'),
      fields: [
        field(
          'logged',
          Number.isFinite(logged) && logged >= 0 ? `${whole.format(logged)} km` : null,
          hint('logged')
        ),
        field('first', first ? formatDay(first) : '—'),
        field('last', last ? formatDayTime(last) : '—'),
        field('deviceId', d.DeviceID || '—', { mono: true }),
      ],
    },
  ];
}
