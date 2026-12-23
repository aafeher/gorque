<script setup>
  // The summary tiles of the selected route: distance, duration, speeds, consumption and RPM,
  // worked out from the route's records (the ones the map loads, shared) once its speeds are
  // in; until then (R14) the figures the route list has from the server, worked out by the
  // same rules. Under each value (8.3): bars of the route and the drives before it, and
  // their average, from those figures (GET /session/stats).
  import { computed, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { useMapStore } from '@/stores/mapStore';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';
  import { serverSummary, summarizeRoute, summaryTiles } from './routeStats';
  import { contextRoutes, tileContext } from './routeContext';

  const props = defineProps({
    deviceId: { type: String, required: true },
    sessionId: { type: String, required: true },
    // { StartTime, EndTime }, so the duration matches the route list.
    session: { type: Object, default: null },
    // The vehicle's routes, newest first, and their figures by id (null until they come).
    routes: { type: Array, default: () => [] },
    stats: { type: Object, default: null },
    // The figures are on their way (not failed).
    statsPending: { type: Boolean, default: false },
  });

  const { t } = useI18n();
  const mapStore = useMapStore();

  watch(
    () => [props.deviceId, props.sessionId],
    ([deviceId, sessionId]) => mapStore.openRoute(deviceId, sessionId),
    { immediate: true }
  );

  const ready = computed(
    () =>
      !!mapStore.summaryData &&
      mapStore.currentDeviceId === props.deviceId &&
      mapStore.currentSessionId === props.sessionId
  );
  const early = computed(() => serverSummary(props.stats?.[props.sessionId]));
  const tiles = computed(() => {
    if (ready.value) return summaryTiles(summarizeRoute(mapStore.summaryData, props.session));
    return early.value ? summaryTiles(early.value) : null;
  });
  const failed = computed(() => !tiles.value && !mapStore.loading && !!mapStore.error);
  const context = computed(() => tileContext(props.routes, props.stats, props.sessionId));
  // Until they come, the bars' room is kept where bars will be (two routes or more), so the
  // map and the charts below stay put when they come.
  const contextPending = computed(
    () =>
      props.statsPending && !props.stats && contextRoutes(props.routes, props.sessionId).length >= 2
  );
  // [tile id, label key], as the tiles come.
  const placeholders = [
    ['distance', 'tile.distance'],
    ['duration', 'tile.duration'],
    ['avg-speed', 'tile.avgSpeed'],
    ['max-speed', 'tile.maxSpeed'],
    ['consumption', 'tile.consumption'],
    ['max-rpm', 'tile.maxRpm'],
  ];
</script>

<template>
  <section class="route-summary" :aria-label="t('tile.summary')" :aria-busy="!tiles && !failed">
    <dl class="grid gap-3">
      <template v-if="tiles">
        <div
          v-for="tile in tiles"
          :key="tile.id"
          :data-tile="tile.id"
          class="min-w-0 rounded-lg border border-line bg-surface px-3.5 py-3 shadow-sm"
        >
          <dt class="truncate text-xs text-muted">{{ tile.label }}</dt>
          <!-- The spaces are real text ("1 h 13 min"), so copying and screen readers get
               them too; the flex gap does the spacing on screen. -->
          <dd class="gq-enter mt-1.5 flex flex-wrap items-baseline gap-x-1">
            <template v-for="(part, i) in tile.parts" :key="i">
              <template v-if="i">{{ ' ' }}</template>
              <span class="font-mono text-2xl font-semibold leading-tight tabular-nums text-fg">
                {{ part.value }}
              </span>
              <template v-if="part.unit">
                {{ ' ' }}
                <span class="mr-1 text-[13px] text-muted last:mr-0">{{ part.unit }}</span>
              </template>
            </template>
          </dd>
          <dd class="gq-enter mt-1 min-h-[16px] truncate text-[11px] text-muted">
            {{ tile.note }}
          </dd>
          <dd v-if="context?.[tile.id]" data-tile-context class="gq-enter mt-2.5">
            <span class="flex h-[22px] items-end gap-[3px]" aria-hidden="true">
              <span
                v-for="(bar, i) in context[tile.id].bars"
                :key="bar ? bar.id : `slot-${i}`"
                class="flex-1 rounded-[1px]"
                :class="bar && (bar.current ? 'bg-accent' : 'bg-line-control')"
                :style="bar ? { height: `${bar.height}%` } : null"
                :title="bar ? bar.title : null"
                :data-current="bar?.current || null"
              />
            </span>
            <span class="mt-1 block truncate text-[11px] text-subtle" aria-hidden="true">
              {{ context[tile.id].caption }}
            </span>
            <span class="sr-only">{{ context[tile.id].spoken }}</span>
          </dd>
          <dd v-else-if="contextPending" class="mt-2.5" aria-hidden="true">
            <BaseSkeleton class="h-[22px] w-full" />
            <span class="mt-1 block text-[11px]">&nbsp;</span>
          </dd>
        </div>
      </template>
      <template v-else>
        <div
          v-for="[id, label] in placeholders"
          :key="id"
          class="min-w-0 rounded-lg border border-line bg-surface px-3.5 py-3 shadow-sm"
        >
          <dt class="truncate text-xs text-muted">{{ t(label) }}</dt>
          <dd class="mt-1.5 h-[30px]">
            <span v-if="failed" class="font-mono text-2xl font-semibold leading-tight text-subtle">
              —
            </span>
            <BaseSkeleton v-else class="mt-1 h-6 w-16" />
          </dd>
          <dd class="mt-1 min-h-[16px]" />
          <!-- the bars' room too, so the map below stays put when the figures come -->
          <dd v-if="(context?.[id] || contextPending) && !failed" class="mt-2.5" aria-hidden="true">
            <BaseSkeleton class="h-[22px] w-full" />
            <span class="mt-1 block text-[11px]">&nbsp;</span>
          </dd>
        </div>
      </template>
    </dl>
    <!-- A failed load: the dashes say "no figures"; the page says why (RouteLoadError). -->
    <span v-if="!tiles && !failed" class="sr-only">{{ t('tile.loading') }}</span>
  </section>
</template>

<style scoped>
  /* Columns follow the room the tiles get, not the window: 2, then 3, then all 6 in a row
     once each tile can be about 135 px wide. */
  .route-summary {
    container-type: inline-size;
  }
  .route-summary dl {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  @container (min-width: 440px) {
    .route-summary dl {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @container (min-width: 870px) {
    .route-summary dl {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }
  }
</style>
