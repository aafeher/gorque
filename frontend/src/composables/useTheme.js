import { ref } from 'vue';

// Light or dark. The stored choice is applied before the first paint by the inline
// script in index.html; this module only reads that state and changes it.
const STORAGE_KEY = 'darkMode';
const isDark = ref(document.documentElement.classList.contains('dark'));

function toggle() {
  isDark.value = !isDark.value;
  localStorage.setItem(STORAGE_KEY, String(isDark.value));
  document.documentElement.classList.toggle('dark', isDark.value);
}

export function useTheme() {
  return { isDark, toggle };
}
