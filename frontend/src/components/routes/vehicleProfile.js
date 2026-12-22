// The vehicle profile Torque Pro uploads (Profile* fields of GET /device), as labelled,
// grouped values with units. Bookkeeping fields (ID, UserID, Version, UpdatedAt, User) are
// left out. Plain functions, no Vue. Numbers and dates are written in the language on show
// (i18n/locale.js); the words are English until 9.2.
import { dateFormat, numberFormat } from '../../i18n/locale.js';

// Torque's fuel type codes. 0 is petrol (the demo car); 1 is taken to be diesel, as in
// Torque's list; any other code is shown as it is.
const FUEL_TYPES = { 0: 'Petrol', 1: 'Diesel' };

export function fuelTypeName(code) {
  if (code === null || code === undefined || code === '') return '';
  return FUEL_TYPES[code] || `Fuel code ${code}`;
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
const NOT_SET = 'Not set';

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

// [{ id, title, fields: [{ id, label, value, hint?, mono? }] }]
export function vehicleGroups(device) {
  const d = device || {};
  const factor = (value) => {
    const n = positive(value);
    if (n === null) return NOT_SET;
    return n === 1 ? '×1.00 (none)' : `×${two.format(n)}`;
  };

  const capacity = positive(d.ProfileTankCapacity);
  const used = Number(d.ProfileTankUsed);
  const hasUsed = Number.isFinite(used) && used >= 0;
  const fuel = [
    { id: 'fuel-type', label: 'Fuel type', value: fuelTypeName(d.ProfileFuelType) || NOT_SET },
    {
      id: 'tank',
      label: 'Tank capacity',
      value: capacity ? `${upToOne.format(capacity)} L` : NOT_SET,
    },
  ];
  if (hasUsed) {
    fuel.push({
      id: 'tank-used',
      label: 'Used since fill-up',
      value: `${one.format(used)} L`,
    });
  }
  if (capacity && hasUsed) {
    const left = Math.max(0, capacity - used);
    fuel.push({
      id: 'tank-left',
      label: 'Left in tank',
      value: `${one.format(left)} L · ${whole.format((left / capacity) * 100)} %`,
      hint: 'Estimate: capacity minus the fuel used since the tank was filled.',
    });
  }
  const price = positive(d.ProfileFuelCost);
  fuel.push({
    id: 'price',
    label: 'Fuel price',
    value: price ? `${two.format(price).replace(/\.00$/, '')} per litre` : NOT_SET,
    hint: 'In the currency set in Torque.',
  });

  const ve = positive(d.ProfileVe);
  const drag = positive(d.ProfileDragCoeff);
  const boost = Number(d.ProfileBoostAdjust);
  const logged = Number(d.ProfileOdometer);
  const first = date(d.CreatedAt);
  const last = date(d.LastSeen);

  return [
    {
      id: 'engine',
      title: 'Engine and power',
      fields: [
        { id: 'displacement', label: 'Displacement', value: displacementText(d) || NOT_SET },
        {
          id: 've',
          label: 'Volumetric efficiency',
          value: ve ? `${whole.format(ve)} %` : NOT_SET,
          hint: 'How well the engine fills with air; gives the air flow when the car has no MAF sensor.',
        },
        {
          id: 'drag',
          label: 'Drag coefficient',
          value: drag ? two.format(drag) : NOT_SET,
          hint: 'Air resistance of the body (Cd), for the power estimate.',
        },
      ],
    },
    { id: 'fuel', title: 'Fuel', fields: fuel },
    {
      id: 'corrections',
      title: 'Corrections',
      fields: [
        {
          id: 'obd-adjust',
          label: 'Speed (OBD)',
          value: factor(d.ProfileOBDAdjust),
          hint: 'Scales the speed the car reports.',
        },
        {
          id: 'mpg-adjust',
          label: 'Fuel economy',
          value: factor(d.ProfileMPGAdjust),
          hint: 'Scales the calculated fuel use.',
        },
        {
          id: 'boost-adjust',
          label: 'Boost',
          value: Number.isFinite(boost) ? (boost === 0 ? '0 (none)' : two.format(boost)) : NOT_SET,
          hint: 'Offset added to the turbo boost reading.',
        },
      ],
    },
    {
      id: 'torque',
      title: 'Torque uploads',
      fields: [
        {
          id: 'logged',
          label: 'Distance logged',
          value: Number.isFinite(logged) && logged >= 0 ? `${whole.format(logged)} km` : NOT_SET,
          hint: "Driven with this profile in Torque; not the car's odometer.",
        },
        { id: 'first', label: 'First upload', value: first ? formatDay(first) : '—' },
        { id: 'last', label: 'Last upload', value: last ? formatDayTime(last) : '—' },
        { id: 'device-id', label: 'Device ID', value: d.DeviceID || '—', mono: true },
      ],
    },
  ];
}
