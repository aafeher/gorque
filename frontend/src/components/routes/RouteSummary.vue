<script setup>
  // The summary tiles of the selected route: distance, duration, speeds, consumption and RPM,
  // worked out from the route's records (the same request the map makes, shared).
  import { computed, watch } from 'vue';
  import { CircleAlert } from '@lucide/vue';
  import { useMapStore } from '@/stores/mapStore';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';
  import { summarizeRoute, summaryTiles } from './routeStats';

  const props = defineProps({
    deviceId: { type: String, required: true },
    sessionId: { type: String, required: true },
    // { StartTime, EndTime }, so the duration matches the route list.
    session: { type: Object, default: null },
  });

  const mapStore = useMapStore();

  watch(
    () => [props.deviceId, props.sessionId],
    ([deviceId, sessionId]) => mapStore.fetchMapData(deviceId, sessionId),
    { immediate: true }
  );

  const ready = computed(
    () =>
      mapStore.initialized &&
      mapStore.currentDeviceId === props.deviceId &&
      mapStore.currentSessionId === props.sessionId
  );
  const failed = computed(() => !ready.value && !mapStore.loading && !!mapStore.error);
  const tiles = computed(() =>
    ready.value ? summaryTiles(summarizeRoute(mapStore.dataMap.data, props.session)) : null
  );
  const labels = ['Distance', 'Duration', 'Avg speed', 'Max speed', 'Avg consumption', 'Max RPM'];
</script>

<template>
  <section class="route-summary" aria-label="Route summary" :aria-busy="!tiles && !failed">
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
          <dd class="mt-1.5 flex flex-wrap items-baseline gap-x-1">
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
          <dd class="mt-1 min-h-[16px] truncate text-[11px] text-muted">{{ tile.note }}</dd>
        </div>
      </template>
      <template v-else>
        <div
          v-for="label in labels"
          :key="label"
          class="min-w-0 rounded-lg border border-line bg-surface px-3.5 py-3 shadow-sm"
        >
          <dt class="truncate text-xs text-muted">{{ label }}</dt>
          <dd class="mt-1.5 h-[30px]">
            <span v-if="failed" class="font-mono text-2xl font-semibold leading-tight text-subtle">
              —
            </span>
            <BaseSkeleton v-else class="mt-1 h-6 w-16" />
          </dd>
          <dd class="mt-1 min-h-[16px]" />
        </div>
      </template>
    </dl>
    <p v-if="failed" class="mt-2 flex items-center gap-1.5 text-xs text-danger" role="alert">
      <CircleAlert class="h-3.5 w-3.5 flex-none" aria-hidden="true" />
      Could not load this route's data: {{ mapStore.error }}
    </p>
    <span v-else-if="!tiles" class="sr-only">Loading the route summary…</span>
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
