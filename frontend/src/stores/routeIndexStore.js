import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from '@/api/client';
import { toRoutes } from '@/components/routes/routeFormat';

// Every vehicle and route of the account, for the command palette (7.2), and the routes
// opened lately. The route picker hands over what it loads, so on the dashboard the
// palette needs no request of its own; elsewhere it loads them when it opens. Cleared on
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
  const state = ref('idle'); // idle | loading | ready | error
  const error = ref(null);
  // The vehicle the dashboard shows (or showed last).
  const currentVehicle = ref(null);
  const recent = ref(readRecent()); // [{ vehicle, route }], newest first

  // When each list came (epoch ms).
  let at = { vehicles: 0, routes: {} };
  const fresh = (time) => Date.now() - (time || 0) <= FRESH_MS;
  let loading = null;

  function putVehicles(list) {
    vehicles.value = list || [];
    at.vehicles = Date.now();
  }
  function putRoutes(vehicleId, sessions) {
    sessionsOf.value = { ...sessionsOf.value, [vehicleId]: sessions };
    at.routes[vehicleId] = Date.now();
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
    loading = (async () => {
      try {
        if (needVehicles) putVehicles((await api.getDevices())?.devices);
        await Promise.all(
          needRoutes().map(async (v) => {
            const data = await api.getSessions(v.DeviceID);
            putRoutes(v.DeviceID, data?.sessions || []);
          })
        );
        state.value = 'ready';
      } catch (err) {
        error.value = err;
        state.value = 'error';
      } finally {
        loading = null;
      }
    })();
    return loading;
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
    vehicles.value = null;
    sessionsOf.value = {};
    state.value = 'idle';
    error.value = null;
    currentVehicle.value = null;
    recent.value = [];
    at = { vehicles: 0, routes: {} };
    localStorage.removeItem(RECENT_KEY);
  }

  return {
    vehicles,
    routesOf,
    state,
    error,
    currentVehicle,
    recent,
    putVehicles,
    putRoutes,
    setCurrentVehicle,
    load,
    visit,
    reset,
  };
});
