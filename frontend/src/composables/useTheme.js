import { computed, ref, watchEffect } from 'vue';

// The theme choice: light, dark, or system (follows the operating system, also while the
// app is open). Dark when nothing is stored (R18). The inline script in index.html applies
// the same rules before the first paint; keep the two in step.
const STORAGE_KEY = 'theme';
const LEGACY_KEY = 'darkMode'; // the old on/off switch: 'true' or 'false'
const DEFAULT_MODE = 'dark';
export const THEME_MODES = ['light', 'dark', 'system'];

function readStoredMode() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (THEME_MODES.includes(stored)) return stored;
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (legacy === null) return DEFAULT_MODE;
  // Keep the choice made with the old switch, under the new key.
  const migrated = legacy === 'true' ? 'dark' : 'light';
  localStorage.setItem(STORAGE_KEY, migrated);
  localStorage.removeItem(LEGACY_KEY);
  return migrated;
}

const mode = ref(readStoredMode());
const media = window.matchMedia('(prefers-color-scheme: dark)');
const systemDark = ref(media.matches);
media.addEventListener('change', (event) => {
  systemDark.value = event.matches;
});

const isDark = computed(() => (mode.value === 'system' ? systemDark.value : mode.value === 'dark'));
watchEffect(() => document.documentElement.classList.toggle('dark', isDark.value));

function setMode(next) {
  if (!THEME_MODES.includes(next)) return;
  mode.value = next;
  localStorage.setItem(STORAGE_KEY, next);
}

export function useTheme() {
  return { mode, isDark, systemDark, setMode };
}
