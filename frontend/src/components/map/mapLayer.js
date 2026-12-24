// What the route on the map shows (R8): 'speed' (coloured by speed, at first) or 'events'
// (one colour, with its top speed, top revs and stops). Kept on this device, like the theme.
import { ref } from 'vue';

export const MAP_LAYERS = ['speed', 'events'];
const KEY = 'mapLayer';

function initial() {
  try {
    const stored = globalThis.localStorage?.getItem(KEY);
    if (MAP_LAYERS.includes(stored)) return stored;
  } catch {
    // storage blocked: the speed colours
  }
  return 'speed';
}

export const mapLayer = ref(initial());

export function setMapLayer(next) {
  if (!MAP_LAYERS.includes(next)) return;
  mapLayer.value = next;
  try {
    globalThis.localStorage?.setItem(KEY, next);
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
}
