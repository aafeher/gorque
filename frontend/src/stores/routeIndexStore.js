import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from '@/api/client';
import { toRoutes } from '@/components/routes/routeFormat';

// Every vehicle and route of the account, for the command palette (7.2) and the vehicles
// page (10.1), the routes' figures (GET /session/stats) for that page, and the routes
// opened lately. The route picker hands over what it loads, so after the dashboard the
// others need no request of their own; elsewhere they load what they need. Cleared on
// signing out, so the next account starts empty.
const RECENT_KEY = 'recentRoutes';
const RECENT_MAX = 6;
// Lists older than this are fetched again when the palette opens (new uploads).
const FRESH_MS = 5 * 60 * 1000;

function readRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(list)
      ? list.filter((r) => typeof r?.vehicle === 'string' && typeof r?.route === 'string')
      : [];
  } catch {
    return [];
  }
}

export const useRouteIndexStore = defineStore('routeIndex', () => {
  const vehicles = ref(null); // null: not loaded yet
  const sessionsOf = ref({}); // vehicle id -> its sessions, as the server sent them
  // vehicle id -> rows of toRoutes(); made again when the language changes (their words).
  const routesOf = computed(() =>
    Object.fromEntries(Object.entries(sessionsOf.value).map(([id, list]) => [id, toRoutes(list)]))
  );
  // vehicle id -> the figures of its routes by route id, and how getting them goes
  // (loading | ready | error). Figures already there stay on show while newer ones load.
  const statsOf = ref({});
  const statsState = ref({});
  const state = ref('idle'); // idle | loading | ready | error
  const error = ref(null);
  // The vehicle the dashboard shows (or showed last).
  const currentVehicle = ref(null);
  const recent = ref(readRecent()); // [{ vehicle, route }], newest first

  // When each list came (epoch ms).
  let at = { vehicles: 0, routes: {}, stats: {} };
  const fresh = (time) => Date.now() - (time || 0) <= FRESH_MS;
  let loading = null;
  let statsLoading = {};
  // Raised on signing out: an answer for the account before is dropped.
  let generation = 0;

  function putVehicles(list) {
    vehicles.value = list || [];
    at.vehicles = Date.now();
  }
  function putRoutes(vehicleId, sessions) {
    sessionsOf.value = { ...sessionsOf.value, [vehicleId]: sessions };
    at.routes[vehicleId] = Date.now();
  }
  function putStats(vehicleId, stats) {
    statsOf.value = { ...statsOf.value, [vehicleId]: stats || {} };
    statsState.value = { ...statsState.value, [vehicleId]: 'ready' };
    at.stats[vehicleId] = Date.now();
  }
  function setCurrentVehicle(id) {
    currentVehicle.value = id;
  }

  // Whatever is missing or old: the vehicles, then the routes of each. What is there
  // stays on show meanwhile.
  function load({ force = false } = {}) {
    if (loading) return loading;
    const needVehicles = force || !vehicles.value || !fresh(at.vehicles);
    const needRoutes = () => vehicles.value.filter((v) => force || !fresh(at.routes[v.DeviceID]));
    if (!needVehicles && !needRoutes().length) {
      state.value = 'ready';
      return Promise.resolve();
    }
    state.value = 'loading';
    error.value = null;
    const own = generation;
    loading = (async () => {
      try {
        if (needVehicles) {
          const list = (await api.getDevices())?.devices;
          if (own !== generation) return;
          putVehicles(list);
        }
        await Promise.all(
          needRoutes().map(async (v) => {
            const data = await api.getSessions(v.DeviceID);
            if (own === generation) putRoutes(v.DeviceID, data?.sessions || []);
          })
        );
        if (own === generation) state.value = 'ready';
      } catch (err) {
        if (own !== generation) return;
        error.value = err;
        state.value = 'error';
      } finally {
        if (own === generation) loading = null;
      }
    })();
    return loading;
  }

  // Only the vehicles, as they are now (the settings page's last upload). A failure is the
  // caller's to show.
  async function loadVehicles() {
    const own = generation;
    const list = (await api.getDevices())?.devices;
    if (own === generation) putVehicles(list);
  }

  // The figures of one vehicle's routes, unless fresh ones are there.
  function loadStats(vehicleId, { force = false } = {}) {
    if (statsLoading[vehicleId]) return statsLoading[vehicleId];
    if (!force && statsOf.value[vehicleId] && fresh(at.stats[vehicleId])) {
      return Promise.resolve();
    }
    statsState.value = { ...statsState.value, [vehicleId]: 'loading' };
    const own = generation;
    const request = (async () => {
      try {
        const data = await api.getSessionStats(vehicleId);
        if (own === generation) putStats(vehicleId, data?.stats);
      } catch {
        if (own === generation) statsState.value = { ...statsState.value, [vehicleId]: 'error' };
      } finally {
        if (own === generation) delete statsLoading[vehicleId];
      }
    })();
    statsLoading[vehicleId] = request;
    return request;
  }

  // A route was opened: first in the recent list.
  function visit(vehicle, route) {
    if (!vehicle || !route) return;
    const list = [
      { vehicle, route },
      ...recent.value.filter((r) => !(r.vehicle === vehicle && r.route === route)),
    ].slice(0, RECENT_MAX);
    recent.value = list;
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  }

  function reset() {
    generation += 1;
    loading = null;
    statsLoading = {};
    vehicles.value = null;
    sessionsOf.value = {};
    statsOf.value = {};
    statsState.value = {};
    state.value = 'idle';
    error.value = null;
    currentVehicle.value = null;
    recent.value = [];
    at = { vehicles: 0, routes: {}, stats: {} };
    localStorage.removeItem(RECENT_KEY);
  }

  return {
    vehicles,
    routesOf,
    statsOf,
    statsState,
    state,
    error,
    currentVehicle,
    recent,
    putVehicles,
    putRoutes,
    putStats,
    setCurrentVehicle,
    load,
    loadVehicles,
    loadStats,
    visit,
    reset,
  };
});
