<script setup>
  // Vehicle picker and route list in one panel. Loads the vehicles and the chosen vehicle's
  // routes, and keeps the choice in the URL (?vehicle=…&route=…), so a reload or a shared
  // link opens the same route. Picking a route adds a history entry, so Back returns to
  // the route before. With autoSelect (wide screens) the newest route opens when none is
  // named; on a phone the list comes first.
  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { Car, CircleAlert, Route as RouteIcon } from '@lucide/vue';
  import { api } from '@/api/client';
  import { describeError } from '@/api/errors';
  import { useToastStore } from '@/stores/toastStore';
  import { useRouteIndexStore } from '@/stores/routeIndexStore';
  import BaseButton from '../ui/BaseButton.vue';
  import BaseEmptyState from '../ui/BaseEmptyState.vue';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';
  import RouteList from './RouteList.vue';
  import VehiclePicker from './VehiclePicker.vue';
  import { toRoutes } from './routeFormat';

  const props = defineProps({
    autoSelect: { type: Boolean, default: false },
  });
  const emit = defineEmits([
    'vehicle-selected',
    'route-selected',
    'routes-changed',
    'stats-changed',
  ]);
  const route = useRoute();
  const router = useRouter();
  const toasts = useToastStore();
  // What is loaded here, the command palette lists too.
  const index = useRouteIndexStore();
  // In words, with the server's own when it gave any.
  const say = (err) => {
    const text = describeError(err);
    if (!text) return '';
    return text.detail ? `${text.message} (Server: ${text.detail})` : text.message;
  };

  const vehicles = ref([]);
  const vehiclesState = ref('loading'); // loading | ready | error
  const vehiclesError = ref('');
  const vehicleId = ref(null);

  const sessions = ref([]);
  const routesState = ref('idle'); // idle | loading | ready | error
  const routesError = ref('');
  const routeId = ref(null);

  // The routes' figures for the list rows (8.2); the list works without them.
  const stats = ref(null);
  const statsState = ref('loading'); // loading | ready | error

  // The route header's tiles compare with them too (8.3).
  watch(stats, (value) => emit('stats-changed', value), { immediate: true });

  const routes = computed(() => toRoutes(sessions.value));
  // The page steps through them (earlier / later route).
  watch(routes, (list) => emit('routes-changed', list), { immediate: true });

  function setQuery(changes, { push = false } = {}) {
    const query = { ...route.query, ...changes };
    for (const key of Object.keys(query)) if (query[key] == null) delete query[key];
    return (push ? router.push : router.replace)({ query });
  }

  async function loadVehicles() {
    vehiclesState.value = 'loading';
    try {
      const data = await api.getDevices();
      vehicles.value = data?.devices || [];
      vehiclesState.value = 'ready';
      index.putVehicles(vehicles.value);
      const wanted = vehicles.value.find((v) => v.DeviceID === route.query.vehicle);
      const first = wanted || vehicles.value[0];
      // A link to a vehicle that isn't (any more) in this account: say so, show the first.
      if (route.query.vehicle && !wanted) {
        toasts.show({
          id: 'link',
          message: first
            ? `That vehicle isn't in your account. Showing ${first.ProfileName || 'your first vehicle'}.`
            : "That vehicle isn't in your account.",
        });
      }
      if (first) selectVehicle(first, { keepRoute: !!wanted });
    } catch (err) {
      vehiclesError.value = say(err);
      vehiclesState.value = 'error';
    }
  }

  async function loadStats(id) {
    statsState.value = 'loading';
    stats.value = null;
    try {
      const data = await api.getSessionStats(id);
      if (vehicleId.value !== id) return;
      stats.value = data?.stats || {};
      statsState.value = 'ready';
    } catch {
      if (vehicleId.value !== id) return;
      statsState.value = 'error';
    }
  }

  async function loadRoutes(id, { wantedRoute = null } = {}) {
    routesState.value = 'loading';
    sessions.value = [];
    loadStats(id); // alongside: the list shows without them
    try {
      const data = await api.getSessions(id);
      if (vehicleId.value !== id) return; // the vehicle changed meanwhile
      sessions.value = data?.sessions || [];
      routesState.value = 'ready';
      index.putRoutes(id, sessions.value);
      const match = wantedRoute && routes.value.find((r) => r.id === wantedRoute);
      const pick = match || (props.autoSelect ? routes.value[0] : null);
      // A link to a route that isn't (any more) there: say so.
      if (wantedRoute && !match) {
        toasts.show({ id: 'link', message: "That route wasn't found. It may have been deleted." });
      }
      if (pick) selectRoute(pick);
      else if (wantedRoute) setQuery({ route: null });
    } catch (err) {
      if (vehicleId.value !== id) return;
      routesError.value = say(err);
      routesState.value = 'error';
    }
  }

  function selectVehicle(vehicle, { keepRoute = false } = {}) {
    const wantedRoute = keepRoute ? String(route.query.route || '') || null : null;
    vehicleId.value = vehicle.DeviceID;
    routeId.value = null;
    index.setCurrentVehicle(vehicle.DeviceID);
    emit('vehicle-selected', vehicle);
    setQuery({ vehicle: vehicle.DeviceID, route: wantedRoute });
    loadRoutes(vehicle.DeviceID, { wantedRoute });
  }

  async function selectRoute(item, { push = false } = {}) {
    const changed = item.id !== routeId.value;
    routeId.value = item.id;
    // The URL first (also when the route stays: the rail's Dashboard link drops it), and
    // only then the page changes: the router keeps the list's scroll position for Back.
    if (route.query.route !== item.id || route.query.vehicle !== vehicleId.value) {
      await setQuery({ vehicle: vehicleId.value, route: item.id }, { push });
    }
    if (changed && routeId.value === item.id) {
      index.visit(vehicleId.value, item.id);
      emit('route-selected', item.session);
    }
  }

  // Back and forward, and the command palette: the URL changes, the panel follows. Another
  // vehicle first, with the route asked for.
  watch([() => route.query.vehicle, () => route.query.route], ([wantedVehicle, wanted]) => {
    if (vehiclesState.value !== 'ready') return;
    if (wantedVehicle && wantedVehicle !== vehicleId.value) {
      const other = vehicles.value.find((v) => v.DeviceID === wantedVehicle);
      if (other) return selectVehicle(other, { keepRoute: true });
    }
    if (routesState.value !== 'ready' || (wanted || null) === routeId.value) return;
    const match = wanted && routes.value.find((r) => r.id === wanted);
    const pick = match || (props.autoSelect ? routes.value[0] : null);
    if (pick) {
      selectRoute(pick);
    } else {
      routeId.value = null;
      emit('route-selected', null);
    }
  });

  // The window got wide enough to show a route next to the list: open the newest.
  watch(
    () => props.autoSelect,
    (on) => {
      if (on && routesState.value === 'ready' && !routeId.value && routes.value[0]) {
        selectRoute(routes.value[0]);
      }
    }
  );

  onMounted(loadVehicles);
</script>

<template>
  <section aria-label="Vehicle and routes" class="flex min-h-0 flex-col gap-3">
    <!-- Vehicle -->
    <BaseSkeleton v-if="vehiclesState === 'loading'" class="h-[58px]" />
    <BaseEmptyState
      v-else-if="vehiclesState === 'error'"
      :icon="CircleAlert"
      tone="danger"
      title="Could not load your vehicles"
      :description="vehiclesError"
    >
      <BaseButton variant="secondary" size="sm" @click="loadVehicles">Try again</BaseButton>
    </BaseEmptyState>
    <BaseEmptyState
      v-else-if="!vehicles.length"
      :icon="Car"
      title="No vehicle yet"
      description="A vehicle appears here after its first upload from Torque."
    />
    <template v-else>
      <VehiclePicker :vehicles="vehicles" :selected-id="vehicleId" @select="selectVehicle" />

      <!-- Routes -->
      <div v-if="routesState === 'loading'" class="space-y-2" aria-busy="true">
        <span class="sr-only">Loading routes…</span>
        <BaseSkeleton class="h-10" />
        <BaseSkeleton class="mt-4 h-3 w-24" />
        <BaseSkeleton v-for="n in 5" :key="n" class="h-9" />
      </div>
      <BaseEmptyState
        v-else-if="routesState === 'error'"
        :icon="CircleAlert"
        tone="danger"
        title="Could not load the routes"
        :description="routesError"
      >
        <BaseButton variant="secondary" size="sm" @click="loadRoutes(vehicleId)">
          Try again
        </BaseButton>
      </BaseEmptyState>
      <BaseEmptyState
        v-else-if="routesState === 'ready' && !routes.length"
        :icon="RouteIcon"
        title="No routes yet"
        description="Routes of this vehicle appear here after an upload from Torque."
      />
      <RouteList
        v-else-if="routesState === 'ready'"
        :routes="routes"
        :selected-id="routeId"
        :stats="stats"
        :stats-state="statsState"
        class="min-h-0 flex-1"
        @select="selectRoute($event, { push: true })"
        @retry-stats="loadStats(vehicleId)"
      />
    </template>
  </section>
</template>
