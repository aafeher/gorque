import { ref, watchEffect } from 'vue';

// The interface language (9.1): English or Hungarian, kept on this device ("applied right
// away on this device", R15). Without a choice it follows the browser: Hungarian for hu-*,
// English otherwise. Only Vue's ref here, so the formatting helpers work in plain tests too.
export const LOCALES = ['en', 'hu'];
const STORAGE_KEY = 'locale';

// How each language writes numbers and dates: en-US "4,777.5" and "Sat, Jun 21, 2025";
// hu-HU "4777,5" (grouped from 10 000) and "2025. jún. 21., Szo". Times are on the clock
// chosen below.
const INTL = { en: 'en-US', hu: 'hu-HU' };

function initialLocale() {
  let stored = null;
  try {
    stored = globalThis.localStorage?.getItem(STORAGE_KEY);
  } catch {
    // storage blocked: follow the browser
  }
  if (LOCALES.includes(stored)) return stored;
  const preferred = globalThis.navigator?.languages?.[0] || globalThis.navigator?.language || '';
  return preferred.toLowerCase().startsWith('hu') ? 'hu' : 'en';
}

export const locale = ref(initialLocale());

export function setLocale(next) {
  if (!LOCALES.includes(next)) return;
  locale.value = next;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, next);
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
}

// The clock times are written on (10.2, R15): 24-hour ("19:37") unless 12-hour is chosen
// ("7:37 PM", "du. 7:37"). Kept on this device too.
export const HOUR_CLOCKS = ['24', '12'];
const CLOCK_KEY = 'hourClock';

function initialClock() {
  try {
    if (globalThis.localStorage?.getItem(CLOCK_KEY) === '12') return '12';
  } catch {
    // storage blocked
  }
  return '24';
}

export const hourClock = ref(initialClock());

export function setHourClock(next) {
  if (!HOUR_CLOCKS.includes(next)) return;
  hourClock.value = next;
  try {
    globalThis.localStorage?.setItem(CLOCK_KEY, next);
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
}

// The page says which language it is in, for screen readers, hyphenation and spell checks.
if (globalThis.document) {
  watchEffect(() => {
    document.documentElement.lang = locale.value;
  });
}

// A formatter that writes in the language of the moment: the same format() as Intl's, so
// modules keep their formatters as constants. Reading the locale inside format() lets a
// computed that formats something run again when the language changes. A date format with
// hours follows the clock too: on the 12-hour one the hour goes unpadded ("7:37 PM").
function localized(Kind, options) {
  const made = {};
  const hasHours = Kind === Intl.DateTimeFormat && 'hour' in options;
  const current = () => {
    const code = locale.value;
    const twelve = hasHours && hourClock.value === '12';
    const key = twelve ? `${code}-12` : code;
    if (!made[key]) {
      const own = twelve ? { ...options, hour: 'numeric', hourCycle: 'h12' } : options;
      made[key] = new Kind(INTL[code], own);
    }
    return made[key];
  };
  return {
    format: (value) => current().format(value),
    formatToParts: (value) => current().formatToParts(value),
  };
}

export const numberFormat = (options) => localized(Intl.NumberFormat, options);
export const dateFormat = (options) => localized(Intl.DateTimeFormat, options);
