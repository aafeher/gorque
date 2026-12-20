<script setup>
  // Vehicle picker and route list in one panel. Loads the vehicles and the chosen vehicle's
  // routes, and keeps the choice in the URL (?vehicle=…&route=…), so a reload or a shared
  // link opens the same route. Picking a route adds a history entry, so Back returns to
  // the route before.
  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { Car, CircleAlert, Route as RouteIcon } from '@lucide/vue';
  import { api } from '@/api/client';
  import BaseButton from '../ui/BaseButton.vue';
  import BaseEmptyState from '../ui/BaseEmptyState.vue';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';
  import RouteList from './RouteList.vue';
  import VehiclePicker from './VehiclePicker.vue';
  import { toRoutes } from './routeFormat';

  const emit = defineEmits(['vehicle-selected', 'route-selected', 'routes-changed']);
  const route = useRoute();
  const router = useRouter();

  const vehicles = ref([]);
  const vehiclesState = ref('loading'); // loading | ready | error
  const vehiclesError = ref('');
  const vehicleId = ref(null);

  const sessions = ref([]);
  const routesState = ref('idle'); // idle | loading | ready | error
  const routesError = ref('');
  const routeId = ref(null);

  const routes = computed(() => toRoutes(sessions.value));
  // The page steps through them (earlier / later route).
  watch(routes, (list) => emit('routes-changed', list), { immediate: true });

  function setQuery(changes, { push = false } = {}) {
    const query = { ...route.query, ...changes };
    for (const key of Object.keys(query)) if (query[key] == null) delete query[key];
    (push ? router.push : router.replace)({ query });
  }

  async function loadVehicles() {
    vehiclesState.value = 'loading';
    try {
      const data = await api.getDevices();
      vehicles.value = data?.devices || [];
      vehiclesState.value = 'ready';
      const wanted = vehicles.value.find((v) => v.DeviceID === route.query.vehicle);
      const first = wanted || vehicles.value[0];
      if (first) selectVehicle(first, { keepRoute: !!wanted });
    } catch (err) {
      vehiclesError.value = err.message;
      vehiclesState.value = 'error';
    }
  }

  async function loadRoutes(id, { wantedRoute = null } = {}) {
    routesState.value = 'loading';
    sessions.value = [];
    try {
      const data = await api.getSessions(id);
      if (vehicleId.value !== id) return; // the vehicle changed meanwhile
      sessions.value = data?.sessions || [];
      routesState.value = 'ready';
      const match = wantedRoute && routes.value.find((r) => r.id === wantedRoute);
      if (match) selectRoute(match);
      else if (wantedRoute) setQuery({ route: null });
    } catch (err) {
      if (vehicleId.value !== id) return;
      routesError.value = err.message;
      routesState.value = 'error';
    }
  }

  function selectVehicle(vehicle, { keepRoute = false } = {}) {
    const wantedRoute = keepRoute ? String(route.query.route || '') || null : null;
    vehicleId.value = vehicle.DeviceID;
    routeId.value = null;
    emit('vehicle-selected', vehicle);
    setQuery({ vehicle: vehicle.DeviceID, route: wantedRoute });
    loadRoutes(vehicle.DeviceID, { wantedRoute });
  }

  function selectRoute(item, { push = false } = {}) {
    if (item.id === routeId.value) return;
    routeId.value = item.id;
    emit('route-selected', item.session);
    if (route.query.route !== item.id) setQuery({ route: item.id }, { push });
  }

  // Back and forward: the URL changes, the panel follows.
  watch(
    () => route.query.route,
    (wanted) => {
      if (routesState.value !== 'ready' || (wanted || null) === routeId.value) return;
      const match = wanted && routes.value.find((r) => r.id === wanted);
      if (match) {
        selectRoute(match);
      } else {
        routeId.value = null;
        emit('route-selected', null);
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
        class="min-h-0 flex-1"
        @select="selectRoute($event, { push: true })"
      />
    </template>
  </section>
</template>
