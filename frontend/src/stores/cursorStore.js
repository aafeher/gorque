import { defineStore } from 'pinia';
import { ref } from 'vue';

// The moment of the route under the pointer, shared by the map and every chart: hovering
// one moves the marker on all of them (6.2). Times are epoch ms of a reading.
export const useCursorStore = defineStore('cursor', () => {
  const time = ref(null);
  // Who set it: 'map', 'chart-<id>' or 'keys-<id>'. A pointer leaving clears only its own.
  const source = ref(null);

  function show(at, from) {
    time.value = at;
    source.value = from;
  }
  function hide(from) {
    if (from && source.value !== from) return;
    time.value = null;
    source.value = null;
  }

  return { time, source, show, hide };
});
