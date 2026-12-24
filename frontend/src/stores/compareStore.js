import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { api } from '@/api/client';
import { ALIGNS, keyFor } from '@/components/compare/compareSeries';
import { TRACK_KEYS, mergeRows, planChunks, withReadings } from './routeLoad.js';

// The readings of the routes compared (12, R17), each route on its own: how many readings
// each field has (GET /data/fields), then its track, then the metrics the charts show
// (want), a stretch at a time, as the dashboard loads one (routeLoad.js). The routes load
// side by side; one that fails says so and the others go on.
//
// routes: { [id]: { counts, span, data, track, loaded: Set, state, error, metrics,
// metricsError } }: state 'loading' (nothing to draw yet), 'ready' (its track is in, in
// track) or 'error'; metrics the same for the charts' readings. Replaced, not changed, on
// every piece. A route taken off that was in stays a while, so putting it back (Back) is
// at once.
const KEEP = 8;
// How the charts line the routes up, kept on the device.
const ALIGN_KEY = 'gorque.compare.align';
function storedAlign() {
  try {
    const value = globalThis.localStorage?.getItem(ALIGN_KEY);
    return ALIGNS.includes(value) ? value : 'distance';
  } catch {
    return 'distance';
  }
}

export const useCompareStore = defineStore('compare', () => {
  const routes = shallowRef({});
  let deviceId = null;
  // The routes on their way: id -> AbortController.
  const running = new Map();
  // The metrics the charts show (keys), for every route.
  const wanted = shallowRef([]);
  // The charts' shared cursor: { x, source } (x in km or minutes, as the charts line the
  // routes up), or null.
  const cursor = ref(null);
  // 'distance' or 'time' (from the start).
  const align = ref(storedAlign());

  function setAlign(next) {
    if (!ALIGNS.includes(next) || next === align.value) return;
    align.value = next;
    cursor.value = null;
    try {
      globalThis.localStorage?.setItem(ALIGN_KEY, next);
    } catch {
      // storage blocked: the choice lasts until the page closes
    }
  }
  // The cursor from a chart, the keys or the map; hidden by the one that put it there (or
  // by anyone, with no source).
  function showCursor(x, source) {
    cursor.value = Number.isFinite(x) ? { x, source } : null;
  }
  function hideCursor(source) {
    if (!source || cursor.value?.source === source) cursor.value = null;
  }

  function set(id, patch) {
    routes.value = { ...routes.value, [id]: { ...routes.value[id], ...patch } };
  }

  // Some keys of a route, a stretch at a time, merged into its rows.
  async function fetchKeys(id, keys, signal, mine) {
    const entry = routes.value[id];
    const total = keys.reduce((sum, key) => sum + entry.counts[key], 0);
    // From the start again after a failure: the stretches in so far come once more.
    let data = entry.data;
    for (const stretch of planChunks(entry.span, total)) {
      const answer = await api.getSessionData(deviceId, id, {
        fields: keys,
        from: stretch.from,
        to: stretch.to,
        signal,
      });
      if (!mine()) return false;
      data = mergeRows(data, answer?.data);
    }
    set(id, { data, loaded: new Set([...routes.value[id].loaded, ...keys]) });
    return true;
  }

  // The keys the charts want that this route has and hasn't loaded.
  function missingKeys(entry) {
    const keys = wanted.value.map((key) => keyFor(entry.counts, key));
    return withReadings(keys, entry.counts).filter((key) => !entry.loaded.has(key));
  }

  async function load(id, { trackFirst = true } = {}) {
    const controller = new AbortController();
    running.set(id, controller);
    const signal = controller.signal;
    const mine = () => running.get(id) === controller;
    try {
      if (trackFirst) {
        set(id, { state: 'loading', error: null });
        if (!routes.value[id].counts) {
          const answer = await api.getSessionFields(deviceId, id, { signal });
          if (!mine()) return;
          set(id, {
            counts: answer?.fields || {},
            span: { from: answer?.from, to: answer?.to, first: answer?.first, last: answer?.last },
          });
        }
        const entry = routes.value[id];
        const keys = withReadings(TRACK_KEYS, entry.counts).filter((key) => !entry.loaded.has(key));
        if (keys.length && !(await fetchKeys(id, keys, signal, mine))) return;
        set(id, { state: 'ready', track: routes.value[id].data });
      }
      // Then the charts' metrics; again while more are wanted meanwhile.
      for (let keys = missingKeys(routes.value[id]); keys.length; ) {
        set(id, { metrics: 'loading', metricsError: null });
        if (!(await fetchKeys(id, keys, signal, mine))) return;
        keys = missingKeys(routes.value[id]);
      }
      set(id, { metrics: 'ready', metricsError: null });
    } catch (error) {
      if (!mine()) return;
      if (routes.value[id].state === 'ready') set(id, { metrics: 'error', metricsError: error });
      else set(id, { state: 'error', error });
    } finally {
      if (mine()) running.delete(id);
    }
  }

  // A route whose track is in, but not all the charts want (or cut off on the way).
  const owesMetrics = (entry) =>
    entry.state === 'ready' && (missingKeys(entry).length > 0 || entry.metrics === 'loading');

  // The metrics the charts show now: each route loads those it hasn't.
  function want(keys) {
    wanted.value = [...new Set(keys)];
    for (const [id, entry] of Object.entries(routes.value)) {
      if (!running.has(id) && owesMetrics(entry)) load(id, { trackFirst: false });
    }
  }

  function stop(id) {
    running.get(id)?.abort();
    running.delete(id);
  }

  // The routes on show now: those not in yet start loading; those taken off stop, and the
  // ones loaded stay, the latest few.
  function open(device, ids) {
    if (device !== deviceId) reset();
    deviceId = device;
    const next = {};
    for (const id of ids) {
      next[id] = routes.value[id] || {
        counts: null,
        span: null,
        data: {},
        track: null,
        loaded: new Set(),
      };
    }
    const kept = Object.keys(routes.value)
      .filter((id) => !ids.includes(id))
      .filter((id) => {
        // One whose track is in stays, without loading more meanwhile.
        stop(id);
        return routes.value[id].state === 'ready';
      })
      .slice(-(KEEP - ids.length));
    for (const id of kept) next[id] = routes.value[id];
    routes.value = next;
    for (const id of ids) {
      if (running.has(id)) continue;
      if (routes.value[id].state === undefined) load(id);
      else if (owesMetrics(routes.value[id])) load(id, { trackFirst: false });
    }
  }

  // Leaving the page: the routes on their way stop; those loaded stay for coming back.
  function pause() {
    for (const id of [...running.keys()]) stop(id);
    routes.value = Object.fromEntries(
      Object.entries(routes.value).filter(([, entry]) => entry.state === 'ready')
    );
  }

  // After a failure: on from where it stopped.
  function retry(id) {
    const entry = routes.value[id];
    if (!entry || running.has(id)) return;
    if (entry.state === 'error') load(id);
    else if (entry.metrics === 'error') load(id, { trackFirst: false });
  }

  function reset() {
    for (const id of [...running.keys()]) stop(id);
    routes.value = {};
    deviceId = null;
    cursor.value = null;
  }

  return {
    routes,
    wanted,
    cursor,
    align,
    setAlign,
    showCursor,
    hideCursor,
    open,
    want,
    pause,
    retry,
    reset,
  };
});
