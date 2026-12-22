import { watch } from 'vue';
import { createI18n } from 'vue-i18n';
import { locale } from './locale.js';
import en from './en.js';
import hu from './hu.js';

// vue-i18n, Composition API mode. The language itself lives in locale.js.
// Components call useI18n() for t(); plain modules call t() from here. Words made inside a
// computed or a template follow a language switch by themselves (t reads the language).
// What is kept for later (a toast, a form's error) is kept as a message (see say), so it
// is put into words where it shows, in the language of the moment.
export const i18n = createI18n({
  legacy: false,
  locale: locale.value,
  fallbackLocale: 'en',
  messages: { en, hu },
});

// At once (sync), so the words and the numbers (locale.js) never disagree, not even within
// the function that switched the language.
watch(
  locale,
  (next) => {
    i18n.global.locale.value = next;
  },
  { flush: 'sync' }
);

export const t = (...args) => i18n.global.t(...args);
export const te = (key) => i18n.global.te(key);

// A message in words: a key, { key, params }, a function that returns the words, or words
// as they are (the server's own); '' for none.
export function say(message) {
  if (!message) return '';
  if (typeof message === 'function') return message();
  if (typeof message === 'object') return t(message.key, message.params || {});
  return te(message) ? t(message) : message;
}

// The server names charts and metrics in English (Torque's names). In another language a
// known one by its own name, by the metric's Torque code; else the server's.
const CHART_TITLES = {
  Speeds: 'speeds',
  'Engine performance and load': 'engine',
  'Fuel consumption and efficiency': 'fuel',
};
export function metricName(key, name) {
  const id = `torque.metric.${key}`;
  return te(id) ? t(id) : name;
}
export function chartTitle(title) {
  const id = CHART_TITLES[title] && `torque.chart.${CHART_TITLES[title]}`;
  return id && te(id) ? t(id) : title;
}
