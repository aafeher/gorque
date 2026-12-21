<script setup>
  import { computed, ref, watch } from 'vue';
  import { ChartLine, CircleAlert, LoaderCircle } from '@lucide/vue';
  import { useChartStore } from '@/stores/chartStore';
  import { useTheme } from '@/composables/useTheme';
  import { useCursorStore } from '@/stores/cursorStore';
  import { useRangeStore } from '@/stores/rangeStore';
  import ChartPanel from './charts/ChartPanel.vue';
  import RangeBar from './charts/RangeBar.vue';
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

  const ready = computed(
    () =>
      !chartStore.loading &&
      !chartStore.configLoading &&
      !chartStore.error &&
      !chartStore.configError &&
      chartStore.initialized &&
      Object.keys(chartStore.chartData).length > 0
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
  <!-- The minimum height gives the loading, error and empty notes room. -->
  <div class="relative min-h-[240px] w-full">
    <div
      v-if="chartStore.loading || chartStore.configLoading"
      class="absolute inset-0 z-10 flex items-center justify-center bg-surface/80"
    >
      <div class="p-4 text-center">
        <LoaderCircle class="inline-block h-8 w-8 animate-spin text-accent" aria-hidden="true" />
        <p class="mt-2 text-muted">Loading data...</p>
      </div>
    </div>

    <div
      v-else-if="chartStore.error || chartStore.configError"
      class="absolute inset-0 z-10 flex items-center justify-center bg-surface"
    >
      <div class="p-4 text-center text-danger">
        <CircleAlert class="mx-auto h-10 w-10 text-danger" aria-hidden="true" />
        <p class="mt-2">{{ chartStore.error || chartStore.configError }}</p>
      </div>
    </div>

    <div
      v-else-if="!ready"
      class="absolute inset-0 z-10 flex items-center justify-center bg-surface"
    >
      <div class="p-4 text-center text-subtle">
        <ChartLine class="mx-auto h-10 w-10 text-faint" aria-hidden="true" />
        <p class="mt-2">No data to display</p>
      </div>
    </div>

    <RangeBar v-if="ready" :data="chartStore.chartData" class="mb-4" />
    <div v-if="ready" class="divide-y divide-line">
      <ChartPanel
        v-for="chart in chartStore.allChartSeries"
        :key="chart.id"
        :chart="chart"
        :palette="palette"
        :times="chartStore.times"
        class="py-4 first:pt-0 last:pb-0"
      />
    </div>
  </div>
</template>
