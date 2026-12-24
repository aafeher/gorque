<script setup>
  // Vehicle picker and route list in one panel. Loads the vehicles and the chosen vehicle's
  // routes, and keeps the choice in the URL (?vehicle=…&route=…), so a reload or a shared
  // link opens the same route. Without a vehicle in the URL, the one shown last (here or on
  // the vehicles page) comes first. Picking a route adds a history entry, so Back returns to
  // the route before. With autoSelect (wide screens) the newest route opens when none is
  // named; on a phone the list comes first. Before the first route (R13) it says so with
  // placeholders, tells the page (first-run), and looks for uploads by itself.
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { useRoute, useRouter } from 'vue-router';
  import { Car, CircleAlert, Route as RouteIcon } from '@lucide/vue';
  import { api } from '@/api/client';
  import { errorText } from '@/api/errors';
  import { useToastStore } from '@/stores/toastStore';
  import { useRouteIndexStore } from '@/stores/routeIndexStore';
  import BaseButton from '../ui/BaseButton.vue';
  import BaseEmptyState from '../ui/BaseEmptyState.vue';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';
  import RouteList from './RouteList.vue';
  import RoutesPlaceholder from './RoutesPlaceholder.vue';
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
    'stats-state',
    'first-run',
  ]);
  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const toasts = useToastStore();
  // What is loaded here, the command palette lists too.
  const index = useRouteIndexStore();

  const vehicles = ref([]);
  const vehiclesState = ref('loading'); // loading | ready | error
  // The failed request; put into words where it shows (errorText), in the language on show.
  const vehiclesError = ref(null);
  const vehicleId = ref(null);

  const sessions = ref([]);
  const routesState = ref('idle'); // idle | loading | ready | error
  const routesError = ref(null);
  const routeId = ref(null);

  // The routes' figures for the list rows (8.2); the list works without them.
  const stats = ref(null);
  const statsState = ref('loading'); // loading | ready | error

  // The route header's tiles compare with them too (8.3).
  watch(stats, (value) => emit('stats-changed', value), { immediate: true });
  watch(statsState, (value) => emit('stats-state', value), { immediate: true });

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
      const last = vehicles.value.find((v) => v.DeviceID === index.currentVehicle);
      const first = wanted || last || vehicles.value[0];
      // A link to a vehicle that isn't (any more) in this account: say so, show the first.
      if (route.query.vehicle && !wanted) {
        const name = first?.ProfileName;
        toasts.show({
          id: 'link',
          message: () =>
            first
              ? t('route.vehicleMissingShowing', { name: name || t('route.firstVehicle') })
              : t('route.vehicleMissing'),
        });
      }
      if (first) selectVehicle(first, { keepRoute: !!wanted });
    } catch (err) {
      vehiclesError.value = err;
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
      index.putStats(id, stats.value);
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
        toasts.show({ id: 'link', message: 'route.routeMissing' });
      }
      if (pick) selectRoute(pick);
      else if (wantedRoute) setQuery({ route: null });
    } catch (err) {
      if (vehicleId.value !== id) return;
      routesError.value = err;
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

  // The first run (10.3, R13): no vehicle yet, or the only one without routes. The page
  // shows the steps to the first route meanwhile (first-run: { vehicle, failed } or null).
  const firstRun = computed(
    () =>
      vehiclesState.value === 'ready' &&
      (!vehicles.value.length ||
        (vehicles.value.length === 1 && routesState.value === 'ready' && !routes.value.length))
  );
  const checkFailed = ref(false);
  watch(
    [firstRun, () => vehicles.value[0] || null, checkFailed],
    ([on, vehicle, failed]) => emit('first-run', on ? { vehicle, failed } : null),
    { immediate: true }
  );

  // Meanwhile it looks for uploads by itself: every few seconds while the page is in view,
  // and at once when it comes back into view. Quietly: what is on show stays until there is
  // something new.
  const CHECK_MS = 10000;
  let checking = false;
  async function checkForUploads() {
    if (checking || !firstRun.value || document.visibilityState !== 'visible') return;
    checking = true;
    try {
      if (!vehicles.value.length) {
        const list = (await api.getDevices())?.devices || [];
        if (!firstRun.value) return;
        checkFailed.value = false;
        if (!list.length) return;
        vehicles.value = list;
        index.putVehicles(list);
        vehicleId.value = list[0].DeviceID;
        index.setCurrentVehicle(vehicleId.value);
        emit('vehicle-selected', list[0]);
        setQuery({ vehicle: vehicleId.value });
        sessions.value = [];
        routesState.value = 'ready';
      }
      const id = vehicleId.value;
      const list = (await api.getSessions(id))?.sessions || [];
      if (vehicleId.value !== id || !firstRun.value) return;
      checkFailed.value = false;
      if (!list.length) return;
      sessions.value = list;
      index.putRoutes(id, list);
      loadStats(id);
      toasts.show({
        id: 'first-route',
        tone: 'success',
        timeout: 5000,
        message: 'firstRun.arrived',
      });
      if (props.autoSelect && routes.value[0]) selectRoute(routes.value[0]);
    } catch {
      checkFailed.value = true;
    } finally {
      checking = false;
    }
  }
  let timer = 0;
  const onVisible = () => document.visibilityState === 'visible' && checkForUploads();
  watch(firstRun, (on) => {
    clearInterval(timer);
    if (on) timer = setInterval(checkForUploads, CHECK_MS);
  });
  onMounted(() => {
    loadVehicles();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
  });
  onBeforeUnmount(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', onVisible);
  });
</script>

<template>
  <section :aria-label="t('route.picker')" class="flex min-h-0 flex-col gap-3">
    <!-- Vehicle -->
    <BaseSkeleton v-if="vehiclesState === 'loading'" class="h-[58px]" />
    <BaseEmptyState
      v-else-if="vehiclesState === 'error'"
      :icon="CircleAlert"
      tone="danger"
      :title="t('route.vehiclesFailed')"
      :description="errorText(vehiclesError)"
    >
      <BaseButton variant="secondary" size="sm" @click="loadVehicles">{{
        t('common.tryAgain')
      }}</BaseButton>
    </BaseEmptyState>
    <template v-else-if="!vehicles.length">
      <div
        data-no-vehicle
        class="flex items-center gap-3 rounded-lg border border-dashed border-line-strong px-3 py-2.5"
      >
        <span
          class="flex h-9 w-9 flex-none items-center justify-center rounded bg-raised text-subtle"
          aria-hidden="true"
        >
          <Car class="h-5 w-5" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block font-semibold text-fg-secondary">{{ t('route.noVehicle') }}</span>
          <span class="block text-xs text-subtle">{{ t('route.noVehicleHint') }}</span>
        </span>
      </div>
      <RoutesPlaceholder :text="t('firstRun.listText')" />
    </template>
    <template v-else>
      <VehiclePicker :vehicles="vehicles" :selected-id="vehicleId" @select="selectVehicle" />

      <!-- Routes -->
      <div v-if="routesState === 'loading'" class="space-y-2" aria-busy="true">
        <span class="sr-only">{{ t('route.loading') }}</span>
        <BaseSkeleton class="h-10" />
        <BaseSkeleton class="mt-4 h-3 w-24" />
        <BaseSkeleton v-for="n in 5" :key="n" class="h-9" />
      </div>
      <BaseEmptyState
        v-else-if="routesState === 'error'"
        :icon="CircleAlert"
        tone="danger"
        :title="t('route.routesFailed')"
        :description="errorText(routesError)"
      >
        <BaseButton variant="secondary" size="sm" @click="loadRoutes(vehicleId)">
          {{ t('common.tryAgain') }}
        </BaseButton>
      </BaseEmptyState>
      <RoutesPlaceholder v-else-if="firstRun" :text="t('firstRun.listText')" />
      <BaseEmptyState
        v-else-if="routesState === 'ready' && !routes.length"
        :icon="RouteIcon"
        :title="t('route.noRoutes')"
        :description="t('route.noRoutesText')"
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
