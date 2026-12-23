import { defineStore } from 'pinia';
import { shallowRef } from 'vue';
import { api } from '@/api/client';
import { TRACK_KEYS, mergeRows, planChunks, withReadings } from './routeLoad.js';

// The readings of the routes compared (12, R17), each route on its own: how many readings
// each field has (GET /data/fields), then its track, a stretch at a time, as the dashboard
// loads one (routeLoad.js). The routes load side by side; one that fails says so and the
// others go on.
//
// routes: { [id]: { counts, span, data, loaded: Set, state, error } }, state 'loading'
// (nothing to draw yet), 'ready' (its track is in) or 'error'. Replaced, not changed, on
// every piece. A route taken off that was in stays a while, so putting it back (Back) is
// at once.
const KEEP = 8;

export const useCompareStore = defineStore('compare', () => {
  const routes = shallowRef({});
  let deviceId = null;
  // The routes on their way: id -> AbortController.
  const running = new Map();

  function set(id, patch) {
    routes.value = { ...routes.value, [id]: { ...routes.value[id], ...patch } };
  }

  async function load(id) {
    const controller = new AbortController();
    running.set(id, controller);
    const signal = controller.signal;
    const mine = () => running.get(id) === controller;
    set(id, { state: 'loading', error: null });
    try {
      let entry = routes.value[id];
      if (!entry.counts) {
        const answer = await api.getSessionFields(deviceId, id, { signal });
        if (!mine()) return;
        set(id, {
          counts: answer?.fields || {},
          span: { from: answer?.from, to: answer?.to, first: answer?.first, last: answer?.last },
        });
        entry = routes.value[id];
      }
      const keys = withReadings(TRACK_KEYS, entry.counts).filter((key) => !entry.loaded.has(key));
      if (keys.length) {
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
          if (!mine()) return;
          data = mergeRows(data, answer?.data);
        }
        set(id, { data, loaded: new Set([...entry.loaded, ...keys]) });
      }
      set(id, { state: 'ready' });
    } catch (error) {
      if (!mine()) return;
      set(id, { state: 'error', error });
    } finally {
      if (mine()) running.delete(id);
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
      next[id] = routes.value[id] || { counts: null, span: null, data: {}, loaded: new Set() };
    }
    const kept = Object.keys(routes.value)
      .filter((id) => !ids.includes(id))
      .filter((id) => {
        if (routes.value[id].state === 'ready') return true;
        stop(id);
        return false;
      })
      .slice(-(KEEP - ids.length));
    for (const id of kept) next[id] = routes.value[id];
    routes.value = next;
    for (const id of ids) {
      if (!running.has(id) && routes.value[id].state === undefined) load(id);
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
    if (routes.value[id]?.state === 'error' && !running.has(id)) load(id);
  }

  function reset() {
    for (const id of [...running.keys()]) stop(id);
    routes.value = {};
    deviceId = null;
  }

  return { routes, open, pause, retry, reset };
});
