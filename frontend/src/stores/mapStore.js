import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { api } from '@/api/client';
import {
  SPEED_KEYS,
  TRACK_KEYS,
  allLoaded,
  countReadings,
  mergeRows,
  planChunks,
  planJobs,
  progressOf,
  withReadings,
} from './routeLoad.js';

// The records of the route on show, for the tiles, the map and the charts, loaded a piece at
// a time (R14, routeLoad.js): how many readings each field has, then the track, then the
// speeds, then the charts' metrics in the order of the charts (want()). Each piece is merged
// into dataMap.data as it comes.
export const useMapStore = defineStore('map', () => {
  const emptyData = () => ({ center: [0.0, 0.0], coords: [], data: {} });
  // Replaced, not changed, on every piece: the records are many and only read.
  const dataMap = shallowRef(emptyData());
  // { key: readings } of the route, and the window they are read from ({ from, to }, epoch
  // ms): null until GET /data/fields answers.
  const counts = shallowRef(null);
  const span = shallowRef(null);
  const loaded = shallowRef(new Set());
  // Readings of each key in so far (of a key on its way: the stretches already here).
  const points = shallowRef({});
  // The piece on its way ({ id, kind, keys }) and the ones after it.
  const job = shallowRef(null);
  const queue = shallowRef([]);
  // The records when the speeds were all in: what the tiles and the picked stretch's figures
  // are worked out from, so they don't change as the charts' metrics come.
  const summaryData = shallowRef(null);
  const countsLoading = ref(false);
  // The failed request's error (ApiError, or the fetch error when there was no answer);
  // describeError() words it for the page. The loading stops there until retry().
  const error = ref(null);

  const currentDeviceId = ref(null);
  const currentSessionId = ref(null);

  // The charts' metrics, as they are laid out: [{ id, keys }].
  let wanted = [];
  // A new route (or a reset) makes an older run's answers no news.
  let run = 0;
  let pumping = null;
  let controller = null;

  const initialized = computed(() => counts.value !== null);
  // Something on its way, or to come: not after a failure, until retry().
  const loading = computed(
    () => countsLoading.value || !!job.value || (queue.value.length > 0 && !error.value)
  );
  const trackReady = computed(
    () => initialized.value && allLoaded(TRACK_KEYS, counts.value, loaded.value)
  );
  const speedReady = computed(
    () => trackReady.value && allLoaded(SPEED_KEYS, counts.value, loaded.value)
  );
  // The fields with readings on the route.
  const fieldKeys = computed(() => withReadings(Object.keys(counts.value || {}), counts.value));
  const loadState = computed(() => ({
    counts: counts.value,
    loaded: loaded.value,
    points: points.value,
    job: job.value,
    queue: queue.value,
    failed: !!error.value && !job.value,
  }));
  // How far the speeds are (0–1), for the map's preview.
  const speedProgress = computed(() => {
    const { loaded: done, total } = progressOf(SPEED_KEYS, loadState.value);
    return total ? done / total : 1;
  });
  // How far all that is asked for is (0–1); null before the counts.
  const progress = computed(() => {
    if (!counts.value) return null;
    const keys = [
      ...loaded.value,
      ...(job.value?.keys || []),
      ...queue.value.flatMap((next) => next.keys),
    ];
    const { loaded: done, total } = progressOf(keys, loadState.value);
    return total ? done / total : 1;
  });

  function replan() {
    if (!counts.value) return;
    queue.value = planJobs({
      counts: counts.value,
      loaded: loaded.value,
      busy: job.value?.keys,
      panels: wanted,
    });
  }

  function keepSummary() {
    if (!summaryData.value && speedReady.value) summaryData.value = dataMap.value.data;
  }

  async function loadJob(next, mine, signal) {
    const total = next.keys.reduce((sum, key) => sum + counts.value[key], 0);
    // From the start again after a failure: the stretches already merged come once more.
    points.value = { ...points.value, ...Object.fromEntries(next.keys.map((key) => [key, 0])) };
    if (next.kind === 'track') dataMap.value = { ...dataMap.value, coords: [] };
    for (const stretch of planChunks(span.value, total)) {
      const answer = await api.getSessionData(currentDeviceId.value, currentSessionId.value, {
        fields: next.keys,
        from: stretch.from,
        to: stretch.to,
        signal,
      });
      if (mine !== run) return;
      const rows = answer?.data || {};
      // The map opens on the middle of the first stretch with positions, then fits the route.
      const center =
        next.kind === 'track' && answer?.coords?.length && !dataMap.value.coords.length
          ? answer.center
          : dataMap.value.center;
      const coords =
        next.kind === 'track'
          ? [...dataMap.value.coords, ...(answer?.coords || [])]
          : dataMap.value.coords;
      dataMap.value = { center, coords, data: mergeRows(dataMap.value.data, rows) };
      const found = countReadings(rows, next.keys);
      const sum = { ...points.value };
      for (const key of next.keys) sum[key] = (sum[key] || 0) + found[key];
      points.value = sum;
    }
  }

  // One piece after the other while there are any and nothing failed.
  async function pump(mine) {
    if (pumping === mine) return;
    pumping = mine;
    try {
      while (mine === run && !error.value) {
        replan();
        const next = queue.value[0];
        if (!next) break;
        queue.value = queue.value.slice(1);
        job.value = next;
        await loadJob(next, mine, controller.signal);
        if (mine !== run) return;
        loaded.value = new Set([...loaded.value, ...next.keys]);
        job.value = null;
        keepSummary();
      }
    } catch (err) {
      if (mine !== run) return;
      error.value = err;
      job.value = null;
      replan();
    } finally {
      if (pumping === mine) pumping = null;
    }
  }

  async function start() {
    const mine = run;
    error.value = null;
    if (!counts.value) {
      countsLoading.value = true;
      try {
        const answer = await api.getSessionFields(currentDeviceId.value, currentSessionId.value, {
          signal: controller.signal,
        });
        if (mine !== run) return;
        counts.value = answer?.fields || {};
        span.value = {
          from: answer?.from,
          to: answer?.to,
          first: answer?.first,
          last: answer?.last,
        };
      } catch (err) {
        if (mine !== run) return;
        error.value = err;
        return;
      } finally {
        if (mine === run) countsLoading.value = false;
      }
    }
    replan();
    keepSummary();
    pump(mine);
  }

  // Shows this route: loads what it needs, unless it is the one on show already.
  function openRoute(deviceId, sessionId) {
    if (currentDeviceId.value === deviceId && currentSessionId.value === sessionId) {
      return;
    }
    clear();
    currentDeviceId.value = deviceId;
    currentSessionId.value = sessionId;
    start();
  }

  // The charts' metrics, in their order: loaded after the speeds, one chart after the other.
  function want(panels) {
    wanted = panels.map((panel) => ({ id: panel.id, keys: [...panel.keys] }));
    if (!counts.value || error.value) return;
    replan();
    pump(run);
  }

  // After a failure: on from where it stopped.
  function retry() {
    if (!currentSessionId.value || loading.value) return;
    start();
  }

  function clear() {
    run++;
    controller?.abort();
    controller = new AbortController();
    dataMap.value = emptyData();
    counts.value = null;
    span.value = null;
    loaded.value = new Set();
    points.value = {};
    job.value = null;
    queue.value = [];
    summaryData.value = null;
    countsLoading.value = false;
    error.value = null;
  }

  function resetState() {
    clear();
    currentDeviceId.value = null;
    currentSessionId.value = null;
  }

  return {
    dataMap,
    counts,
    fieldKeys,
    loaded,
    points,
    job,
    queue,
    summaryData,
    initialized,
    loading,
    error,
    trackReady,
    speedReady,
    speedProgress,
    progress,
    loadState,
    openRoute,
    want,
    retry,
    resetState,
    currentDeviceId,
    currentSessionId,
  };
});
