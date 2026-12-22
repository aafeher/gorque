<script setup>
  import { computed, ref, watch } from 'vue';
  import { ChartLine } from '@lucide/vue';
  import { useChartStore } from '@/stores/chartStore';
  import { useTheme } from '@/composables/useTheme';
  import { useCursorStore } from '@/stores/cursorStore';
  import { useRangeStore } from '@/stores/rangeStore';
  import ChartPanel from './charts/ChartPanel.vue';
  import RangeBar from './charts/RangeBar.vue';
  import ChartPlaceholder from './charts/ChartPlaceholder.vue';
  import BaseAlert from './ui/BaseAlert.vue';
  import BaseEmptyState from './ui/BaseEmptyState.vue';
  import { readChartPalette } from './charts/chartTheme';

  const props = defineProps({
    selectedDeviceId: {
      type: String,
      required: false,
      default: '',
    },
    // Session ids come from the API as strings ("1750502659999").
    selectedSessionId: {
      type: [String, Number],
      required: false,
      default: null,
    },
  });

  const chartStore = useChartStore();
  const theme = useTheme();
  const cursor = useCursorStore();
  const rangeStore = useRangeStore();

  // The theme's colours and fonts. Read again after a theme change (also a system one) has
  // switched the class on <html>, so the new values are in effect.
  const readPalette = () => ({ ...readChartPalette(), dark: theme.isDark.value });
  const palette = ref(readPalette());
  watch(theme.isDark, () => (palette.value = readPalette()), { flush: 'post' });

  // loading: each chart's frame, its readings on the way; error: the page says why
  // (RouteLoadError), the charts just wait; empty: a route without records.
  const state = computed(() => {
    const asked =
      chartStore.currentDeviceId === props.selectedDeviceId &&
      chartStore.currentSessionId === props.selectedSessionId;
    if (chartStore.loading || chartStore.configLoading) return 'loading';
    if (chartStore.error) return 'error';
    if (!asked || !chartStore.initialized) return 'loading';
    return Object.keys(chartStore.chartData).length ? 'ready' : 'empty';
  });
  const ready = computed(() => state.value === 'ready');
  // Without its chart settings the page shows the speed chart only, and says so.
  const configFailed = computed(
    () => !!chartStore.configError && !chartStore.configLoaded && !chartStore.configLoading
  );

  watch(
    () => [props.selectedDeviceId, props.selectedSessionId],
    ([deviceId, sessionId]) => {
      // A moment or a stretch of the route left behind means nothing on the next one.
      cursor.hide();
      rangeStore.clear();
      if (deviceId && sessionId) chartStore.fetchChartData(deviceId, sessionId);
    },
    { immediate: true }
  );
</script>

<template>
  <div class="w-full">
    <BaseAlert v-if="configFailed" tone="info" class="mb-4" data-config-error>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="min-w-0 flex-1">
          Couldn't load your chart settings, so only the speed chart is shown.
        </span>
        <button
          type="button"
          class="font-medium text-accent hover:underline"
          @click="chartStore.fetchChartConfigurations()"
        >
          Try again
        </button>
      </div>
    </BaseAlert>

    <div v-if="state === 'loading'" class="divide-y divide-line" aria-busy="true">
      <ChartPlaceholder
        v-for="chart in chartStore.chartConfigurations"
        :key="chart.id"
        :chart="chart"
        :palette="palette"
        class="py-4 first:pt-0 last:pb-0"
      />
    </div>
    <BaseEmptyState
      v-else-if="state !== 'ready'"
      :icon="ChartLine"
      class="min-h-[240px]"
      :title="state === 'error' ? 'Charts not loaded' : 'No readings in this route'"
      :description="
        state === 'error' ? 'They appear once the route loads.' : 'Torque sent it empty.'
      "
      :data-chart-state="state"
    />

    <template v-else>
      <RangeBar :data="chartStore.chartData" class="mb-4" />
      <div class="divide-y divide-line">
        <ChartPanel
          v-for="chart in chartStore.allChartSeries"
          :key="chart.id"
          :chart="chart"
          :palette="palette"
          :times="chartStore.times"
          class="py-4 first:pt-0 last:pb-0"
        />
      </div>
    </template>
  </div>
</template>
