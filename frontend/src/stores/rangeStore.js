import { defineStore } from 'pinia';
import { ref } from 'vue';

// The stretch of the route picked on a chart (6.3): every chart shows it, the map picks it
// out. { from, to } in epoch ms, how it was picked: 'zoom' (a drag or the zoom buttons),
// 'pan' (dragging it along) or 'keys', and on which chart (`by`).
export const useRangeStore = defineStore('range', () => {
  const range = ref(null);
  // Keyboard: the start of a stretch being picked (Enter), until Enter again picks the end.
  const anchor = ref(null);

  function select(from, to, how = 'zoom', by = null) {
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return;
    const now = range.value;
    if (now && Math.abs(now.from - from) < 1 && Math.abs(now.to - to) < 1) return;
    range.value = { from, to, how, by };
  }
  function clear() {
    range.value = null;
    anchor.value = null;
  }
  function setAnchor(at) {
    anchor.value = at;
  }

  return { range, anchor, select, clear, setAnchor };
});
