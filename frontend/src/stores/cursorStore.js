import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { useReplayStore } from '@/stores/replayStore';

// The moment of the route on show, shared by the map and every chart: hovering one moves
// the marker on all of them (6.2). Times are epoch ms. Two layers: the moment pointed at
// (pointer, tap or keys) and under it the replay's (R10), which comes back when the pointer
// leaves.
export const useCursorStore = defineStore('cursor', () => {
  const replay = useReplayStore();
  const pointed = ref(null);
  // Who pointed: 'map', 'chart-<id>' or 'keys-<id>'. A pointer leaving clears only its own.
  const source = ref(null);
  const time = computed(() => pointed.value ?? replay.time);
  const pointing = computed(() => pointed.value !== null);

  function show(at, from) {
    pointed.value = at;
    source.value = from;
  }
  function hide(from) {
    if (from && source.value !== from) return;
    pointed.value = null;
    source.value = null;
  }

  return { time, source, pointing, show, hide };
});
