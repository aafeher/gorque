import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import {
  FIRST_LAYOUT,
  PRESET_IDS,
  presetPanels,
  readLists,
  sameLayout,
  toLists,
  toPanels,
} from '@/components/charts/layouts';

// The chart layout on show (R9b) and the one a route opens with (R15's "Default chart
// layout"), kept on this device like the other preferences. current: a ready-made layout
// (layouts.js PRESETS) or 'custom', the user's own. Changing any layout makes it the custom
// one: there is one, the last one changed.
const STORAGE_KEY = 'chartLayout';
const DEFAULT_KEY = 'chartLayoutDefault';
// The default: a ready-made layout, 'custom', or 'last', the one on show when the last
// route was left.
export const DEFAULT_CHOICES = ['last', ...PRESET_IDS, 'custom'];

const storage = () => globalThis.localStorage;
function readStored() {
  try {
    const saved = JSON.parse(storage()?.getItem(STORAGE_KEY) || '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}
function readDefault() {
  const value = storage()?.getItem(DEFAULT_KEY);
  return DEFAULT_CHOICES.includes(value) ? value : 'last';
}

export const useLayoutStore = defineStore('layout', () => {
  const saved = readStored();
  // Units are not known yet (the server names them): only doubles and overfull panels go.
  const lists = readLists(saved.custom, () => '');
  const custom = ref(lists ? toPanels(lists) : null);
  const last = ref(
    PRESET_IDS.includes(saved.last) || (saved.last === 'custom' && custom.value)
      ? saved.last
      : FIRST_LAYOUT
  );
  const preference = ref(readDefault());

  const usable = (id) => PRESET_IDS.includes(id) || (id === 'custom' && !!custom.value);
  const opening = () => {
    const want = preference.value === 'last' ? last.value : preference.value;
    return usable(want) ? want : FIRST_LAYOUT;
  };
  const current = ref(opening());

  const panels = computed(() =>
    current.value === 'custom' ? custom.value : presetPanels(current.value)
  );

  // The charts shown as a table (11.5), by id: for the visit, not part of the layout. Picking
  // another layout shows its charts as charts; a chart taken off loses its choice.
  const tables = ref(new Set());
  function showTable(id, on) {
    const next = new Set(tables.value);
    if (on) next.add(id);
    else next.delete(id);
    tables.value = next;
  }
  watch(panels, (list) => {
    const ids = new Set((list || []).map((panel) => panel.id));
    if ([...tables.value].some((id) => !ids.has(id))) {
      tables.value = new Set([...tables.value].filter((id) => ids.has(id)));
    }
  });

  function save() {
    try {
      storage()?.setItem(
        STORAGE_KEY,
        JSON.stringify({ custom: custom.value && toLists(custom.value), last: last.value })
      );
    } catch {
      // Private browsing with no room: the layout lasts as long as the page.
    }
  }

  // A new route opens with the default layout.
  function openRoute() {
    const next = opening();
    if (next !== current.value) tables.value = new Set();
    current.value = next;
  }

  function choose(id) {
    if (!usable(id)) return;
    if (id !== current.value) tables.value = new Set();
    current.value = id;
    last.value = id;
    save();
  }

  /**
   * The layout on show becomes next (from a layouts.js change), as the custom one. Returns
   * what to put back for an undo, and whether a custom layout other than the one on show was
   * replaced; null when next is null (the change was not allowed).
   */
  function change(next) {
    if (!next) return null;
    const before = { current: current.value, custom: custom.value, last: last.value };
    const replaced =
      current.value !== 'custom' && !!custom.value && !sameLayout(custom.value, panels.value);
    custom.value = next;
    current.value = 'custom';
    last.value = 'custom';
    save();
    return { before, replaced };
  }

  function restore(before) {
    custom.value = before.custom;
    current.value = usable(before.current) ? before.current : FIRST_LAYOUT;
    last.value = before.last;
    save();
  }

  function setPreference(value) {
    if (!DEFAULT_CHOICES.includes(value)) return;
    preference.value = value;
    try {
      storage()?.setItem(DEFAULT_KEY, value);
    } catch {
      // As in save().
    }
  }

  return {
    current,
    custom,
    panels,
    preference,
    tables,
    showTable,
    openRoute,
    choose,
    change,
    restore,
    setPreference,
  };
});
