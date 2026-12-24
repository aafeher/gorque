import { ref } from 'vue';

// Whether the command palette (7.2) is open, for the rail and top bar buttons that open
// it, and the shortcut to show next to them. Ctrl K and ⌘K both work everywhere; the
// label shows the one of this computer.
const open = ref(false);

const platform =
  typeof navigator === 'undefined'
    ? ''
    : navigator.userAgentData?.platform || navigator.platform || '';
const isMac = /mac|iphone|ipad|ipod/i.test(platform);
export const PALETTE_SHORTCUT = isMac ? '⌘K' : 'Ctrl K';
// For aria-keyshortcuts.
export const PALETTE_KEYS = 'Control+K Meta+K';

export function useCommandPalette() {
  return {
    open,
    show: () => (open.value = true),
    hide: () => (open.value = false),
    toggle: () => (open.value = !open.value),
  };
}
