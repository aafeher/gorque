<script setup>
  // The dashboard: the vehicle and route list on the left; on the right the selected
  // route's header, summary tiles, map and charts one under the other. The vehicle's
  // details are on the vehicles page (10.1), a click on its name away. On a phone the list
  // and the route are two screens: picking a route opens it, "Routes" goes back to the list.
  // Before the first route the right side shows the steps to it (R13); on a phone those
  // alone.
  import { computed, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { setPageTitle } from '@/composables/usePageTitle';
  import { useMapStore } from '@/stores/mapStore';
  import { useChartStore } from '@/stores/chartStore';
  import { TRACK_KEYS, withReadings } from '@/stores/routeLoad';
  import { useRoute, useRouter } from 'vue-router';
  import { Route as RouteIcon } from '@lucide/vue';
  import { useBackToList } from '@/composables/useBackToList';
  import { useMediaQuery } from '@/composables/useMediaQuery';
  import BaseEmptyState from './ui/BaseEmptyState.vue';
  import BaseProgress from './ui/BaseProgress.vue';
  import FirstRun from './routes/FirstRun.vue';
  import RouteLoadError from './routes/RouteLoadError.vue';
  import RoutePicker from './routes/RoutePicker.vue';
  import RouteHeader from './routes/RouteHeader.vue';
  import RouteSummary from './routes/RouteSummary.vue';
  import { similarRoutes } from './compare/compareRoutes';
  import { gpxFileName, routeGpx, saveFile } from './routes/routeGpx';
  import DataMap from './DataMap.vue';
  import DataChart from './DataChart.vue';

  defineProps({
    // null for a moment while signing out, before the sign-in page takes over.
    token: {
      type: String,
      default: null,
    },
  });
  // Declared so the listeners App passes to every page do not land on the root element.
  defineEmits(['authenticated', 'logout']);

  // Same breakpoint as Tailwind's lg: list and route side by side.
  const isWide = useMediaQuery('(min-width: 1024px)');

  const selectedDeviceId = ref(null);
  const selectedSessionId = ref(null);
  const selectedDevice = ref(null);
  const selectedSession = ref(null);
  // No routes yet (R13): { vehicle, failed } from the route list, else null.
  const firstRun = ref(null);

  // The routes of the vehicle, newest first, for the header's earlier / later buttons.
  const routeItems = ref([]);
  // Their figures by id (GET /session/stats), for the tiles' context; null until they come.
  const routeStats = ref(null);
  const routeStatsState = ref('loading');
  const currentIndex = computed(() =>
    routeItems.value.findIndex((item) => item.id === selectedSessionId.value)
  );
  const currentItem = computed(() => routeItems.value[currentIndex.value] || null);
  const earlierItem = computed(() =>
    currentIndex.value < 0 ? null : routeItems.value[currentIndex.value + 1] || null
  );
  const laterItem = computed(() =>
    currentIndex.value <= 0 ? null : routeItems.value[currentIndex.value - 1] || null
  );

  const route = useRoute();
  const router = useRouter();
  // The route panel follows the URL, so stepping is just a new ?route= (and Back undoes it).
  const goToRoute = (item) => {
    if (item) router.push({ query: { ...route.query, route: item.id } });
  };

  // "Compare" (R17): this route as A and, when there is one, the latest other drive about as
  // long as it as B (the same drive another day, likely).
  const compareTo = computed(() => {
    if (!currentItem.value || !selectedDeviceId.value) return null;
    const query = { vehicle: selectedDeviceId.value, a: currentItem.value.id };
    const like = similarRoutes(routeItems.value, routeStats.value, currentItem.value.id, {
      limit: Infinity,
    }).sort((x, y) => y.start - x.start)[0];
    if (like) query.b = like.id;
    return { path: '/compare', query };
  });

  // "GPX": once the track and its speeds are in; not without GPS positions.
  const gpxState = computed(() => {
    if (!currentItem.value) return null;
    const shown =
      mapStore.currentDeviceId === selectedDeviceId.value &&
      mapStore.currentSessionId === selectedSessionId.value;
    if (!shown || !mapStore.speedReady) return 'loading';
    return withReadings(TRACK_KEYS, mapStore.counts).length === TRACK_KEYS.length
      ? 'ready'
      : 'none';
  });
  function saveGpx() {
    if (gpxState.value !== 'ready') return;
    const item = currentItem.value;
    const vehicle = selectedDevice.value?.ProfileName || '';
    const name = [vehicle, item.dayLabel, item.range].filter(Boolean).join(' · ');
    const text = routeGpx(mapStore.summaryData || mapStore.dataMap.data, { name });
    if (text) saveFile(gpxFileName(vehicle, item.start), text);
  }

  // Phone: back to the list (in history when it is the page before).
  const backToRoutes = useBackToList('route');

  // Where the page scrolls on the way between list and route: the router's scrollBehavior.

  // The tab's title names the route on show (7.3), in the language on show.
  const { t } = useI18n();
  watch(
    () =>
      currentItem.value
        ? `${currentItem.value.dayLabel}, ${currentItem.value.range}`
        : t('page.routes'),
    setPageTitle,
    { immediate: true }
  );

  // The route's records, shared by the tiles, the map and the charts, come a piece at a time
  // (R14). While they come, a thin bar along the top, lit as far as they are; when a piece
  // fails, one note with "Try again", which goes on from there (7.1).
  const mapStore = useMapStore();
  const chartStore = useChartStore();
  const routeLoading = computed(() => !!currentItem.value && mapStore.loading);
  const routeError = computed(() =>
    currentItem.value && !mapStore.loading ? mapStore.error : null
  );
  const retryRoute = () => {
    if (!currentItem.value) return;
    chartStore.fetchChartConfigurations();
    mapStore.retry();
  };

  const handleDeviceSelected = (device) => {
    if (selectedDeviceId.value !== device.DeviceID) {
      selectedSessionId.value = null;
    }
    selectedDeviceId.value = device.DeviceID;
    selectedDevice.value = device;
  };

  // session is null when the selection is cleared (Back to a URL without a route).
  const handleSessionSelected = (session) => {
    selectedSessionId.value = session ? String(session.SessionID) : null;
    selectedSession.value = session;
  };
</script>

<template>
  <div v-if="token" class="flex flex-col lg:flex-row lg:items-start">
    <BaseProgress
      v-if="routeLoading"
      :label="t('route.loadingRoute')"
      :value="mapStore.progress"
      class="fixed inset-x-0 top-0 z-[60]"
      data-route-progress
    />
    <!-- Vehicle and routes: a full-height column on wide screens, the first screen on a phone -->
    <div
      data-skip-target
      class="flex-col p-4 focus:outline-none max-lg:gq-enter lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[300px] lg:flex-none lg:border-r lg:border-line lg:bg-rail"
      :class="currentItem || firstRun ? 'hidden' : 'flex'"
    >
      <RoutePicker
        class="min-h-0 flex-1"
        :auto-select="isWide"
        @vehicle-selected="handleDeviceSelected"
        @route-selected="handleSessionSelected"
        @routes-changed="routeItems = $event"
        @stats-changed="routeStats = $event"
        @stats-state="routeStatsState = $event"
        @first-run="firstRun = $event"
      />
    </div>

    <!-- On a phone list and route take turns; each fades in when it comes (7.2). -->
    <main
      id="main"
      class="min-w-0 flex-1 focus:outline-none max-lg:gq-enter lg:block"
      :class="currentItem || firstRun ? 'block' : 'hidden'"
    >
      <div class="mx-auto max-w-[1600px] space-y-4 px-4 pb-8 pt-3 sm:px-6 lg:pt-5">
        <template v-if="currentItem">
          <RouteHeader
            :vehicle-name="selectedDevice?.ProfileName || ''"
            :vehicle-id="selectedDeviceId"
            :item="currentItem"
            :earlier="earlierItem"
            :later="laterItem"
            :compare-to="compareTo"
            :gpx="gpxState"
            @go="goToRoute"
            @gpx="saveGpx"
            @back="backToRoutes"
          />
          <RouteLoadError v-if="routeError" :error="routeError" @retry="retryRoute" />
          <RouteSummary
            :device-id="selectedDeviceId"
            :session-id="currentItem.id"
            :session="selectedSession"
            :routes="routeItems"
            :stats="routeStats"
            :stats-pending="routeStatsState === 'loading'"
          />

          <!-- The map and under it its replay bar (R10), in one box. -->
          <section
            :aria-label="t('route.map')"
            class="overflow-hidden rounded-lg border border-line bg-surface shadow-sm"
          >
            <DataMap
              :selected-device-id="selectedDeviceId"
              :selected-session-id="currentItem.id"
              map-class="h-[300px] sm:h-[380px] lg:h-[clamp(360px,55vh,620px)]"
            />
          </section>

          <!-- The charts, laid out as the user likes (R9b); DataChart has the heading. -->
          <section
            aria-labelledby="telemetry-title"
            class="rounded-lg border border-line bg-surface p-3 shadow-sm sm:p-4"
          >
            <DataChart
              :selected-device-id="selectedDeviceId"
              :selected-session-id="currentItem.id"
            />
          </section>
        </template>

        <FirstRun v-else-if="firstRun" :vehicle="firstRun.vehicle" :failed="firstRun.failed" />
        <BaseEmptyState
          v-else
          :icon="RouteIcon"
          class="rounded-lg border border-dashed border-line py-16"
          :title="routeItems.length ? t('route.pick') : t('route.none')"
          :description="routeItems.length ? t('route.pickText') : t('route.noneText')"
        />
      </div>
    </main>
  </div>
</template>

<style scoped></style>
