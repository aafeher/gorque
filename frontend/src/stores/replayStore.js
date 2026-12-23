import { defineStore } from 'pinia';
import { ref } from 'vue';

// The replay of a route (R10): the moment it is at, whether it plays, how fast and whether
// the map follows the car. The moment is the shared cursor's too, under the one pointed at
// (cursorStore). Null until the replay is started or moved; kept for the visit.
export const SPEEDS = [1, 8, 32];

export const useReplayStore = defineStore('replay', () => {
  const time = ref(null);
  const playing = ref(false);
  const speed = ref(8);
  const follow = ref(true);

  function seek(at) {
    time.value = Number.isFinite(at) ? at : null;
  }
  function setSpeed(value) {
    if (SPEEDS.includes(value)) speed.value = value;
  }
  function setFollow(on) {
    follow.value = !!on;
  }
  // Another route, or none: nothing of this one's replay left.
  function reset() {
    playing.value = false;
    time.value = null;
  }

  return { time, playing, speed, follow, seek, setSpeed, setFollow, reset };
});
