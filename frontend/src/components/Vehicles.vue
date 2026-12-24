<script setup>
  // The vehicles page (10.1, R16): the vehicles on the left; on the right the chosen one's
  // header, totals, Torque profile and newest routes. The choice is in the URL
  // (?vehicle=…), so Back, a reload or a link shows the same one. On wide screens one is
  // always on show (the one the dashboard showed last, else the first); on a phone the
  // list and the vehicle are two screens, as on the dashboard.
  import { computed, onMounted, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { useRoute, useRouter } from 'vue-router';
  import { Car, CircleAlert } from '@lucide/vue';
  import { errorText } from '@/api/errors';
  import { useBackToList } from '@/composables/useBackToList';
  import { useMediaQuery } from '@/composables/useMediaQuery';
  import { setPageTitle } from '@/composables/usePageTitle';
  import { useRouteIndexStore } from '@/stores/routeIndexStore';
  import { useToastStore } from '@/stores/toastStore';
  import BaseButton from './ui/BaseButton.vue';
  import BaseEmptyState from './ui/BaseEmptyState.vue';
  import BaseSkeleton from './ui/BaseSkeleton.vue';
  import RecentRoutes from './vehicles/RecentRoutes.vue';
  import TorqueProfile from './vehicles/TorqueProfile.vue';
  import VehicleHeader from './vehicles/VehicleHeader.vue';
  import VehicleList from './vehicles/VehicleList.vue';
  import VehicleTiles from './vehicles/VehicleTiles.vue';
  import { totalTiles, vehicleLine, vehicleTotals } from './vehicles/vehicleTotals';

  defineProps({
    token: { type: String, default: null },
  });
  // Declared so the listeners App passes to every page do not land on the root element.
  defineEmits(['authenticated', 'logout']);

  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const toasts = useToastStore();
  const index = useRouteIndexStore();
  // Same breakpoint as the dashboard: list and vehicle side by side.
  const isWide = useMediaQuery('(min-width: 1024px)');

  const vehicles = computed(() => index.vehicles || []);
  const wantedId = computed(() => (route.query.vehicle ? String(route.query.vehicle) : null));
  const vehicle = computed(() => vehicles.value.find((v) => v.DeviceID === wantedId.value) || null);
  const name = (v) => v.ProfileName || t('common.unnamedVehicle');

  // The routes and figures of a vehicle, and how getting them goes. Figures already there
  // count as ready while newer ones load.
  const routesOf = (id) => index.routesOf[id] || null;
  const statsOf = (id) => index.statsOf[id] || null;
  const statsStateOf = (id) => (statsOf(id) ? 'ready' : index.statsState[id] || 'loading');
  const totalsOf = (id) => vehicleTotals(routesOf(id) || [], statsOf(id));

  const lines = computed(() => {
    const byId = {};
    for (const v of vehicles.value) {
      if (routesOf(v.DeviceID)) byId[v.DeviceID] = vehicleLine(totalsOf(v.DeviceID));
    }
    return byId;
  });
  const tiles = computed(() => (vehicle.value ? totalTiles(totalsOf(vehicle.value.DeviceID)) : []));

  // The tab's title names the vehicle on show, in the language on show.
  watch(() => (vehicle.value ? name(vehicle.value) : t('page.vehicles')), setPageTitle, {
    immediate: true,
  });

  // A link to a vehicle that isn't (any more) in this account: say so and show another
  // (on wide screens). Without one in the URL: the last one shown, on wide screens.
  function settle() {
    if (!index.vehicles?.length) return;
    const fallback =
      vehicles.value.find((v) => v.DeviceID === index.currentVehicle) || vehicles.value[0];
    if (wantedId.value && !vehicle.value) {
      // On a phone the list comes instead.
      const showing = isWide.value;
      toasts.show({
        id: 'link',
        message: () =>
          showing
            ? t('route.vehicleMissingShowing', { name: name(fallback) })
            : t('route.vehicleMissing'),
      });
      router.replace({
        query: { ...route.query, vehicle: showing ? fallback.DeviceID : undefined },
      });
    } else if (!wantedId.value && isWide.value) {
      router.replace({ query: { ...route.query, vehicle: fallback.DeviceID } });
    }
  }

  async function load(options) {
    await index.load(options);
    settle();
  }
  // Every vehicle's figures, for its line in the list; the one on show first.
  watch(
    () => [index.vehicles, vehicle.value?.DeviceID],
    ([list, shownId]) => {
      if (shownId) index.loadStats(shownId);
      for (const v of list || []) index.loadStats(v.DeviceID);
    },
    { immediate: true }
  );
  // Back, a link, the rail's Vehicles (no vehicle named), a wider window.
  watch([wantedId, isWide], settle);
  // The palette and the dashboard go on with the vehicle seen here.
  watch(
    () => vehicle.value?.DeviceID,
    (id) => id && index.setCurrentVehicle(id),
    { immediate: true }
  );

  function select(v) {
    if (v.DeviceID !== wantedId.value)
      router.push({ query: { ...route.query, vehicle: v.DeviceID } });
  }
  const backToList = useBackToList('vehicle');

  onMounted(() => load());
</script>

<template>
  <div v-if="token" class="flex flex-col lg:flex-row lg:items-start">
    <!-- The vehicles: a full-height column on wide screens, the first screen on a phone -->
    <section
      aria-labelledby="vehicles-title"
      data-skip-target
      class="flex-col gap-4 p-4 focus:outline-none max-lg:gq-enter lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[300px] lg:flex-none lg:overflow-y-auto lg:border-r lg:border-line lg:bg-rail lg:px-4 lg:py-5"
      :class="vehicle ? 'hidden' : 'flex'"
    >
      <div>
        <p class="text-xs text-muted">{{ t('vehicles.garage') }}</p>
        <h2 id="vehicles-title" class="mt-1 text-[22px] font-semibold tracking-tight text-fg">
          {{ t('vehicles.title') }}
        </h2>
      </div>
      <div v-if="!index.vehicles && index.state !== 'error'" class="space-y-2" aria-busy="true">
        <span class="sr-only">{{ t('vehicles.loading') }}</span>
        <BaseSkeleton v-for="n in 2" :key="n" class="h-[58px]" />
      </div>
      <BaseEmptyState
        v-else-if="!index.vehicles"
        :icon="CircleAlert"
        tone="danger"
        :title="t('route.vehiclesFailed')"
        :description="errorText(index.error)"
      >
        <BaseButton variant="secondary" size="sm" @click="load({ force: true })">
          {{ t('common.tryAgain') }}
        </BaseButton>
      </BaseEmptyState>
      <VehicleList
        v-else
        :vehicles="vehicles"
        :selected-id="vehicle?.DeviceID || null"
        :lines="lines"
        @select="select"
      />
    </section>

    <main
      id="main"
      class="min-w-0 flex-1 focus:outline-none max-lg:gq-enter lg:block"
      :class="vehicle ? 'block' : 'hidden'"
    >
      <div class="mx-auto max-w-[1600px] space-y-4 px-4 pb-8 pt-3 sm:px-6 lg:pt-5">
        <template v-if="vehicle">
          <VehicleHeader :device="vehicle" @back="backToList" />
          <VehicleTiles
            :tiles="tiles"
            :stats-state="statsStateOf(vehicle.DeviceID)"
            @retry="index.loadStats(vehicle.DeviceID, { force: true })"
          />
          <div class="grid items-start gap-4 xl:grid-cols-2">
            <TorqueProfile :device="vehicle" />
            <RecentRoutes
              :vehicle-id="vehicle.DeviceID"
              :routes="routesOf(vehicle.DeviceID)"
              :routes-state="index.state"
              :stats="statsOf(vehicle.DeviceID)"
              :stats-state="statsStateOf(vehicle.DeviceID)"
              @retry="load({ force: true })"
            />
          </div>
        </template>
        <BaseEmptyState
          v-else-if="index.vehicles && !vehicles.length"
          :icon="Car"
          class="rounded-lg border border-dashed border-line py-16"
          :title="t('route.noVehicle')"
          :description="t('route.noVehicleText')"
        />
      </div>
    </main>
  </div>
</template>
