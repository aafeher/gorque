import { watch } from 'vue';
import { createI18n } from 'vue-i18n';
import { locale } from './locale.js';
import en from './en.js';
import hu from './hu.js';

// vue-i18n, Composition API mode: components call useI18n() for t(); plain modules hand
// back message keys and the page turns them into words where it shows them, so a message
// already on screen follows a language switch. The language itself lives in locale.js.
export const i18n = createI18n({
  legacy: false,
  locale: locale.value,
  fallbackLocale: 'en',
  messages: { en, hu },
});

watch(locale, (next) => {
  i18n.global.locale.value = next;
});

// t() outside components (the router, the toasts).
export const t = (...args) => i18n.global.t(...args);
